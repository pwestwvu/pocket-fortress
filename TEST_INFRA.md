# Pocket Fortress — Opaque-Box E2E Test Infrastructure (`TEST_INFRA.md`)

**Status:** Active (Dual Track — M1–M6 Opaque-Box Suite + Final Milestone Phase 1)  
**Target Device Profile:** iPhone 13+ & iPhone 15+ WebKit (`390×844`, `844×390`, `393×852`, `852×393`, `430×932`, `932×430`, `serviceWorkers: 'allow'`)  
**Authoritative Spec Sources:** `ORIGINAL_REQUEST.md`, `PROJECT.md`, `docs/GDD.md`, `docs/TOUCH_UX.md`

---

## 1. Philosophy: Opaque-Box, Requirement-Driven Testing

The Pocket Fortress E2E suite (`tests/e2e/suite/`) is **strictly opaque-box** for Tiers 1–4:
- **Zero Implementation Coupling**: Tests are derived solely from user-visible requirements, touch UX contracts (`docs/TOUCH_UX.md`), game design rules (`docs/GDD.md`), and documented DOM/ARIA/`data-testid` contracts — never from reading internal simulation algorithms or private helper logic.
- **Playwright WebKit iPhone 13 Parity**: All E2E tests execute against the production Vite preview bundle (`pnpm preview --port 4173`) under WebKit (`@playwright/test@1.65.2`) in both `iphone-13-portrait` (`390×844`) and `iphone-13-landscape` (`844×390`).
- **Strict Clean-Room IP**: Test names, assertions, fixtures, and save payloads use **only** original names from `docs/GDD.md` (*Cragkin*, *Craghold League*, *Boughkin Conclave*, *Sunreach Freeholds*, *Ashfang Horde*, *Thawmarch*, *Marks*, etc.). Never reference prohibited third-party product names.
- **Zero Console/Page Errors**: Every E2E test attaches `console` (`error`) and `pageerror` listeners and asserts zero uncaught runtime errors.

---

## 2. Test Design Methodology

1. **Category-Partition**: Partition each feature's input domain into equivalence classes:
   - *Tool Modes*: `look | dig | build | zone | stockpile | orders | military`
   - *Orientations*: `portrait (390×844)` | `landscape (844×390)` | `live rotation (portrait ↔ landscape)`
   - *Pointer Gestures*: `1-finger tap (<250ms, <8px)` | `1-finger pan (>=8px)` | `1-finger long-press (>=450ms, <8px)` | `2-finger pinch+pan` | `pointercancel`
   - *Simulation Speeds*: `0× (Paused) | 1× | 2× | 4×`
   - *PWA Network*: `online` | `offline` (after SW activation)
2. **Boundary Value Analysis (BVA)**:
   - Touch target minimum: `>= 44 × 44 pt` on all interactive buttons, pills, steppers, and Z-rail controls.
   - Input font-size minimum: `>= 16 px` on `<input>` / `<textarea>` to prevent iOS Safari auto-zoom.
   - Tap vs Pan spatial threshold: `< 8 px` vs `>= 8 px`.
   - Tap vs Long-Press temporal threshold: `< 250 ms` vs `>= 450 ms`.
   - Z-level bounds: `displayZ = z - surfaceZ`, clamped at Bedrock (`z = 0`) and Sky (`z = mapDepth - 1`), plus `⌂ Z0` surface snap.
   - Low-stock warning threshold: `foodCount < 10` / `drinkCount < 10` warning state vs `>= 10` normal state.
3. **Pairwise Combinatorial**:
   - Cover combinations of `Orientation × ToolMode × SimSpeed × OverlayPanel` without redundant Cartesian explosion.
4. **Real-World Workload**:
   - Multi-step player sessions: cold boot -> pan/zoom -> Z-step -> tool marquee -> confirm/cancel -> inspect -> save/export -> offline reload.

---

## 3. 5-Tier Suite Architecture

| Tier | Scope | Target Volume | Milestone Gate |
|---|---|---|---|
| **Tier 1: Feature Coverage** | Primary happy-path behavior for every requirement in F06–F31 | `>= 5` tests per feature | Ongoing per Milestone (M1–M6) |
| **Tier 2: Boundary & Corner Cases** | BVA limits, invalid inputs, orientation shifts, `pointercancel`, error recovery | `>= 5` tests per feature | Ongoing per Milestone (M1–M6) |
| **Tier 3: Integration & E2E Workflows** | Cross-feature flows (Worldgen -> Embark -> Dig -> Haul -> Workshop -> Trade -> Save/Load -> Offline) | End-to-end journeys | M2–M6 |
| **Tier 4: Real-World Workload & Perf** | `60 fps` render / `< 8 ms` sim tick budget, multi-season stability, stress inputs | Perf & soak scenarios | M5–M6 (`TEST_READY.md`) |
| **Tier 5: White-Box Adversarial Hardening** | Glass-box edge cases, storage corruption, worker fault injection (runs **after** Tiers 1–4 pass 100%) | Adversarial suite | M6 Phase 2 |

---

## 4. Feature Inventory (F06–F31) & Suite Mapping

Mapped 1:1 from `PROJECT.md § Feature Inventory`:

| ID | Feature | Milestone | Tier 1 & 2 Spec File | Status |
|---|---|---|---|---|
| **F06** | Deterministic Web Worker Sim Loop & Transferable Diffs (`10 Hz`, `0×/1×/2×/4×`, `<8ms`) | M1 | `tier1-m1-shell.spec.ts`, `tier2-m1-boundaries.spec.ts` | Complete (M1) |
| **F07** | PixiJS v8 Single-Context `32×32` Chunked Tilemap Renderer (`z` + `z-1`, 60fps) | M1 | `tier1-m1-shell.spec.ts`, `tier2-m1-boundaries.spec.ts` | Complete (M1) |
| **F08** | Responsive Touch Shell, Gestures, Z-Slider, Confirm Bar & Loupe | M1 | `tier1-m1-shell.spec.ts`, `tier2-m1-boundaries.spec.ts` | Complete (M1) |
| **F09** | PWA Manifest, Offline Service Worker & Safe-Area Engine | M1 | `tier1-m1-shell.spec.ts`, `tier2-m1-boundaries.spec.ts` | Complete (M1) |
| **F10** | IndexedDB Autosave, Manual Slots & `.pfsave` Skeleton | M1 | `tier1-m1-shell.spec.ts`, `tier2-m1-boundaries.spec.ts` | Complete (M1) |
| **F11** | Procedural `33×33` World Grid & Climate Biomes (14 biomes, rivers) | M2 | `tier1-m2-worldgen.spec.ts`, `tier2-m2-boundaries.spec.ts` | Complete (M2) |
| **F12** | Light Civilizations & Historical Figures (`50–100 yr`, 4 factions) | M2 | `tier1-m2-worldgen.spec.ts`, `tier2-m2-boundaries.spec.ts` | Complete (M2) |
| **F13** | Embark Site Picker & Filter Ratings (`2×2`/`3×3`, Ocean/Peak block) | M2 | `tier1-m2-worldgen.spec.ts`, `tier2-m2-boundaries.spec.ts` | Complete (M2) |
| **F14** | `96×96×40` Local Map & Geological Strata Generator | M2 | `tier1-m2-worldgen.spec.ts`, `tier2-m2-boundaries.spec.ts` | Complete (M2) |
| **F15** | Starting 7 Settlers, Point-Buy (`1,500` pt) & Expedition Supply Cart | M2 | `tier1-m2-worldgen.spec.ts`, `tier2-m2-boundaries.spec.ts` | Complete (M2) |
| **F16** | Tile Geometry (13 shapes), `OUTSIDE/LIGHT/REVEALED` & Structural Collapse | M3 | `tier1-m3-jobs.spec.ts`, `tier2-m3-boundaries.spec.ts` | Complete (M3) |
| **F17** | Tile Designations (`Mine`, `Channel`, `Ramp`, `Stair`, `Chop`, `Gather`, `Smooth`) | M3 | `tier1-m3-jobs.spec.ts`, `tier2-m3-boundaries.spec.ts` | Complete (M3) |
| **F18** | Incremental `regionId` Flood Fill & Weighted 3D A* Pathing | M3 | `tier1-m3-jobs.spec.ts`, `tier2-m3-boundaries.spec.ts` | Complete (M3) |
| **F19** | 7-Stage Job Lifecycle, Reservations & Hauling | M3 | `tier1-m3-jobs.spec.ts`, `tier2-m3-boundaries.spec.ts` | Complete (M3) |
| **F20** | Stockpiles (13 Categories), Containers, `Give/Take` Links & Miasma | M3 | `tier1-m3-jobs.spec.ts`, `tier2-m3-boundaries.spec.ts` | Complete (M3) |
| **F21** | Auto-Labor Heuristic + Settler × Labor Override Grid (`• / ✓ / ✕`) | M3 | `tier1-m3-jobs.spec.ts`, `tier2-m3-boundaries.spec.ts` | Complete (M3) |
| **Home** | Catchy Animated Home Screen (`home-art-canvas`, Quick Start / Continue / New / Save / Settings / Docs) | M4 | `tier1-m4-homescreen.spec.ts`, `tier2-m4-boundaries.spec.ts` | Active (M4) |
| **F22** | 8 Core Workshops, Order Queues & Standing Orders | M4 | `tier1-m4-colony.spec.ts`, `tier2-m4-boundaries.spec.ts` | Active (M4) |
| **F23** | Skill Progression (`400+100*L`) & 7-Tier Quality Formula | M4 | `tier1-m4-colony.spec.ts` | Active (M4) |
| **F24** | Furniture Placement, Rooms/Zones & Quality Scoring (`-75%` overlap) | M4 | `tier1-m4-colony.spec.ts`, `tier2-m4-boundaries.spec.ts` | Active (M4) |
| **F25** | 4-Season Farming (`120 ticks/day`) & 12 Crops | M4 | `tier1-m4-colony.spec.ts`, `tier2-m4-boundaries.spec.ts` | Active (M4) |
| **F26** | Settler Needs, Thoughts, Stress, Breakdowns & Strange Moods | M4 | `tier1-m4-colony.spec.ts`, `tier2-m4-boundaries.spec.ts` | Active (M4) |
| **Guide** | Guide / "How to Play" (`home-guide-btn`, `docs-tab-guide`, 4 sections, `☰` menu) | M5 | `tier1-m5-combat-trade.spec.ts`, `tier2-m5-boundaries.spec.ts` | Active (M5) |
| **F27** | Ambient Wildlife & Crossbow Hunting | M5 | `tier1-m5-combat-trade.spec.ts` | Active (M5) |
| **F28** | 8-Zone Body-Part Combat, Wounds, Infirmary & Combat Log | M5 | `tier1-m5-combat-trade.spec.ts`, `tier2-m5-boundaries.spec.ts` | Active (M5) |
| **F29** | Military Squads (`<=4`), Uniforms, Barracks, Traps & *Ashfang* Sieges | M5 | `tier1-m5-combat-trade.spec.ts`, `tier2-m5-boundaries.spec.ts` | Active (M5) |
| **F30** | Trade Post (`5×5`), Seasonal Caravans (*Boughkin/Sunreach/Craghold*) & Migrants | M5 | `tier1-m5-combat-trade.spec.ts`, `tier2-m5-boundaries.spec.ts` | Active (M5) |
| **F31** | Web Audio Polish, Expanded Guide/Tooltips, iPhone 15+ Compatibility, `.pfsave` Polish & Capacitor Readiness | M6 | `tier1-m6-polish.spec.ts`, `tier2-m6-iphone15.spec.ts` | Complete (M6) |

---

## 5. Directory Layout & Running Tests

```text
tests/e2e/
├── fortress.spec.ts                 # M0/M1 implementation smoke test (owned by Impl Track)
└── suite/                           # Opaque-Box E2E Suite (owned by E2E Testing Track)
    ├── helpers.ts                   # Viewport (iPhone 13 & 15+), gesture, safe-area, Home Screen & console/pageerror helpers
    ├── tier1-m1-shell.spec.ts       # Tier 1 Feature Coverage for F06–F10
    ├── tier2-m1-boundaries.spec.ts  # Tier 2 Boundary & Corner Cases for F06–F10
    ├── tier1-m2-worldgen.spec.ts    # Tier 1 Feature Coverage for F11–F15
    ├── tier2-m2-boundaries.spec.ts  # Tier 2 Boundary & Corner Cases for F11–F15
    ├── tier1-m3-jobs.spec.ts        # Tier 1 Feature Coverage for F16–F21
    ├── tier2-m3-boundaries.spec.ts  # Tier 2 Boundary & Corner Cases for F16–F21
    ├── tier1-m4-homescreen.spec.ts  # Tier 1 Feature Coverage for Animated Home Screen & Boot Flows
    ├── tier1-m4-colony.spec.ts      # Tier 1 Feature Coverage for F22–F26 (Workshops, Zones, Farming, Needs)
    ├── tier2-m4-boundaries.spec.ts  # Tier 2 Boundary & Corner Cases for Home Screen & M4 Modals
    ├── tier1-m5-combat-trade.spec.ts # Tier 1 Feature Coverage for Guide / How to Play & F27–F30
    ├── tier2-m5-boundaries.spec.ts  # Tier 2 Boundary & Corner Cases for Guide, Military Cap, Traps & Save/Reload
    ├── tier1-m6-polish.spec.ts      # Tier 1 Feature Coverage for F31 (7-section Guide, tool-hint-pill, Audio mute, .pfsave round-trip)
    └── tier2-m6-iphone15.spec.ts    # Tier 2 Boundary & Corner Cases for iPhone 15+ (393x852, 430x932, 852x393, 932x430) & .pfsave validation
```

### Commands
- Typecheck all TypeScript (including `tests/e2e/suite/`):
  ```bash
  pnpm typecheck
  ```
- Build & run full E2E suite (WebKit iPhone 13 & iPhone 15+ Portrait & Landscape):
  ```bash
  pnpm build && pnpm test:e2e
  ```
- Run only the Opaque-Box E2E Suite:
  ```bash
  pnpm exec playwright test tests/e2e/suite
  ```
- Run specific viewport projects:
  ```bash
  pnpm exec playwright test tests/e2e/suite --project=iphone-13-portrait
  pnpm exec playwright test tests/e2e/suite --project=iphone-13-landscape
  pnpm exec playwright test tests/e2e/suite --project=iphone-15-portrait
  pnpm exec playwright test tests/e2e/suite --project=iphone-15-landscape
  ```
