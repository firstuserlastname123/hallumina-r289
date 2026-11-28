-- Hallumina metadata only. Native account/progression tables stay upstream-owned.
CREATE TABLE batch (
    id TEXT PRIMARY KEY,
    requested_count INTEGER NOT NULL CHECK(requested_count BETWEEN 1 AND 1000),
    seed TEXT NOT NULL,
    archetype TEXT,
    created_at TEXT NOT NULL
) STRICT;
CREATE TABLE batch_item (
    batch_id TEXT NOT NULL REFERENCES batch(id),
    username TEXT PRIMARY KEY,
    ordinal INTEGER NOT NULL,
    outcome TEXT NOT NULL DEFAULT 'selected' CHECK(outcome IN ('selected','skipped')),
    reason TEXT,
    UNIQUE(batch_id, ordinal)
) STRICT;
CREATE TABLE playerbot (
    id TEXT PRIMARY KEY,
    account_id INTEGER NOT NULL UNIQUE,
    username TEXT NOT NULL UNIQUE REFERENCES batch_item(username),
    display_name TEXT NOT NULL,
    archetype TEXT NOT NULL,
    appearance_json TEXT NOT NULL CHECK(json_valid(appearance_json)),
    home_region TEXT NOT NULL,
    activities_json TEXT NOT NULL CHECK(json_valid(activities_json)),
    personality_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    last_activation_at TEXT,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK(enabled IN (0,1)),
    automation_state TEXT NOT NULL DEFAULT 'dormant' CHECK(automation_state = 'dormant'),
    provisioning_state TEXT NOT NULL CHECK(provisioning_state IN ('pending','ready')),
    save_ref TEXT NOT NULL UNIQUE,
    initial_save_sha256 TEXT NOT NULL,
    account_fingerprint TEXT NOT NULL,
    credential_sealed TEXT NOT NULL,
    batch_id TEXT NOT NULL REFERENCES batch(id),
    last_error TEXT
) STRICT;
PRAGMA user_version = 1;
