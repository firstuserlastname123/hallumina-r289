// Existing stopped runtime only: use the pinned compiler with existing ID maps
// and packed type definitions. Its JAG writer emits only script.dat/script.idx.
import { pathToFileURL } from 'node:url';
const { runServerCompiler } = await import(pathToFileURL(`${process.cwd()}/tools/pack/Compiler.ts`));
runServerCompiler();
process.exit(0); // native imports own idle workers; no world was started
