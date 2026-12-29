# Independent PR19 review on VirtualBox

Run once on the owner's Ubuntu Server 26.04 guest with two vCPUs, about 4 GB RAM and a 25 GB disk. Keep the old worlds and test evidence untouched. Check [prerequisites](installation.md), free disk, swap and host sleep settings first. Keep the guest listeners private and avoid competing loads. From Windows PowerShell run

```powershell
ssh -p 2223 admin@127.0.0.1
```

Use these blocks in order in the same guest Bash session. Compare the printed SHA with the reviewed draft head. Stop on a mismatch, missing prerequisites, insufficient space or occupied ports.

```bash
set -euo pipefail
umask 077
nproc
free -h
df -h "$HOME"
ss -ltn
test -z "$(ss -H -ltn 'sport = :8888 or sport = :8898 or sport = :43594')"
test "$(node -v)" = v24.22.3
test "$(npm -v)" = 11.19.1
test "$(bun -v)" = 1.4.5
run=$(mktemp -d "$HOME/hallumina-pr19.XXXXXX")
printf 'Private run directory %s\n' "$run"
git clone --no-checkout https://github.com/firstuserlastname123/hallumina-r289.git "$run/source"
cd "$run/source"
git fetch origin refs/heads/feat/native-account-progression
git checkout --detach FETCH_HEAD
git rev-parse HEAD | tee "$run/reviewed-sha"
tested=fdbad4291c7ae4009c69d41a503342ab0cc5a673
git merge-base --is-ancestor "$tested" HEAD
git diff --exit-code "$tested" HEAD -- hallumina scripts engine content rs2b0t .gitmodules
git submodule update --init --recursive
bash scripts/install.sh
node scripts/verify-upstreams.mjs
test -z "$(git status --porcelain)"
```

## Separate progression cohort

The stopped test world follows the same deterministic provisioning order as development. The second batch supplies [controlled starting conditions](pr19-progression.md). Keep these results separate from the ordinary population.

```bash
export HALLUMINA_RUNTIME_DIR="$run/fixture-world"
export HALLUMINA_EVIDENCE_DIR="$run/fixture-receipts"
node scripts/runtime.mjs prepare --disposable-playerbots
node scripts/runtime.mjs build
node scripts/accounts.mjs init --offline-sql
HALLUMINA_TEST_PLANNING=1 node scripts/regional-test-setup.mjs
node scripts/playerbots.mjs create --batch native-follow-up-fixtures --count 15 --seed maze-fish-native-v1
node scripts/playerbots.mjs create --batch progression-fixtures --count 18 --seed pr19 --profiles hallumina/config/playerbot-diverse-disposable.example.json
node --import ./engine/node_modules/tsx/dist/loader.mjs --test --test-concurrency=1 \
  scripts/account-progression.integration.test.mjs | tee "$run/fixtures.log"
test "$(find "$run/fixture-receipts" -name '*.json' | wc -l)" -eq 10
```

Require ten passes, clean matching source and pins. Each of two concurrent shortfalls must produce owned native pickups, one verified purchase, appropriate use, positive subsequent skill XP, exact logout bytes, restored holdings and no duplicate request. Require a melee kill after equipping, a gathered-log sale, five price-adjusted purchases and a sixth refusal on empty stock. Reject lost holds or credit for unverified transactions. This fixture captures transport and simulates acknowledgements.

## Diverse population and reload

The wrapper preserves the existing diverse preset, 100-character seed, caps and native clock. It opts into food supply and acquisition. Do not reroll or adjust starting wealth. Retain the printed directory privately before disconnecting. This launches one four-hour run followed, only on successful export, by a short authenticated reload of the same saves.

```bash
cat > "$run/observe.sh" <<'BASH'
set -euo pipefail
umask 077
run=$1
trap 'printf "%s\n" "$?" > "$run/exit-status"' EXIT
cd "$run/source"
test "$(git rev-parse HEAD)" = "$(cat "$run/reviewed-sha")"
export HALLUMINA_RUNTIME_DIR="$run/world"
export HALLUMINA_EVIDENCE_DIR="$run/evidence"
bash scripts/run-endurance-four-hour.sh
export HALLUMINA_EVIDENCE_DIR="$run/reload"
if HALLUMINA_TEST_COUNT=100 HALLUMINA_TEST_SECONDS=35 node scripts/regional-population-campaign.mjs
then
  node scripts/summarize-endurance-evidence.mjs "$run/evidence/campaign.json" \
    "$run/reload/campaign.json" > "$run/anonymous-with-reload.json"
else
  result=$?
  if test -f "$run/reload/campaign.json"
  then
    node scripts/summarize-endurance-evidence.mjs --failed "$run/reload/campaign.json" \
      > "$run/reload/anonymous-failure.json" || printf 'Reload diagnostic export failed\n' >&2
  fi
  exit "$result"
fi
BASH
nohup bash "$run/observe.sh" "$run" > "$run/observer.log" 2>&1 < /dev/null &
printf 'Observer PID %s in %s\n' "$!" "$run"
```

After reconnecting, set `run` to the exact printed private directory. An absent exit-status file means completion is unconfirmed. Preserve the original error, private log and any `evidence/anonymous-failure.json` or reload failure export. Do not retry automatically. Failure exports are diagnostic only.

```bash
set -euo pipefail
cat "$run/exit-status"
test "$(cat "$run/exit-status")" = 0
node --input-type=module - "$run/anonymous-with-reload.json" <<'JS'
import fs from 'node:fs';
const {campaigns,restarts}=JSON.parse(fs.readFileSync(process.argv[2]));
for(const c of campaigns){
  const {recent,...totals}=c.acquisitions;
  console.log(JSON.stringify({sha:c.sourceCommit,dirty:c.sourceDirty,result:c.result,
    seconds:c.observedHoldSeconds,coverage:c.populationCoverage,characters:c.characters,
    saves:c.exactNativeSaves,logouts:c.completedLogouts,failed:c.failedSaves,
    leaks:c.unreleasedOwners,errors:c.controllerErrors,xp:c.nativeXpGained,
    overruns:c.performance.overruns,whole:c.performance.wholeCampaignTicks,
    full:c.performance.observationTicksAfterFirstFullPopulation,
    rssMiB:c.performance.peakSampledRssMiB,targets:c.targets,totals},null,2));
}
console.log(restarts);
JS
```

## Decision gates

Observer exit zero alone cannot approve this PR. Report the actual SHA, VM load, native measurements, recovery traces and any exceptions. Compare the [December 28 PR18 baseline](../PROJECT_STATUS.md) including XP, interventions, event resolutions and same- versus cross-activity recoveries.

* Require both observations to be clean at the reviewed SHA with identical staged hashes, 100 uninterrupted authenticated characters at native-tick resolution, 100 exact saves and acknowledged logouts each, zero failed saves, unreleased owners, controller errors and native overruns. Require at least 14,400 seconds after full activation in the main observation, zero dips and both whole and full-population P99 at most 150 ms. Report reload timings separately.
* For the main observation require at least 85 recently productive, at most 10 sustained inactive and at most five intervention-held. Require a nonempty final hour with at least 90% of its samples at 70+ productive. PR18 had 71, 9, 1 and 106/118 respectively. Neither prior exception carries forward. Any exception needs explicit owner acceptance.
* Require at least one ordinary account in the four-hour cohort to select an objective, earn private coins, spend earned coins on a verified tool purchase and resume productive training with that tool. Use `acquisitions.recent` to link the same ordinal, request, price, receipt and XP. If older evidence rolled off, check the private native events locally. Insufficient evidence or zero attempts leaves PR19 unvalidated. Require the separate melee, sale and contention proofs above even if ordinary profiles retain better weapons. Report actual population counts including zeroes.
* Report all acquisition totals, reasons, outstanding work and audit counts. Require one verified result per successful request, zero ambiguous transactions, zero unexplained currency or item changes and zero duplicates. Compare `saveAudit.retained` with verified purchases and investigate every residual against native receipts, deaths and losses. Confirm all buyers and earners were checked. Confirm the second observation authenticated all 100 and `restarts[0]` has `exactHashes` and `exactNativeState` true. These compare the drained saves with the next pre-login read. Review any new requests against restored holdings.
* Share only reviewed anonymous summaries and fixture receipts. Keep raw campaigns, identities, keys, logs, databases and saves private. Merge and deployment remain separate owner decisions.
