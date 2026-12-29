#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${HALLUMINA_RUNTIME_DIR:?Set an absolute NEW disposable runtime directory}"
: "${HALLUMINA_EVIDENCE_DIR:?Set an absolute NEW private evidence directory}"
test ! -e "$HALLUMINA_RUNTIME_DIR"
test ! -e "$HALLUMINA_EVIDENCE_DIR"
test -z "$(git status --porcelain)"
node scripts/verify-upstreams.mjs
node scripts/runtime.mjs prepare --disposable-playerbots
node scripts/runtime.mjs build
# Service smoke belongs in a separate unprovisioned fixture: native startup can
# create db.sqlite, which the fresh-account initializer correctly protects.
node scripts/accounts.mjs init --offline-sql
HALLUMINA_TEST_PLANNING=1 node scripts/regional-test-setup.mjs
node --input-type=module <<'JS'
import fs from 'node:fs';
import path from 'node:path';
const file=path.join(process.env.HALLUMINA_RUNTIME_DIR,'engine/data/config/playerbot-planning.json');
const config=JSON.parse(fs.readFileSync(file));config.nativeFoodSupply=true;config.nativeAcquisition=true;
fs.writeFileSync(file,JSON.stringify(config,null,2)+'\n',{mode:0o600});
JS
node scripts/playerbots.mjs create --batch endurance-four-hour --count 100 \
  --seed pr17-four-hour-corrections-v1 \
  --profiles hallumina/config/playerbot-diverse-disposable.example.json
if HALLUMINA_TEST_COUNT=100 HALLUMINA_TEST_SECONDS=14400 \
  node scripts/regional-population-campaign.mjs; then
  :
else
  failure=$?
  # Preserve the original result and exit status even if evidence is partial.
  if test -f "$HALLUMINA_EVIDENCE_DIR/campaign.json"; then
    node scripts/summarize-endurance-evidence.mjs --failed "$HALLUMINA_EVIDENCE_DIR/campaign.json" \
      > "$HALLUMINA_EVIDENCE_DIR/anonymous-failure.json" || printf 'Diagnostic export unavailable. Keep the private evidence.\n' >&2
  fi
  exit "$failure"
fi
node scripts/summarize-endurance-evidence.mjs "$HALLUMINA_EVIDENCE_DIR/campaign.json" \
  > "$HALLUMINA_EVIDENCE_DIR/anonymous-summary.json"
printf 'Completed campaign and anonymous export: %s\n' "$HALLUMINA_EVIDENCE_DIR"
