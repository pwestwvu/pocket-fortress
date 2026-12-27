# Pocket Fortress — E2E Test Readiness Report (`TEST_READY.md`)

**Status:** READY (`100%` Opaque-Box E2E Pass — Final Milestone Phase 1 Complete)  
**Date:** 2026-12-27  
**Target Device Matrix:** WebKit (`@playwright/test@1.65.2`) across iPhone 13 Portrait (`390×844`), iPhone 13 Landscape (`844×390`), iPhone 15 Portrait (`393×852`, DPR 3), iPhone 15 Landscape (`852×393`, DPR 3), plus iPhone 15 Pro Max (`430×932` & `932×430`) viewport matrix checks.

---

## 1. Exact Test Runner Commands

```bash
# Typecheck, unit tests, and production build
pnpm typecheck
pnpm test
pnpm build

# Full Playwright WebKit E2E suite (all 4 iPhone 13 & 15+ projects)
pnpm test:e2e

# Or run per project / batch:
pnpm exec playwright test tests/e2e/fortress.spec.ts tests/e2e/suite/tier1-*.spec.ts --project=iphone-13-portrait
pnpm exec playwright test tests/e2e/suite/tier2-*.spec.ts --project=iphone-13-portrait
pnpm exec playwright test tests/e2e/fortress.spec.ts tests/e2e/suite/tier1-*.spec.ts --project=iphone-13-landscape
pnpm exec playwright test tests/e2e/suite/tier2-*.spec.ts --project=iphone-13-landscape
pnpm exec playwright test tests/e2e/fortress.spec.ts tests/e2e/suite/tier1-*.spec.ts --project=iphone-15-portrait
pnpm exec playwright test tests/e2e/suite/tier2-*.spec.ts --project=iphone-15-portrait
pnpm exec playwright test tests/e2e/fortress.spec.ts tests/e2e/suite/tier1-*.spec.ts --project=iphone-15-landscape
pnpm exec playwright test tests/e2e/suite/tier2-*.spec.ts --project=iphone-15-landscape
```

---

## 2. Suite & Tier Counts (`612 / 612` Passed — `100%`)

| Tier / Scope | Tests per Project | Projects (`×4`) | Total Executed | Result |
|---|---:|---:|---:|---|
| **Implementation Smoke** (`fortress.spec.ts`) | 1 | 4 | 4 | `4 / 4` Passed |
| **Tier 1: Feature Coverage** (`tier1-m1` .. `tier1-m6`) | 92 | 4 | 368 | `368 / 368` Passed |
| **Tier 2: Boundary & Corner Cases** (`tier2-m1` .. `tier2-m6`) | 60 | 4 | 240 | `240 / 240` Passed |
| **Total Playwright WebKit E2E** | **153** | **4** | **612** | **`612 / 612` (`100%`)** |
| **Vitest Unit & Sim Suite** (`pnpm test`) | — | Node | 59 (12 files) | **`59 / 59` (`100%`)** |

Zero `console.error` and zero `pageerror` exceptions across all 612 E2E test executions.

---

## 3. Feature Checklist (F06–F31, Home Screen, Guide & iPhone 15+)

- [x] **F06–F10 (M1 Engine, Renderer, Touch Shell, PWA & Saves)**: `tier1-m1-shell.spec.ts`, `tier2-m1-boundaries.spec.ts`
- [x] **F11–F15 (M2 Worldgen, History, Embark Picker, Local Strata, 7 Settlers)**: `tier1-m2-worldgen.spec.ts`, `tier2-m2-boundaries.spec.ts`
- [x] **F16–F21 (M3 Tile Geometry, Designations, 3D A*, Jobs, 13-Cat Stockpiles, Labor Grid)**: `tier1-m3-jobs.spec.ts`, `tier2-m3-boundaries.spec.ts`
- [x] **Home Screen & F22–F26 (M4 Animated Home Screen, 8 Workshops, Rooms/Zones, 12 Crops, Needs/Moods)**: `tier1-m4-homescreen.spec.ts`, `tier1-m4-colony.spec.ts`, `tier2-m4-boundaries.spec.ts`
- [x] **Guide & F27–F30 (M5 How to Play, Wildlife/Hunting, 8-Zone Combat, Military Squads, Trade Post/Caravans)**: `tier1-m5-combat-trade.spec.ts`, `tier2-m5-boundaries.spec.ts`
- [x] **F31 (M6 Polish, iPhone 15+ Compatibility & v1 Release)**: `tier1-m6-polish.spec.ts`, `tier2-m6-iphone15.spec.ts`
  - [x] iPhone 15+ viewports (`393×852`, `430×932`, `852×393`, `932×430`): zero horizontal overflow, `>= 44×44pt` touch targets, `>= 16px` inputs, Dynamic Island / rail clearance, and live rotation.
  - [x] Expanded 7-section Guide (`Ores & Woods`, `Farming & Needs`, `Touch & Survival` added) + non-blocking `tool-hint-pill`.
  - [x] Audio mute/unmute toggle synchronization (`TopBar` ↔ `DocsDrawer`) & non-blocking Web Audio gesture unlock.
  - [x] `.pfsave` timestamped export, round-trip import, and invalid/empty/corrupt payload rejection.
