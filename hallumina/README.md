# Hallumina-owned code and configuration

`config/world.example.json` is a secret-free partial configuration merged with the
pinned engine's defaults. `scripts/runtime.mjs prepare` copies it into a fresh
external runtime. `.env.example` documents the runtime directory and optional
default-off pilot opt-in. Engine settings come from `data/config/world.json`.

`tutorial-skip.mjs` owns the exact-source overlay for the staged RuneScape Guide;
`compile-scripts.mjs` uses the pinned server compiler for stopped-world content
updates. See [eligibility, deployment and rollback](../docs/tutorial-skip.md).

`playerbot-overlay.mjs` stages the validated native lifecycle integration and the
parent-owned `playerbots/autonomous/` modules. The pilot uses genuine saved Player
entities, native authentication/ownership, ordinary movement and acknowledged
native persistence. See [pilot operation, deployment and rollback](../docs/autonomous-playerbots.md).

Hallumina-specific orchestration and overlays belong here, keeping upstream
repositories updateable. No population scheduler or broader gameplay AI is added.

Multi-character population operation, configuration and stopped-world deployment:
[population guide](../docs/playerbot-population.md). Both autonomous modes remain
disabled by default; enabling population mode starts with target zero.
