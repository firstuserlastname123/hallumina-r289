# Hallumina-owned code and configuration

`config/world.example.json` is a secret-free partial configuration merged with the
pinned engine's defaults. `scripts/runtime.mjs prepare` copies it into a fresh
external runtime. `.env.example` documents the launch wrapper's single environment
variable. Engine settings come from `data/config/world.json`, not process env vars.

`tutorial-skip.mjs` owns the exact-source overlay for the staged RuneScape Guide;
`compile-scripts.mjs` uses the pinned server compiler for stopped-world content
updates. See [eligibility, deployment and rollback](../docs/tutorial-skip.md).

Hallumina-specific orchestration and overlays belong here, keeping upstream
repositories updateable. No extension framework or autonomous playerbot gameplay
is implemented.
