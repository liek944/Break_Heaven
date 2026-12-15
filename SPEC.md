# Break Heaven — Architecture, Audit & Hardening Specification
**Updated:** 2026-12-15 (Round 1 BH-06 completed; 6/6 milestones completed)  
**Baseline Verified:** `npm run typecheck` -> 0 errors; `npm run lint` -> 0 errors (ESLint `src/sim/**` isolation verified); `npm test` -> 6 files, 40/40 passing (`tests/sim/loop.test.ts` 8/8, `tests/sim/combat.test.ts` 11/11, `tests/sim/boons.test.ts` 8/8, `tests/sim/ascension.test.ts` 5/5, `tests/sim/narrative.test.ts` 6/6, `tests/platform/audio.test.ts` 2/2); `npm run build` -> Vite 8.4.2 bundle succeeded (`dist/manifest.webmanifest` & `dist/icon.svg` emitted); CDP headless Chrome check (`1280x720` desktop, `390x844` mobile portrait, `844x390` mobile landscape) -> 0 console/page errors, canvas mounted (`1280x720`, `390x844`, `844x390`), `docOverflowX: false`, `/manifest.webmanifest` HTTP 200 valid JSON, `.bh-audio-btn` toggle (`false/SFX -> true/Muted -> false/SFX`), full vertical slice (`combat -> boons -> dialogue -> Stone Gate Sovereign -> Azure Spirit Realm`, `Asc 1`), `localStorage['break-heaven:save']` (`schemaVersion: 1`); `node -v` -> `v22.23.2`; `npm -v` -> `12.2.0`; `git --version` -> `git version 2.53.0`; `pnpm -v` -> `pnpm: command not found`; `bun -v` -> `bun: command not found`  
**Prior Releases / Cycles:** None (greenfield repository)  
**Active Roadmap:** Round 1 — Foundation & Vertical Slice (`BH-01` through `BH-06`, `6/6 COMPLETED`)

---

## Executive Summary

**What this repo does:** Greenfield repository for **Break Heaven**, a *Hades*-inspired 2D isometric Chinese cultivation (Xianxia) action roguelite where players battle through chambers, receive boons from Senior Cultivators, Ancient Spirit Artifacts, and Forbidden Techniques, defeat a World-Limit Guardian Boss, and ascend into higher realms (`0` source or config files exist on disk yet).  
**Assumed runtime / load:** Mobile-first browser runtime (iOS Safari / Android Chrome and desktop browsers via Vite + PixiJS v8 WebGL + React HTML/CSS overlay), single-player 60 Hz client simulation with `localStorage` persistence and future PWA/Capacitor native wrapping.

**Verdict:** Not runnable or testable yet—no git repository, `package.json`, build/test/lint scripts, or source modules exist on disk; `BH-01` must establish the repository, toolchain, and isolated headless simulation core before gameplay implementation begins.  
**Lean Opportunity:** No dead code or unused dependencies exist yet; keep Round 1 lean by using pluggable data-driven World Packs (`src/data/worlds/`) and avoiding premature backend servers, native Capacitor scaffolding, or custom physics engines before the core vertical slice is playable.

---

## Architecture & Module Map

| Module / Path | Responsibility & Boundaries |
| :--- | :--- |
| `src/sim/` | Pure TypeScript 60 Hz fixed-timestep headless simulation (`loop.ts`, `rng.ts`, `iso.ts`, `combat.ts`); zero `pixi.js`, `react`, `react-dom`, or DOM global imports; deterministic via injectable seeded RNG. |
| `src/sim/boons/` | Event-driven modifier and synergy-tag engine (`types.ts`, `engine.ts`: `onAttack`, `onDash`, `onHit`, `onKill`, `onCast`, `onTakeDamage`) covering Senior Cultivator blessings, Ancient Spirit Artifacts, and Forbidden Techniques with drawback hooks. |
| `src/sim/narrative/` | Condition-gated, priority-ordered reactive dialogue queue (`queue.ts`) evaluated against persistent run/world history flags and `once` deduplication. |
| `src/sim/state/` | Three-layer state separation (`types.ts`: `RunState`, `WorldState`, `DaoMetaState`, `WorldPack`, `PersistedSaveData`) isolating per-run reset from realm progress and cross-world Dao meta-progression. |
| `src/sim/world/` | Chamber run orchestrator (`run.ts`: chamber progression, multi-phase World-Limit Boss spawning, death reset, world travel, narrative triggers, and data-driven ascension). |
| `src/data/worlds/` | Pluggable data-driven World Packs (`index.ts`, `mortal-realm/` with `boons.ts` & `dialogue.ts`, `azure-spirit-realm/` with palettes, chamber encounters, scaled foes, multi-phase bosses, boons, resonances, and reactive dialogues) enabling world-to-world ascension without core engine rewrites. |
| `src/render/` | PixiJS v8 2D isometric renderer (`stage.ts`: 2:1 projection, Y-depth sorting, slash arcs, telegraphs, hit-flash, boss visuals, world palette swapping, camera follow/shake) strictly consuming read-only simulation snapshots. |
| `src/ui/` | React + HTML/CSS overlay (`App.tsx` world-run loop & Boss/Meta HUD, `TouchControls.tsx` floating thumbstick + action cluster, `DialogueOverlay.tsx` *Hades*-style `<dialog>` portrait dialogue box, `BoonSelectModal.tsx` native `<dialog>` reward cards, `BreakthroughModal.tsx` native `<dialog>` realm ascension overlay). |
| `src/platform/` | Normalized touch + keyboard/mouse input mapper (`input.ts`), versioned `localStorage` persistence adapter (`storage.ts`), and first-tap Web Audio unlock + procedural SFX controller (`audio.ts`); ready for future Capacitor bridge. |
| `public/` & `docs/` | Installable PWA web manifest (`public/manifest.webmanifest`), vector emblem icon (`public/icon.svg`), and mobile LAN playtest & Capacitor readiness checklist (`docs/mobile-playtest-checklist.md`). |
| `tests/` | Vitest unit and determinism tests (`tests/sim/loop.test.ts`, `tests/sim/combat.test.ts`, `tests/sim/boons.test.ts`, `tests/sim/ascension.test.ts`, `tests/sim/narrative.test.ts`, `tests/platform/audio.test.ts`). |

---

## Audit Findings

### Must Fix

1. **No Git Repository Initialized** (`/home/keil/Break_Heaven`)
   - **What this is:** Version control root for tracking commits, branches, and milestone boundaries.
   - **Problem:** `git -C /home/keil/Break_Heaven status -s` and `git log --oneline -n 20` both fail with `fatal: not a git repository (or any of the parent directories): .git`, and no `.gitignore` exists.
   - **Fix:** Run `git init` in `/home/keil/Break_Heaven`, add a Node/Vite `.gitignore`, and create the initial baseline `main` commit in `BH-01`.
   - **If we skip it:** Milestone branch isolation (`chore/BH-01-*`, `feat/BH-02-*`), diff reviews, and rollback safety cannot operate.

2. **No Project Manifest, TypeScript/Vite Toolchain, or Verification Scripts** (`/home/keil/Break_Heaven`)
   - **What this is:** Build, typecheck, lint, and test entrypoints (`package.json`, `tsconfig.json`, `vite.config.ts`, `eslint.config.js`, `index.html`).
   - **Problem:** Directory listing shows `0` files in `/home/keil/Break_Heaven`; there is no dependency manifest or runnable `dev`, `build`, `typecheck`, `lint`, or `test` script (`npm 12.2.0` and `node v22.23.2` are present, while `pnpm` and `bun` are not installed).
   - **Fix:** Scaffold `package.json` (TypeScript, Vite, PixiJS v8, React + React DOM, Vitest, ESLint) and baseline configs with a working `src/sim/loop.ts`, `src/sim/rng.ts`, and `tests/sim/loop.test.ts` test suite in `BH-01`.
   - **If we skip it:** No code can compile, bundle, lint, or pass automated verification.

### Should Fix

3. **No ESLint Boundary Enforcement for Headless Simulation** (`/home/keil/Break_Heaven`)
   - **What this is:** Automated architectural guard keeping `src/sim/` decoupled from PixiJS, React, and browser globals.
   - **Problem:** Without an explicit `eslint.config.js` restriction on `src/sim/**`, rendering or DOM imports can accidentally leak into combat, boon, or state logic.
   - **Fix:** Configure ESLint `no-restricted-imports` and non-DOM environment rules for `src/sim/**` in `BH-01` and enforce `npm run lint` in every milestone Definition of Done.
   - **If we skip it:** Headless Vitest determinism tests break when DOM/WebGL globals leak into simulation modules.

4. **Mobile Browser Touch & Viewport Safeguards Not Configured** (`/home/keil/Break_Heaven`)
   - **What this is:** Mobile browser shell (`index.html`, safe-area CSS, touch input normalization, and audio unlock).
   - **Problem:** Default browser pages allow pinch-zoom, pull-to-refresh, overscroll bounce, and double-tap zoom, and block Web Audio until a user gesture—degrading action combat on phones.
   - **Fix:** Lock `index.html` viewport with `touch-action: none` and safe-area CSS variables in `BH-01`, pair touch + keyboard/mouse input in `BH-02`, and add Web Audio unlock plus touch combat ergonomics in `BH-06`.
   - **If we skip it:** Phone playtests suffer accidental scrolling/zooming, clipped HUD controls, and silent audio.

### Nice to Have

5. **No Art Asset & Isometric Projection Convention Defined Yet** (`/home/keil/Break_Heaven`)
   - **What this is:** Canonical 2:1 isometric coordinate projection (`src/sim/iso.ts`) and placeholder visual style guide for chambers, cultivators, and VFX.
   - **Problem:** Without a single canonical projection helper and Y-depth sort contract, hitboxes in simulation space and sprites in PixiJS screen space will drift out of alignment.
   - **Fix:** Define `src/sim/iso.ts` as the single source of truth for world-to-screen and screen-to-world projection alongside `src/render/stage.ts` in `BH-02`.
   - **If we skip it:** Attacks, enemy telegraphs, and tap/aim coordinates mismatch visual positions on screen.

### Not Checked

- Live mobile browser rendering, touch latency, and 60fps WebGL profiling on physical iOS Safari and Android Chrome devices (no app exists yet).
- Native Capacitor iOS/Android wrapping, Xcode/Android SDK toolchains, and native haptic plugins (deferred past Round 1).
- Mobile Web Audio unlock and SFX mixing behavior across silent-switch/background-tab transitions.
- Final oriental/Xianxia sprite art, portrait illustrations, and shader performance on low-end mobile GPUs.

---

## Design Constraints

- **Approved Stack Only:** Node `v22.23.2`, `npm 12.2.0`, TypeScript, Vite, PixiJS v8, React + React DOM, Vitest, ESLint. Do not introduce additional runtime or build libraries without explicit user approval.
- **Headless Simulation Isolation:** `src/sim/**` must remain pure TypeScript with zero `pixi.js`, `react`, `react-dom`, or DOM imports, driven by a fixed 60 Hz timestep (`src/sim/loop.ts`) and injectable seeded RNG (`src/sim/rng.ts`).
- **Event-Driven Cultivation Boons:** Senior Cultivator blessings, Ancient Spirit Artifacts, and Forbidden Techniques (with drawback hooks) must compose via `src/sim/boons/` lifecycle events and synergy tags rather than hardcoded per-boon conditionals inside combat loops.
- **3-Layer State & Pluggable World Packs:** `RunState`, `WorldState`, and `DaoMetaState` must remain cleanly separated behind versioned `localStorage` persistence (`src/platform/storage.ts`), and worlds under `src/data/worlds/` must swap purely via data packs.
- **One Milestone Per Session:** Implement **one milestone per session**, stopping at each milestone boundary after full verification (`typecheck`, `lint`, `test`, `build`, and runtime verification).

---

## Round 1 — Foundation & Vertical Slice Work Packages

| Priority | ID | Work Package | Findings Covered | Effort | Status | Branch |
| :---: | :---: | :--- | :---: | :---: | :---: | :--- |
| **1** | **BH-01** | **Repo, Toolchain & Headless Core Scaffold** | #1, #2, #3, #4 | S | `COMPLETED` | `chore/BH-01-repo-toolchain-scaffold` |
| **2** | **BH-02** | **Isometric Movement, Combat Loop & Mobile Touch Controls** | #4, #5 | M | `COMPLETED` | `feat/BH-02-isometric-combat-touch` |
| **3** | **BH-03** | **Cultivation Boon Engine (Seniors, Artifacts & Forbidden Techniques)** | — | M | `COMPLETED` | `feat/BH-03-cultivation-boon-engine` |
| **4** | **BH-04** | **Chamber Run Loop, World-Limit Boss & World Ascension** | — | M | `COMPLETED` | `feat/BH-04-world-boss-ascension` |
| **5** | **BH-05** | **Reactive World Narrative & Dialogue Queue** | — | S | `COMPLETED` | `feat/BH-05-reactive-narrative-queue` |
| **6** | **BH-06** | **Mobile Browser Polish, PWA Packaging & Playtest Readiness** | #4 | S | `COMPLETED` | `feat/BH-06-mobile-pwa-polish` |

### BH-01: Repo, Toolchain & Headless Core Scaffold
- [x] Initialize git repository (`git init`) with Node/Vite `.gitignore` and baseline `main` commit
- [x] Scaffold `package.json` (TypeScript, Vite, PixiJS v8, React, Vitest, ESLint) with `dev`, `build`, `typecheck`, `lint`, and `test` scripts
- [x] Configure mobile-locked `index.html` viewport (`touch-action: none`, safe-area CSS vars) and base directory skeleton (`src/sim/`, `src/render/`, `src/ui/`, `src/data/`, `src/platform/`, `tests/`)
- [x] Configure ESLint isolation rule forbidding `pixi.js`, `react`, `react-dom`, and browser globals inside `src/sim/**`
- [x] Implement fixed 60 Hz simulation accumulator (`src/sim/loop.ts`) and injectable seeded RNG (`src/sim/rng.ts`) with Vitest unit tests passing

Verified BH-01 deliverables: `npm run typecheck` (0 errors), `npm run lint` (0 errors, plus negative probe confirming `no-restricted-imports` and `no-restricted-globals` in `src/sim/`), `npm test` (1 file, 8/8 passing in `tests/sim/loop.test.ts`), and `npm run build` (`dist/` bundle built in 422ms).

### BH-02: Isometric Movement, Combat Loop & Mobile Touch Controls
- [x] Implement canonical 2:1 isometric coordinate projection (`src/sim/iso.ts`) and chamber boundary collision
- [x] Implement player movement, melee combo, dash with i-frames, special technique, knockback, and enemy telegraph/hitbox AI in `src/sim/combat.ts`
- [x] Build PixiJS v8 2D isometric chamber renderer (`src/render/stage.ts`) with Y-depth sorting, hit-flash, slash trails, and oriental placeholder visuals
- [x] Build React mobile touch controls (`src/ui/TouchControls.tsx`: floating virtual thumbstick + Attack/Dash/Technique/Artifact buttons) with keyboard/mouse parity (`src/platform/input.ts`)
- [x] Add deterministic combat/dash/i-frame unit tests in `tests/sim/combat.test.ts` and verify 60fps playability in desktop & mobile browser viewport

Verified BH-02 deliverables: `npm run typecheck` (0 errors), `npm run lint` (0 errors, pure TS `src/sim/` verified), `npm test` (2 files, 17/17 passing), `npm run build` (`dist/` bundle built in 2.12s), and headless Chrome CDP verification on `1280x720` desktop and `390x844` mobile touch viewports (0 errors, canvas mounted, touch controls verified, keyboard dash cooldown verified; real hardware 60fps GPU playtest still pending physical device check).

### BH-03: Cultivation Boon Engine (Seniors, Artifacts & Forbidden Techniques)
- [x] Implement event-driven boon & modifier pipeline (`onAttack`, `onDash`, `onHit`, `onKill`, `onCast`, `onTakeDamage`) with stat stacking and synergy tags in `src/sim/boons/`
- [x] Support distinct boon archetypes: Senior Cultivator blessings, Ancient Spirit Artifacts, and Forbidden Techniques with drawback/backlash hooks (e.g., HP drain, qi deviation)
- [x] Author initial starter set of Senior Cultivator, Artifact, and Forbidden Technique definitions plus at least 2 dual-synergy resonances
- [x] Build chamber-clear reward selection and React boon-card overlay (`src/ui/BoonSelectModal.tsx`) showing rarity, tags, and forbidden drawbacks
- [x] Add unit tests in `tests/sim/boons.test.ts` verifying hook ordering, synergy unlocks, and forbidden drawback triggers

Verified BH-03 deliverables: `npm run typecheck` (0 errors), `npm run lint` (0 errors, pure TS `src/sim/` verified), `npm test` (3 files, 25/25 passing including `tests/sim/boons.test.ts` 8/8), `npm run build` (`dist/` bundle built in 1.81s), and headless Chrome CDP verification (`1280x720` desktop & `390x844` mobile) confirming Wave 1 clear -> native `<dialog>` `BoonSelectModal` with 3 archetypes, `Esc` blocked, mobile viewport fit (`docOverflowX: false`), and Wave 2 progression after choice selection with 0 console/page errors.

### BH-04: Chamber Run Loop, World-Limit Boss & World Ascension
- [x] Implement 3-layer state model (`RunState`, `WorldState`, `DaoMetaState`) and versioned `localStorage` persistence adapter (`src/platform/storage.ts`)
- [x] Package first World Pack (`src/data/worlds/mortal-realm/`) with chamber sequence, enemy waves, local reward pool, and multi-phase World-Limit Guardian Boss
- [x] Implement death reset (wipe `RunState`, preserve `DaoMetaState` & world flags) and breakthrough/ascension transition upon defeating the World-Limit Boss
- [x] Add second pluggable World Pack (`src/data/worlds/azure-spirit-realm/`) to prove multi-world travel works purely through data packs without engine rewrites
- [x] Add unit tests in `tests/sim/ascension.test.ts` covering persistence round-trips, death reset invariants, and world-to-world ascension state transitions

Verified BH-04 deliverables: `npm run typecheck` (0 errors), `npm run lint` (0 errors, pure TS `src/sim/` verified), `npm test` (4 files, 30/30 passing including `tests/sim/ascension.test.ts` 5/5), `npm run build` (`dist/` bundle built in 1.30s), and headless Chrome CDP verification (`1280x720` desktop & `390x844` mobile) confirming `localStorage['break-heaven:save']` (`schemaVersion: 1`), Boss HP bar (`noOverlap: true`), native `<dialog>` `BreakthroughModal` (`Esc` blocked), and realm ascension to `Azure Spirit Realm` (`Asc 1`) with `docOverflowX: false` and 0 console/page errors.

### BH-05: Reactive World Narrative & Dialogue Queue
- [x] Implement condition-gated, priority-ordered dialogue selector (`src/sim/narrative/queue.ts`) with `once` flags evaluated against persistent run/world history
- [x] Record narrative trigger facts (last killer, forbidden techniques equipped, boss attempts, realm ascensions) into `DaoMetaState` / `WorldState`
- [x] Author initial reactive dialogue entries for Senior Cultivators, artifact spirits, and pre/post-boss encounters in `mortal-realm`
- [x] Build *Hades*-style React portrait dialogue overlay (`src/ui/DialogueOverlay.tsx`) with tap-to-advance and mobile-readable typography
- [x] Add unit tests in `tests/sim/narrative.test.ts` verifying priority ranking, condition matching, and once-only deduplication

Verified BH-05 deliverables: `npm run typecheck` (0 errors), `npm run lint` (0 errors, pure TS `src/sim/` verified), `npm test` (5 files, 36/36 passing including `tests/sim/narrative.test.ts` 6/6), `npm run build` (`dist/` bundle built in 1.41s), and headless Chrome CDP verification (`1280x720` desktop & `390x844` mobile) confirming `DialogueOverlay` (`<dialog>`, tap-to-advance `1/2 -> 2/2`, `Esc` dismiss, `seenDialogueIds: ["mortal-intro-elder"]`, no replay on reload, `docOverflowX: false`, 0 console/page errors).

### BH-06: Mobile Browser Polish, PWA Packaging & Playtest Readiness
- [x] Implement Web Audio unlock on first tap (`src/platform/audio.ts`) with placeholder combat/dash/breakthrough SFX hooks
- [x] Add touch combat ergonomics: attack/dash input buffering and subtle auto-aim assist toward nearest in-range enemy for glass controls
- [x] Add installable PWA manifest, viewport/safe-area polish, and Vite LAN-host preview script for zero-friction phone playtesting
- [x] Verify end-to-end vertical slice (combat -> boons -> dialogue -> World-Limit Boss -> ascension to World 2) on desktop and mobile browser viewports, and document Capacitor next-step readiness

Verified BH-06 deliverables: `npm run typecheck` (0 errors), `npm run lint` (0 errors, pure TS `src/sim/` verified), `npm test` (6 files, 40/40 passing including `tests/sim/combat.test.ts` 11/11 and `tests/platform/audio.test.ts` 2/2), `npm run build` (`dist/manifest.webmanifest` & `dist/icon.svg` emitted), `npm run preview:lan`, and headless Chrome CDP verification (`1280x720` desktop, `390x844` mobile portrait, `844x390` mobile landscape) confirming `docOverflowX: false`, canvas mounted, valid `/manifest.webmanifest`, `.bh-audio-btn` mute toggle, and full vertical slice ascension to `Azure Spirit Realm` (`Asc 1`) with 0 console/page errors; documented phone LAN checklist and Capacitor readiness in `docs/mobile-playtest-checklist.md`.
