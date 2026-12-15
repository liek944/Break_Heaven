# Break Heaven — Mobile Playtest & Capacitor Readiness Checklist

## 1. Local Network (LAN) Phone Playtest

1. **Development server (live reload over LAN):**
   ```bash
   npm run dev:lan
   ```
   Open the printed `http://<LAN-IP>:5173` URL on iOS Safari or Android Chrome on the same Wi-Fi network.

2. **Production PWA preview over LAN:**
   ```bash
   npm run build
   npm run preview:lan
   ```
   Open `http://<LAN-IP>:4173` to verify the production Vite bundle, `/manifest.webmanifest`, and `/icon.svg`.

3. **Home-screen installation check:**
   - **Android Chrome:** Menu -> *Install app* / *Add to Home screen*; verify `display: standalone`, `#0d0c12` splash/theme color, and vector icon.
   - **iOS Safari:** Share -> *Add to Home Screen* (note: Web App Manifest `standalone` requires Safari 16.4+ / iOS home-screen meta tags already in `index.html`).

---

## 2. Vertical Slice & Mobile Ergonomics Checklist

- [ ] **Viewport & Safe Areas:** No pull-to-refresh, pinch-zoom, double-tap zoom, or horizontal overflow in portrait (`390x844`) or landscape (`844x390`); HUD & touch controls stay clear of notches/home indicator.
- [ ] **Web Audio First-Tap Unlock:** First tap on canvas, virtual stick, or dialogue unlocks Web Audio (`src/platform/audio.ts`); `SFX` / `Muted` HUD button toggles mute cleanly.
- [ ] **Touch Combat Feel:** Floating left-side thumbstick moves smoothly; rapid taps on `Strike` and `Dash` buffer cleanly across late cooldowns (`140 ms` window), and `Strike` gently snaps toward the nearest in-range foe without pulling backward when retreating.
- [ ] **Boons & Reactive Dialogue:** Chamber 1 clear opens `BoonSelectModal` (Senior, Artifact, Forbidden cards readable & scrollable on mobile); `DialogueOverlay` portrait card advances on tap and does not replay after reload.
- [ ] **World-Limit Boss & Ascension:** Defeating `Stone Gate Sovereign` opens `BreakthroughModal`; ascending transitions into `Azure Spirit Realm` (`Asc 1`) with `localStorage['break-heaven:save']` persisted across reload.

### Pending Hardware-Only Checks (Cannot Be Automated in Headless Chrome)
- Physical iOS silent/ring switch behavior and Web Audio interruption/resume after locking screen or switching apps.
- Sustained 60 fps WebGL performance and touch-latency feel on low-end mobile GPUs.

---

## 3. Capacitor Next-Step Readiness (Round 2)

The Round 1 codebase is already structured for zero-rewrite Capacitor wrapping (`@capacitor/core`, `@capacitor/ios`, `@capacitor/android`):

- **Static Build Output (`dist/`):** `vite build` produces self-contained assets under `dist/`, matching Capacitor's `webDir: "dist"` configuration.
- **Headless Simulation Isolation (`src/sim/`):** ESLint enforces zero DOM, React, or PixiJS imports in `src/sim/**`, so native wrappers never require simulation changes.
- **Platform Adapter Boundary (`src/platform/`):**
  - `src/platform/storage.ts`: Swap or mirror `localStorage` with `@capacitor/preferences` behind `StorageLike` without touching `src/sim/world/run.ts`.
  - `src/platform/audio.ts`: Can delegate or complement Web Audio with native audio/haptics (`@capacitor/haptics` on hit, dash, and breakthrough) without changing `src/ui/App.tsx` game logic.
  - `src/platform/input.ts`: Ready for gamepad or native controller bridge extensions alongside touch & keyboard/mouse.
- **Mobile Shell (`index.html` & `src/index.css`):** `viewport-fit=cover` and `env(safe-area-inset-*)` variables are already wired for notched iOS/Android WebViews.
