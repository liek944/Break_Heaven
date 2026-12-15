# Break Heaven — Architecture, Hardening & Feature Progress

Tracking Round 1 milestones from [SPEC.md](SPEC.md) under [AGENTS.md](AGENTS.md) rules.

---

## Baseline Verification
- **Test Regression Baseline:** `npm test` (Vitest v5.1.2) -> 7 files, 45/45 passing (`tests/sim/loop.test.ts` 8/8, `tests/sim/combat.test.ts` 11/11, `tests/sim/boons.test.ts` 8/8, `tests/sim/ascension.test.ts` 5/5, `tests/sim/narrative.test.ts` 6/6, `tests/platform/audio.test.ts` 2/2, `tests/render/pixelConfig.test.ts` 5/5).
- **Lint / Build Status:** `npm run typecheck` (`tsc --noEmit`) -> 0 errors; `npm run lint` (`eslint .`) -> 0 errors (pure TS `src/sim/**` boundary enforced); `npm run build` (`vite build`) -> succeeded in 1.51s; CDP headless Chrome (`1280x720` desktop, `390x844` mobile portrait, `844x390` mobile landscape) -> 0 console/page errors, 0 failed asset URLs, `image-rendering: pixelated` canvas mounted, `docOverflowX: false`, 96x96 pixel portraits verified loaded (`elder-lei-zhen.png`, `immortal-yun-he.png`), Mortal Realm combat, Stone Gate Sovereign boss chamber, and Azure Spirit Realm visually verified.
- **Prior Releases / Cycles:** Round 1 (`BH-01`–`BH-06`, `6/6 COMPLETED`); Round 2 (`BH-07` implemented on `feat/style-pixel-art-pixi`).
- **Active Roadmap (Round 2 — High-Craft Pixel Art Visual Overhaul):** **BH-07 COMPLETED** (`feat/style-pixel-art-pixi`).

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
| **7** | **BH-07** | **High-Craft Pixel Art Isometric Renderer, Sprite Atlases & 32-bit Portraits (Effort: M)** | #5 | `COMPLETED` | `public/assets/pixel/*` (atlases, skies, 6 portraits), `src/render/pixelConfig.ts`, `src/render/pixelAssets.ts`, `src/render/pixelVfx.ts`, `src/render/stage.ts`, `src/ui/portraits.ts`, `src/ui/DialogueOverlay.tsx`, `src/index.css`, `tests/render/pixelConfig.test.ts` | `npm run typecheck`, `npm run lint`, `npm test` (45/45), `npm run build`, CDP desktop/mobile + boss + Azure visual check; branch `feat/style-pixel-art-pixi` |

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

### Work Package 7: BH-07 — High-Craft Pixel Art Isometric Renderer, Sprite Atlases & 32-bit Portraits
- **Status:** [x] **COMPLETED** (Priority 7 • Effort: M • Branch: `feat/style-pixel-art-pixi`)
- **Tasks**:
  - [x] Author lossless pixel-art spritesheet atlases (`public/assets/pixel/world-atlas.png/.json`, `entities-atlas.png/.json`), panoramic 320x180 realm skies (`sky-mortal.png`, `sky-azure.png`), and six 96x96 32-bit pixel-art character portraits (`public/assets/pixel/portraits/*.png`)
  - [x] Implement nearest-neighbor unified-texel-grid PixiJS v8 renderer (`src/render/pixelConfig.ts`, `src/render/pixelAssets.ts`, `src/render/pixelVfx.ts`, `src/render/stage.ts`) with floating cliff edges, animated pagoda pillars & braziers, HD-2D additive lantern glow, animated player/enemy/boss sprites & halos, stepped ground telegraphs, crescent sword slashes, radial shockwaves, dash ghosts, and pooled pixel particles
  - [x] Wire 96x96 pixel-art dialogue portraits (`src/ui/portraits.ts`, `src/ui/DialogueOverlay.tsx`) with glyph fallback and pixel-beveled Xianxia HUD/dialogue styling (`src/index.css`)
  - [x] Add unit tests (`tests/render/pixelConfig.test.ts`) and verify Mortal Realm, Boss Chamber, Azure Spirit Realm, and desktop/mobile viewports via headless Chrome CDP
- **Verified Summary:** `npm run typecheck` (0 errors), `npm run lint` (0 errors), `npm test` (7 files, 45/45 passing), `npm run build` (`dist/` built in 1.51s), and headless Chrome CDP visual verification (`1280x720`, `390x844`, `844x390`) confirming 0 console/page errors, 0 failed asset URLs, `image-rendering: pixelated`, `docOverflowX: false`, loaded 96x96 portraits, and visually verified Mortal Realm, Stone Gate Sovereign boss fight, and Azure Spirit Realm renders.
