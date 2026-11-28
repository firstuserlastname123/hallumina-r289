import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const { O_RDONLY, O_DIRECTORY, O_NOFOLLOW, O_NONBLOCK } = fs.constants;
const same = (a, b) => a.dev === b.dev && a.ino === b.ino;

// Check the requested spelling, including ancestors outside the runtime. lstat
// also sees dangling symlinks, unlike existsSync. Never canonicalize an alias
// into an apparently safe path before checking it.
export function assertAncestry(file) {
    assert(typeof file === 'string' && path.isAbsolute(file), 'Use an absolute runtime path.');
    assert(!file.split(path.sep).includes('..'), 'Parent traversal is not allowed in runtime paths.');
    let current = path.parse(file).root;
    const parts = path.resolve(file).slice(current.length).split(path.sep).filter(Boolean);
    for (const [index, part] of parts.entries()) {
        current = path.join(current, part);
        let stat;
        try { stat = fs.lstatSync(current); } catch (error) { if (error.code === 'ENOENT') return; throw error; }
        assert(!stat.isSymbolicLink(), `Refusing symlink in runtime path: ${current}`);
        if (index < parts.length - 1) assert(stat.isDirectory(), `Unsafe parent is not a directory: ${current}`);
        assert.equal(fs.realpathSync(current), current, `Runtime path resolves elsewhere: ${current}`);
    }
}

// Linux directory descriptors keep file operations attached to the checked
// directories across an asynchronous boundary. Checks reject replaced inodes;
// O_NOFOLLOW protects each opened directory/file and link() stays exclusive.
// The operation lock still requires administrator-owned directories with no
// other concurrent filesystem writers; it is not a sandbox against that owner.
export class RuntimePaths {
    constructor(runtime) {
        assert.equal(process.platform, 'linux', 'Playerbot path protection requires Linux directory descriptors.');
        assertAncestry(runtime);
        this.root = path.resolve(runtime);
        this.directories = new Map();
        this.files = new Map();
        this.directory(this.root);
    }

    inside(file) {
        assert(typeof file === 'string' && path.isAbsolute(file) && !file.split(path.sep).includes('..'), 'Use an absolute runtime path without parent traversal.');
        const resolved = path.resolve(file);
        assert(resolved === this.root || resolved.startsWith(this.root + path.sep), `Path escapes the Hallumina runtime: ${file}`);
        return resolved;
    }

    validate() {
        assertAncestry(this.root);
        for (const [file, cap] of this.directories) {
            const stat = fs.lstatSync(file);
            assert(stat.isDirectory() && !stat.isSymbolicLink() && same(stat, cap.stat), `Runtime directory replaced or symlinked: ${file}`);
            assert.equal(fs.realpathSync(cap.anchor), file, `Open directory moved outside its expected path: ${file}`);
        }
        for (const [file, original] of this.files) {
            const stat = fs.lstatSync(file);
            assert(stat.isFile() && !stat.isSymbolicLink() && stat.nlink === 1 && same(stat, original), `Runtime database replaced or aliased: ${file}`);
        }
    }

    directory(requested, create = false) {
        const file = this.inside(requested);
        this.validate();
        if (this.directories.has(file)) return this.directories.get(file);
        assertAncestry(file);
        const parent = file === this.root ? null : this.directory(path.dirname(file), create);
        const entry = parent ? path.join(parent.anchor, path.basename(file)) : file;
        if (create) {
            try { fs.mkdirSync(entry, { mode: 0o700 }); fs.fsyncSync(parent.fd); }
            catch (error) { if (error.code !== 'EEXIST') throw error; }
        }
        const fd = fs.openSync(entry, O_RDONLY | O_DIRECTORY | O_NOFOLLOW);
        try {
            const cap = { fd, stat: fs.fstatSync(fd), anchor: `/proc/self/fd/${fd}` };
            assert(same(cap.stat, fs.lstatSync(file)) && cap.stat.isDirectory(), `Directory changed while opening: ${file}`);
            assert.equal(fs.realpathSync(cap.anchor), file, `Unsafe directory ancestry: ${file}`);
            this.directories.set(file, cap);
            return cap;
        } catch (error) { fs.closeSync(fd); throw error; }
    }

    entry(requested) {
        const file = this.inside(requested);
        assertAncestry(file);
        return path.join(this.directory(path.dirname(file)).anchor, path.basename(file));
    }

    stat(requested) {
        const file = this.inside(requested);
        if (file === this.root) return this.directory(file).stat;
        try {
            const stat = fs.lstatSync(this.entry(file));
            assert(!stat.isSymbolicLink(), `Refusing runtime symlink: ${file}`);
            assert(stat.isFile() || stat.isDirectory(), `Unsafe runtime file type: ${file}`);
            return stat;
        } catch (error) { if (error.code === 'ENOENT') return undefined; throw error; }
    }

    pinDatabase(file) {
        const stat = this.stat(file);
        assert(stat?.isFile() && stat.nlink === 1, `Database must be a regular unaliased file: ${file}`);
        this.files.set(this.inside(file), stat);
    }

    read(file) {
        const fd = fs.openSync(this.entry(file), O_RDONLY | O_NOFOLLOW | O_NONBLOCK);
        try {
            assert(fs.fstatSync(fd).isFile(), `Expected a regular file: ${file}`);
            this.validate();
            return fs.readFileSync(fd);
        } finally { fs.closeSync(fd); }
    }

    writeNew(file, data) {
        const parent = this.directory(path.dirname(file));
        const fd = fs.openSync(this.entry(file), fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL | O_NOFOLLOW, 0o600);
        try { this.validate(); fs.writeFileSync(fd, data); fs.fsyncSync(fd); }
        finally { fs.closeSync(fd); }
        fs.fsyncSync(parent.fd);
    }

    link(source, target) {
        assert(this.stat(source)?.isFile(), 'Staging save must be a regular file.');
        const from = this.entry(source), to = this.entry(target);
        this.validate();
        fs.linkSync(from, to); // EEXIST never replaces a save, including a symlink
        fs.fsyncSync(this.directory(path.dirname(target)).fd);
    }

    rename(source, target) {
        assert(this.stat(source)?.isFile() && !this.stat(target), 'Unsafe quarantine paths.');
        const from = this.entry(source), to = this.entry(target);
        this.validate();
        fs.renameSync(from, to);
        fs.fsyncSync(this.directory(path.dirname(source)).fd);
        fs.fsyncSync(this.directory(path.dirname(target)).fd);
    }

    unlink(file) {
        assert(this.stat(file)?.isFile(), 'Refusing to remove an unsafe staging path.');
        fs.unlinkSync(this.entry(file));
        fs.fsyncSync(this.directory(path.dirname(file)).fd);
    }

    walk(file, visit = () => {}) {
        const stat = this.stat(file);
        if (!stat) return;
        visit(file, stat);
        if (stat.isDirectory()) {
            // Enumerate names/types through the directory descriptor. Files are
            // opened separately with O_NOFOLLOW when read; rescanning collisions
            // must not resolve every existing save's full ancestry for each bot.
            for (const entry of fs.readdirSync(this.directory(file).anchor, { withFileTypes: true })) {
                const child = path.join(file, entry.name);
                assert(!entry.isSymbolicLink(), `Refusing runtime symlink: ${child}`);
                if (entry.isDirectory()) this.walk(child, visit);
                else { assert(entry.isFile(), `Unsafe runtime file type: ${child}`); visit(child, entry); }
            }
            this.validate();
        }
    }

    close() {
        for (const { fd } of this.directories.values()) fs.closeSync(fd);
        this.directories.clear();
    }
}
