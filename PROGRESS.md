# Break Heaven — Architecture, Hardening & Feature Progress

Tracking Round 1 milestones from [SPEC.md](SPEC.md) under [AGENTS.md](AGENTS.md) rules.

---

## Baseline Verification
- **Test Regression Baseline:** `npm test` (Vitest v5.1.2) -> 6 files, 40/40 passing (`tests/sim/loop.test.ts` 8/8, `tests/sim/combat.test.ts` 11/11, `tests/sim/boons.test.ts` 8/8, `tests/sim/ascension.test.ts` 5/5, `tests/sim/narrative.test.ts` 6/6, `tests/platform/audio.test.ts` 2/2).
- **Lint / Build Status:** `npm run typecheck` (`tsc --noEmit`) -> 0 errors; `npm run lint` (`eslint .`) -> 0 errors (pure TS `src/sim/**` boundary enforced); `npm run build` (`vite build`) -> succeeded (`dist/manifest.webmanifest` and `dist/icon.svg` emitted); CDP headless Chrome (`1280x720` desktop, `390x844` mobile portrait, `844x390` mobile landscape) -> 0 errors, canvas mounted, `docOverflowX: false`, `/manifest.webmanifest` HTTP 200, `.bh-audio-btn` mute toggle, full vertical slice ascension to `Azure Spirit Realm` (`Asc 1`) with `localStorage['break-heaven:save']` verified under SwiftShader WebGL.
- **Prior Releases / Cycles:** None (git initialized on `main`, `BH-01` implemented on `chore/BH-01-repo-toolchain-scaffold`, `BH-02` implemented on `feat/BH-02-isometric-combat-touch`, `BH-03` implemented on `feat/BH-03-cultivation-boon-engine`, `BH-04` implemented on `feat/BH-04-world-boss-ascension`, `BH-05` implemented on `feat/BH-05-reactive-narrative-queue`, `BH-06` implemented on `feat/BH-06-mobile-pwa-polish`; `node -v` -> `v22.23.2`, `npm -v` -> `12.2.0`, `git --version` -> `git version 2.53.0`).
- **Active Roadmap (Round 1 — Foundation & Vertical Slice):** **6/6 COMPLETED** (`BH-01` `COMPLETED`, `BH-02` `COMPLETED`, `BH-03` `COMPLETED`, `BH-04` `COMPLETED`, `BH-05` `COMPLETED`, `BH-06` `COMPLETED`).

---

## Work Package Roadmap (from SPEC.md)

| Priority | ID | Work Package | Findings | Status | Target Deliverables | Verification Target |
| :---: | :---: | :--- | :---: | :---: | :--- | :--- |
| **1** | **BH-01** | **Repo, Toolchain & Headless Core Scaffold (Effort: S)** | #1, #2, #3, #4 | `COMPLETED` | `.gitignore`, `package.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `index.html`<br>`src/sim/loop.ts`, `src/sim/rng.ts`, `tests/sim/loop.test.ts` | `npm run typecheck`, `npm run lint`, `npm test` (8/8), `npm run build`; branch `chore/BH-01-repo-toolchain-scaffold` |
| **2** | **BH-02** | **Isometric Movement, Combat Loop & Mobile Touch Controls (Effort: M)** | #4, #5 | `COMPLETED` | `src/sim/iso.ts`, `src/sim/combat.ts`, `src/render/stage.ts`<br>`src/ui/TouchControls.tsx`, `src/ui/App.tsx`, `src/platform/input.ts`, `tests/sim/combat.test.ts` | `npm run typecheck`, `npm run lint`, `npm test` (17/17), `npm run build`, CDP desktop/mobile check; branch `feat/BH-02-isometric-combat-touch` |
| **3** | **BH-03** | **Cultivation Boon Engine (Seniors, Artifacts & Forbidden Techniques) (Effort: M)** | — | `COMPLETED` | `src/sim/boons/engine.ts`, `src/sim/boons/types.ts`, `src/data/worlds/mortal-realm/boons.ts`<br>`src/ui/BoonSelectModal.tsx`, `tests/sim/boons.test.ts` | `npm run typecheck`, `npm run lint`, `npm test` (25/25), `npm run build`, CDP modal check; branch `feat/BH-03-cultivation-boon-engine` |
| **4** | **BH-04** | **Chamber Run Loop, World-Limit Boss & World Ascension (Effort: M)** | — | `COMPLETED` | `src/sim/state/types.ts`, `src/sim/world/run.ts`, `src/platform/storage.ts`<br>`src/data/worlds/index.ts`, `src/data/worlds/mortal-realm/index.ts`, `src/data/worlds/azure-spirit-realm/index.ts`, `src/ui/BreakthroughModal.tsx`, `tests/sim/ascension.test.ts` | `npm run typecheck`, `npm run lint`, `npm test` (30/30), `npm run build`, CDP boss/ascension check; branch `feat/BH-04-world-boss-ascension` |
| **5** | **BH-05** | **Reactive World Narrative & Dialogue Queue (Effort: S)** | — | `COMPLETED` | `src/sim/narrative/queue.ts`, `src/data/worlds/mortal-realm/dialogue.ts`<br>`src/ui/DialogueOverlay.tsx`, `tests/sim/narrative.test.ts` | `npm run typecheck`, `npm run lint`, `npm test` (36/36), `npm run build`, CDP dialogue check; branch `feat/BH-05-reactive-narrative-queue` |
| **6** | **BH-06** | **Mobile Browser Polish, PWA Packaging & Playtest Readiness (Effort: S)** | #4 | `COMPLETED` | `public/manifest.webmanifest`, `public/icon.svg`, `src/platform/audio.ts`, `src/ui/App.tsx`<br>`src/sim/combat.ts` (input buffer & auto-aim assist), `tests/platform/audio.test.ts`, `docs/mobile-playtest-checklist.md` | `npm run typecheck`, `npm run lint`, `npm test` (40/40), `npm run build`, CDP desktop/mobile vertical slice check; branch `feat/BH-06-mobile-pwa-polish` |

---

## Detailed Work Package Checklists

### Work Package 1: BH-01 — Repo, Toolchain & Headless Core Scaffold
- **Status:** [x] **COMPLETED** (Priority 1 • Effort: S • Branch: `chore/BH-01-repo-toolchain-scaffold`)
- **Tasks**:
  - [x] Initialize git repository (`git init`) with Node/Vite `.gitignore` and baseline `main` commit
  - [x] Scaffold `package.json` (TypeScript, Vite, PixiJS v8, React, Vitest, ESLint) with `dev`, `build`, `typecheck`, `lint`, and `test` scripts
  - [x] Configure mobile-locked `index.html` viewport (`touch-action: none`, safe-area CSS vars) and base directory skeleton (`src/sim/`, `src/render/`, `src/ui/`, `src/data/`, `src/platform/`, `tests/`)
  - [x] Configure ESLint isolation rule forbidding `pixi.js`, `react`, `react-dom`, and browser globals inside `src/sim/**`
  - [x] Implement fixed 60 Hz simulation accumulator (`src/sim/loop.ts`) and injectable seeded RNG (`src/sim/rng.ts`) with Vitest unit tests passing
- **Verified Summary:** `npm run typecheck` (0 errors), `npm run lint` (0 errors + negative `src/sim/` boundary probe caught `no-restricted-imports` and `no-restricted-globals`), `npm test` (1 file, 8/8 passing), and `npm run build` (`dist/` bundle generated).

### Work Package 2: BH-02 — Isometric Movement, Combat Loop & Mobile Touch Controls
- **Status:** [x] **COMPLETED** (Priority 2 • Effort: M • Branch: `feat/BH-02-isometric-combat-touch`)
- **Tasks**:
  - [x] Implement canonical 2:1 isometric coordinate projection (`src/sim/iso.ts`) and chamber boundary collision
  - [x] Implement player movement, melee combo, dash with i-frames, special technique, knockback, and enemy telegraph/hitbox AI in `src/sim/combat.ts`
  - [x] Build PixiJS v8 2D isometric chamber renderer (`src/render/stage.ts`) with Y-depth sorting, hit-flash, slash trails, and oriental placeholder visuals
  - [x] Build React mobile touch controls (`src/ui/TouchControls.tsx`: floating virtual thumbstick + Attack/Dash/Technique/Artifact buttons) with keyboard/mouse parity (`src/platform/input.ts`)
  - [x] Add deterministic combat/dash/i-frame unit tests in `tests/sim/combat.test.ts` and verify 60fps playability in desktop & mobile browser viewport
- **Verified Summary:** `npm run typecheck` (0 errors), `npm run lint` (0 errors), `npm test` (2 files, 17/17 passing), `npm run build` (`dist/` bundle generated), and headless Chrome CDP check on `1280x720` desktop & `390x844` mobile viewports (0 errors, canvas & controls verified).

### Work Package 3: BH-03 — Cultivation Boon Engine (Seniors, Artifacts & Forbidden Techniques)
- **Status:** [x] **COMPLETED** (Priority 3 • Effort: M • Branch: `feat/BH-03-cultivation-boon-engine`)
- **Tasks**:
  - [x] Implement event-driven boon & modifier pipeline (`onAttack`, `onDash`, `onHit`, `onKill`, `onCast`, `onTakeDamage`) with stat stacking and synergy tags in `src/sim/boons/`
  - [x] Support distinct boon archetypes: Senior Cultivator blessings, Ancient Spirit Artifacts, and Forbidden Techniques with drawback/backlash hooks (e.g., HP drain, qi deviation)
  - [x] Author initial starter set of Senior Cultivator, Artifact, and Forbidden Technique definitions plus at least 2 dual-synergy resonances
  - [x] Build chamber-clear reward selection and React boon-card overlay (`src/ui/BoonSelectModal.tsx`) showing rarity, tags, and forbidden drawbacks
  - [x] Add unit tests in `tests/sim/boons.test.ts` verifying hook ordering, synergy unlocks, and forbidden drawback triggers
- **Verified Summary:** `npm run typecheck` (0 errors), `npm run lint` (0 errors), `npm test` (3 files, 25/25 passing), `npm run build` (`dist/` bundle generated), and headless Chrome CDP check (`1280x720` desktop & `390x844` mobile) verifying Wave 1 clear -> `<dialog>` `BoonSelectModal` with 3 archetypes, `Esc` guard, mobile layout fit, and Wave 2 resume (0 console/page errors).

### Work Package 4: BH-04 — Chamber Run Loop, World-Limit Boss & World Ascension
- **Status:** [x] **COMPLETED** (Priority 4 • Effort: M • Branch: `feat/BH-04-world-boss-ascension`)
- **Tasks**:
  - [x] Implement 3-layer state model (`RunState`, `WorldState`, `DaoMetaState`) and versioned `localStorage` persistence adapter (`src/platform/storage.ts`)
  - [x] Package first World Pack (`src/data/worlds/mortal-realm/`) with chamber sequence, enemy waves, local reward pool, and multi-phase World-Limit Guardian Boss
  - [x] Implement death reset (wipe `RunState`, preserve `DaoMetaState` & world flags) and breakthrough/ascension transition upon defeating the World-Limit Boss
  - [x] Add second pluggable World Pack (`src/data/worlds/azure-spirit-realm/`) to prove multi-world travel works purely through data packs without engine rewrites
  - [x] Add unit tests in `tests/sim/ascension.test.ts` covering persistence round-trips, death reset invariants, and world-to-world ascension state transitions
- **Verified Summary:** `npm run typecheck` (0 errors), `npm run lint` (0 errors), `npm test` (4 files, 30/30 passing), `npm run build` (`dist/` bundle generated), and headless Chrome CDP check (`1280x720` desktop & `390x844` mobile) verifying `localStorage` persistence, Boss HP bar layout (`noOverlap: true`), native `<dialog>` `BreakthroughModal` (`Esc` guard), and ascension to `Azure Spirit Realm` (`Asc 1`, 0 console/page errors).

### Work Package 5: BH-05 — Reactive World Narrative & Dialogue Queue
- **Status:** [x] **COMPLETED** (Priority 5 • Effort: S • Branch: `feat/BH-05-reactive-narrative-queue`)
- **Tasks**:
  - [x] Implement condition-gated, priority-ordered dialogue selector (`src/sim/narrative/queue.ts`) with `once` flags evaluated against persistent run/world history
  - [x] Record narrative trigger facts (last killer, forbidden techniques equipped, boss attempts, realm ascensions) into `DaoMetaState` / `WorldState`
  - [x] Author initial reactive dialogue entries for Senior Cultivators, artifact spirits, and pre/post-boss encounters in `mortal-realm`
  - [x] Build *Hades*-style React portrait dialogue overlay (`src/ui/DialogueOverlay.tsx`) with tap-to-advance and mobile-readable typography
  - [x] Add unit tests in `tests/sim/narrative.test.ts` verifying priority ranking, condition matching, and once-only deduplication
- **Verified Summary:** `npm run typecheck` (0 errors), `npm run lint` (0 errors), `npm test` (5 files, 36/36 passing), `npm run build` (`dist/` bundle generated in 1.41s), and headless Chrome CDP check (`1280x720` desktop & `390x844` mobile) verifying `DialogueOverlay` (`<dialog>`, tap-to-advance `1/2 -> 2/2`, `Esc` dismiss, `seenDialogueIds: ["mortal-intro-elder"]`, no replay on reload, `docOverflowX: false`, 0 console/page errors).

### Work Package 6: BH-06 — Mobile Browser Polish, PWA Packaging & Playtest Readiness
- **Status:** [x] **COMPLETED** (Priority 6 • Effort: S • Branch: `feat/BH-06-mobile-pwa-polish`)
- **Tasks**:
  - [x] Implement Web Audio unlock on first tap (`src/platform/audio.ts`) with placeholder combat/dash/breakthrough SFX hooks
  - [x] Add touch combat ergonomics: attack/dash input buffering and subtle auto-aim assist toward nearest in-range enemy for glass controls
  - [x] Add installable PWA manifest, viewport/safe-area polish, and Vite LAN-host preview script for zero-friction phone playtesting
  - [x] Verify end-to-end vertical slice (combat -> boons -> dialogue -> World-Limit Boss -> ascension to World 2) on desktop and mobile browser viewports, and document Capacitor next-step readiness
- **Verified Summary:** `npm run typecheck` (0 errors), `npm run lint` (0 errors), `npm test` (6 files, 40/40 passing), `npm run build` (`dist/manifest.webmanifest` & `dist/icon.svg` emitted), `npm run preview:lan`, and headless Chrome CDP check (`1280x720`, `390x844`, `844x390`) verifying 0 errors, `docOverflowX: false`, valid `/manifest.webmanifest`, `.bh-audio-btn` toggle, and full vertical slice ascension to `Azure Spirit Realm` (`Asc 1`).
