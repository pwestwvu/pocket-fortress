# Pocket Fortress

**A clean-room, touch-first, pixel-art fortress colony simulator built for iPhone (Safari & Add-to-Home-Screen PWA, Capacitor-ready).**

Target GitHub Pages URL (deployed in M0.2): `https://pwestwvu.github.io/pocket-fortress/`

---

## Overview

Pocket Fortress is a deep, bounded fortress-mode colony simulator designed from the ground up for one-handed and two-handed iPhone play across both **portrait (`390×844 pt`)** and **landscape (`844×390 pt`)** orientations. You guide an expedition of **Cragkin** settlers (*Delvers*) as they carve multi-level stone halls (`96×96×40`), establish workshops, farm subterranean and surface crops, trade with seasonal caravans for **Marks (`mk` / `◈`)**, manage needs and moods, and defend against **Ashfang Horde** raids.

### Core Architecture & Technical Highlights
- **Deterministic Simulation Worker (`10 Hz`)**: Pure TypeScript `SimEngine` running in a dedicated ES Web Worker over a `96×96×40` (`368,640`-tile) typed-array `WorldGrid`, using zero-copy **transferable `ArrayBuffer` diffs** (`DirtyChunkDiff` + `EntityDelta`, with **no `SharedArrayBuffer`** so GitHub Pages works cleanly without COOP/COEP headers) within a strict `< 8 ms` tick budget.
- **Single-Context PixiJS v8 WebGL2 Renderer**: Nearest-neighbor `16×16 px` pixel art unified under the **DawnBringer 32 (DB32)** palette (`scaleMode: 'nearest'`, `roundPixels: true`), rendering `3×3` chunks (`32×32` tiles each) for the active Z-level plus a depth-dimmed `Z - 1` layer under open space.
- **Touch-First Ergonomics**: Adaptive portrait/landscape HUD with `>= 44×44 pt` hit targets, `env(safe-area-inset-*)` padding, 7-mode toolbar (`Look · Dig · Build · Zone · Stockpile · Orders · Military`), 1-finger pan, 2-finger pinch zoom, right-edge Z-slider + `▲/▼` + `⌂ Z0`, drag-rectangle marquee + `✓ / ✕` Confirm Bar + optional `96×96 pt` Magnifier Loupe, tap inspect sheet/panel, and `450 ms` long-press context menu.
- **Offline-First iOS Persistence**: IndexedDB autosave + manual slots (`navigator.storage.persist()`) paired with compressed `.pfsave` export/import (bridging Safari and Home Screen PWA storage isolation) and Capacitor-ready adapters (`SaveStorageAdapter`, `HapticsAdapter`).

---

## Documentation & Blueprints

| Document | Purpose |
|---|---|
| [docs/GDD.md](docs/GDD.md) | Complete clean-room v1 Game Design Document (Original Naming Dictionary, core systems, M0–M6 scope, and Deferred Boundary Checklist) — **M0 User Approval Deliverable** |
| [docs/TOUCH_UX.md](docs/TOUCH_UX.md) | Portrait & landscape adaptive HUD specs, unified PointerEvent state machine, safe-area geometry, and all 15 colony screens |
| [docs/wireframes/](docs/wireframes/) | Five DB32 XML SVG wireframes: `portrait-hud.svg`, `landscape-hud.svg`, `confirm-loupe-inspect.svg`, `worldgen-embark.svg`, `colony-modals.svg` |
| [docs/TECH_SPEC.md](docs/TECH_SPEC.md) | Worker transferable `ArrayBuffer` protocol, 7-layer `WorldGrid`, PixiJS v8 chunked rendering, iOS PWA lifecycle, and Capacitor wrap guide |
| [docs/CHANGELOG.md](docs/CHANGELOG.md) | Milestone changelog and release tracker (`M0`–`M6`) |

> **Upcoming M0 Deliverables**:
> - **M0.1b** will populate `assets/`, `public/`, PWA icons, the `16×16` DB32 sprite atlas, iOS-safe `.wav`/`.mp3` audio bundles, and `LICENSES.md` (Sections A/B/C asset provenance ledger).
> - **M0.2** will scaffold `package.json`, `src/`, `tests/`, `.github/workflows/`, and deploy the interactive multi-Z M0 diorama to GitHub Pages.

---

## Milestone Roadmap (M0–M6)

| Milestone | Scope |
|---|---|
| **M0** | Clean-room GDD (`docs/GDD.md`), Touch UX spec & DB32 SVG wireframes, Tech Spec, CC art/audio DB32 pipeline + `LICENSES.md` (M0.1b), and Vite + PixiJS v8 + Worker interactive multi-Z diorama + CI/Pages deploy (M0.2). **User Approval Gate.** |
| **M1** | Full `96×96×40` Worker engine, `32×32` chunked renderer, complete gesture arbitration (`Look`/`Dig` preview/loupe/confirm bar/context menu/Z-slider/portrait+landscape HUD), offline PWA, IndexedDB + `.pfsave` skeleton. |
| **M2** | `33×33` procedural world gen + `14` biomes + static rivers, `4` civilizations (`Craghold`, `Boughkin`, `Sunreach`, `Ashfang`) & `50–100 yr` history, Embark Site Picker, `96×96×40` strata/veins/trees, `7` starting settlers + supplies. |
| **M3** | `13` tile shapes, light permanence & collapse, designations (`Mine/Channel/Ramp/Stair/Chop/Gather/Smooth`), incremental `regionId` + 3D A*, 7-stage job lifecycle, `13`-category stockpiles + containers + links + miasma, Auto-Labor + Settler × Labor Grid. |
| **M4** | `8` core `3×3` workshops + Standing Orders, skill XP & `7`-tier quality (`Plain..Mastercraft` + `Legendary Relic`), furniture & room scoring (`-75%` overlap), 4-season farming (`12` crops), needs, thoughts/stress/breakdowns & Strange Moods. |
| **M5** | Wildlife & crossbow hunting, 8-zone body-part combat + wounds + combat log, Infirmary care, `<=4` military squads + barracks training + Safe Zone recall, *Ashfang* raids/sieges, `5×5` Trade Post + `3` seasonal caravans + migrants. |
| **M6** | Audio SFX/music & iOS `'interrupted'` recovery, onboarding tooltips, iPhone 13 `60 fps` / `< 8 ms` profiling, `.pfsave` polish, Capacitor native adapters, and full E2E verification (Tiers 1–5) for v1 release. |

---

## Local Development & Verification (Available Starting in M0.2)

Once **M0.2** lands `package.json`, `src/`, and `tests/`, the standard workspace commands will be:

```bash
pnpm install        # Install pinned dependencies (including @playwright/test@1.65.2)
pnpm dev            # Start Vite dev server at /pocket-fortress/
pnpm typecheck      # Run TypeScript type verification
pnpm lint           # Run ESLint & formatting checks
pnpm test           # Run Vitest deterministic Node simulation & protocol suites
pnpm test:e2e       # Run Playwright WebKit iPhone 13 (portrait & landscape) + offline SW tests
pnpm build          # Build production bundle into dist/
```

---

## Clean-Room & Licensing Notice

Pocket Fortress is an **independent, strictly clean-room implementation**. Game mechanics are documented from scratch in original prose with original names for every people, faction, creature, plant, mineral, item, workshop, and calendar month. Zero third-party game source code, binaries, raw data files, textures, or audio files are reused. All external CC0/CC-BY pixel art and audio packs, as well as custom/AI-generated fill assets, will be tracked individually with source URLs and attributions in `LICENSES.md` (added in **M0.1b**).

### Explicitly Deferred from v1 (M0–M6)
Caverns, liquid/magma fluid simulation (rivers are static terrain tiles; smithy uses fuel), per-tile temperature simulation, nobles & mandates, and livestock/pets remain excluded from v1 to guarantee focused scope and mobile performance.
