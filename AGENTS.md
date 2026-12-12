# Break Heaven — Agent Rules

## Before any task

Read [SPEC.md](SPEC.md) in full. If it conflicts with my chat
message, the file wins — flag the conflict and stop.

## Hard rules

- Implement exactly one active milestone (`BH-01` through `BH-06` in [SPEC.md](SPEC.md)) per session. Stop at its boundary.
- No library outside the approved stack without asking (Node `v22.23.2`, `npm 12.2.0`, TypeScript, Vite, PixiJS v8, React + React DOM, Vitest, ESLint; PWA + Capacitor wrapping deferred to `BH-06`+).
- Observed greenfield baseline: workspace `/home/keil/Break_Heaven` has `0` source/config files, no `.git` repository, and no `package.json` (`pnpm` and `bun` are not installed; use `npm`). Starting in `BH-01`, establish and verify `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build` (0/0 baseline tests until `BH-01` adds `tests/sim/loop.test.ts`).
- Enforce headless simulation isolation: `src/sim/` MUST contain pure TypeScript only, with zero imports from `pixi.js`, `react`, `react-dom`, or browser/DOM globals, and must take an injectable seeded RNG (`src/sim/rng.ts`) for deterministic replay and testing.
- Run simulation updates on a fixed 60 Hz timestep accumulator (`src/sim/loop.ts`), keeping rendering (`src/render/`) and React UI (`src/ui/`) strictly as snapshot consumers and input/action emitters.
- Model all cultivation boons—Senior Cultivator blessings, Ancient Spirit Artifacts, and Forbidden Techniques (including drawback/backlash hooks)—through the event-driven modifier and synergy-tag pipeline in `src/sim/boons/`.
- Preserve strict 3-layer state separation (`RunState`, `WorldState`, `DaoMetaState`) with versioned `localStorage` persistence (`src/platform/storage.ts`) and keep worlds pluggable as data packs under `src/data/worlds/` so ascending to a new world requires no core engine rewrites.
- Maintain mobile-first browser ergonomics: lock viewport touch gestures (`touch-action: none`), support safe-area insets, and keep desktop keyboard/mouse parity alongside touch controls (`src/ui/TouchControls.tsx`, `src/platform/input.ts`).
- Never guess an API signature, schema, or config key. Inspect existing code before calling.

## Definition of done for a milestone

1. `npm run typecheck` and `npm run lint` pass with 0 errors.
2. `npm test` (Vitest) passes with 0 failures (baseline + new milestone tests).
3. `npm run build` (Vite production bundle) succeeds with 0 errors.
4. Deliverables specified in [SPEC.md](SPEC.md) for the active milestone are verified in runtime/terminal (and desktop/mobile browser viewport when UI or rendering is touched).
5. [SPEC.md](SPEC.md) and [PROGRESS.md](PROGRESS.md) updated with deliverable summary, test counts, and completed checklists.
6. Committed on branch `feat/<ID>-<name>`, `fix/<ID>-<name>`, or `chore/<ID>-<name>` with a descriptive conventional commit message (after `BH-01` initializes git on `main`).

## Do not

- Refactor or alter code outside this milestone's designated scope.
- Silently modify core formulas, schemas, defaults, or contracts outside active [SPEC.md](SPEC.md) scope.
- Mark work complete that you have not executed and verified in the terminal.
- Import `pixi.js`, `react`, `react-dom`, or DOM/browser APIs inside `src/sim/`.
