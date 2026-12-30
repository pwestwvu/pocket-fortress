# Changelog — Pocket Fortress

All notable design, asset, engine, and gameplay updates for **Pocket Fortress** are recorded in this file.  
**Milestone Policy**: Every milestone (**M0** through **M6**) delivers a verified, playable GitHub Pages build accompanied by release notes for user review and approval before advancing.

---

## [2.0.0] — Living Society: Personalities, Visitors, Politics & Justice

### Added
- **Personality Traits, Social Bonds & Restless Shades (`src/sim/society/socialManager.ts`, `src/shared/constants.ts`)**: Gave every settler 3 of `12` personality traits and a temperament, driving affinity-based social bonds (`Acquaintance`, `Friend`, `Close_Friend`, `Rival`, `Spouse`, `Grudge`), shared-zone socializing, death grief cascades, Restless Shades pacified via Tomb burial or `Memorial Slab` engraving, and a Settlement Chronicle.
- **Community Zones, Allied Visitors & Autonomous Residents (`src/sim/society/visitorManager.ts`, `src/sim/rooms/roomManager.ts`)**: Added `Tavern`, `Temple`, and `Guildhall` zones with furniture checklists and `Open to Visitors` toggles; allied faction visitors (Bards, Pilgrims, Scholars, Mercenaries) arrive, socialize, and petition to stay as autonomous residents.
- **Civic Offices, Mayor Elections, Mandates, Petitions & Justice (`src/sim/society/politicsManager.ts`, `src/sim/engine.ts`)**: Implemented `6` civic offices (`Expedition Leader`, `Elected Mayor`, `Trade Broker`, `Bookkeeper`, `Captain of the Guard`, `Noble Envoy`), Mayor election at Pop ≥ 20, noble room demands and production mandates, `Approve`/`Defer`/`Reject` petition adjudication, and player-chosen Justice (`Reprimand`, `Fine`, or `Stockade` in a `Guardroom` with an installed `Stockade Cage`).
- **v2.0 Furniture & Backwards-Compatible Save Persistence (`src/shared/constants.ts`, `src/sim/serialization.ts`)**: Added `Memorial Slab`, `Bookshelf`, `Altar`, and `Stockade Cage` furniture, `Office` and `Guardroom` zones, and backwards-compatible `PFSTATE2` serialization for social, visitor, and politics state.
- **Society UI, Guide & WebKit E2E Verification (`src/ui/SocietyModal.ts`, `src/ui/ZoneModal.ts`, `src/ui/InspectSheet.ts`, `src/ui/DocsDrawer.ts`, `tests/e2e/suite/tier1-v20-society.spec.ts`)**: Added the 3-tab `SocietyModal` (`Orders → Society`), `ZoneModal` v2.0 presets & visitor toggle, `InspectSheet` trait/bond/office/residency details, **Society & Politics** section in `DocsDrawer`, and Playwright WebKit E2E verification across iPhone 13 & 15+ portrait and landscape viewports.

---

## [1.5.0] — Living Depths: 72-Slice World, Caverns & Deep Ecology

### Added
- **72-Slice World Depth & Save Migration (`src/shared/constants.ts`, `src/sim/serialization.ts`)**: Expanded `MAP_DEPTH` from `40` to `72` (`96×96×72`, `z = 0..71`, `surfaceZ ≈ 50..58`) and added automatic `PFSTATE1` → `PFSTATE2` save migration (`z += 32`, preserving all legacy fortresses without retroactive cavern overwrite).
- **Two Subterranean Cavern Biomes (`src/sim/gen/localMapGen.ts`)**: Carved the **Upper Fungal Cavern** (`z = 26..34`) with *Gloom-Moss*, *Lantern-Cap*, *Spore-Stalk* fungi, *Cavern Pools*, and *Glow-Crystal* clusters, and the **Deep Echo Cavern** (`z = 8..16`) with obsidian-flecked vaults, *Starvein Ore* veins, and rare gems.
- **Cavern Breach Auto-Pause & Capped Deep Ecology (`src/sim/engine.ts`, `src/sim/wildlife/wildlifeManager.ts`, `src/shared/constants.ts`)**: Added `CAVERN_BREACHED` alert + auto-pause when digging/channeling opens an unrevealed cavern, plus 5 clean-room cavern species (*Blind Cave-Crawler*, *Spore-Bat*, *Silkmoth*, *Stone-Stalker*, *Deepscale Wyrm*) bounded by `CAVERN_CREATURE_CAP = 18`.
- **Cavern Textures, Ambient Lighting & Spores (`assets/scripts/pack_atlas.py`, `src/render/AtlasLoader.ts`, `src/render/PixiRenderer.ts`, `LICENSES.md`)**: Expanded the DB32 atlas to `194` sprites (*Gloom-Moss*, *Cavern Pool*, *Cavern Stalagmite*, cavern stone floors, *Spore-Stalk*, and `5` cavern creature sprites) and added depth-based ambient lighting cues, floating bioluminescent spores, and cavern pool water shimmer.
- **Z-Slider Bounds, Cavern Guide & E2E Verification (`src/ui/ZSlider.ts`, `src/ui/DocsDrawer.ts`, `tests/e2e/suite/tier1-v15-caverns.spec.ts`)**: Updated `ZSlider` for `0..71` depth navigation with strata/cavern `aria-valuetext` and `data-layer` metadata, added the **Caverns & Deep World** section to **How to Play**, and verified `>= 44×44 pt` touch targets and zero errors across iPhone 13 (`390×844`) and iPhone 15 / 15 Pro Max (`393×852`, `430×932`) portrait & landscape viewports.

---

## [1.0.0] — Milestone M6: Polish, World Richness & v1 Release

### Added
- **Rich DB32 World Textures & Batched Rendering (`assets/scripts/pack_atlas.py`, `src/render/`)**: Expanded the DB32 pixel-art atlas from `128×128` (`59` sprites) to `256×256` (`177` sprites) with deterministic tile variation, 4-bit cardinal wall/floor bevels and cliff drop-off shading, per-material stone/wood tinting, distinct ore/gem/tree/workshop/furniture/trap/crop sprites, and batched `overlayMesh` rendering.
- **Expanded Geological & Botanical Richness (`src/shared/constants.ts`, `src/shared/types.ts`, `src/sim/`)**: Added `MATERIAL_PROPERTIES` and `16` new clean-room materials including *Malachite*, *Redhematite*, *Leadglance*, *Zincspar*, *Nickelspar*, *Starvein Ore*, *Calcite Spar* flux, *Red Sandstone*, *Serpentine Stone*, *Red Granite*, *Pumice Tuff*, and 5 biome trees (*Stoneheart Cedar*, *Bog Willow*, *Ashwood*, *Deep Ironwood*, *Glacier Spruce*).
- **iPhone 15+ Compatibility & Viewport Polish (`index.html`, `src/ui/styles.css`, `src/ui/AppShell.ts`)**: Fixed `.app-shell` standalone height to `var(--app-height, 100dvh)`, added `env(safe-area-inset-*)` padding to `.autopause-modal`, and ensured Dynamic Island / landscape side-rail clearance (`393×852`, `430×932`, `852×393`, `932×430`) with `>= 44×44 pt` touch targets and `>= 16 px` inputs.
- **Audio Polish (`src/audio/AudioManager.ts`, `src/ui/AppShell.ts`)**: Preloaded and wired 5 new iOS-safe 16-bit PCM `.wav` SFX (`build`, `chop`, `combat`, `alert`, `trade`), hardened iOS `'interrupted'` audio context recovery, balanced SFX/ambient gains, and synced mute toggle feedback.
- **Expanded "How to Play" Guide & Tool Hints (`src/ui/DocsDrawer.ts`, `src/ui/BottomToolbar.ts`, `src/ui/AppShell.ts`)**: Added `Ores & Woods`, `Farming & Needs`, and `Touch & Survival` guide sections plus a non-intrusive `tool-hint-pill` on mode and subtool selection.
- **Save & Capacitor Readiness (`src/storage/SaveStore.ts`, `src/ui/SaveModal.ts`, `capacitor.config.ts`, `package.json`)**: Added timestamped `pocket-fortress-<fortress>-YYYYMMDD-HHMM.pfsave` export filenames, import validation feedback, `capacitor.config.ts`, `build:capacitor` (`VITE_BASE_PATH=./ vite build`), and `CapacitorStorageAdapter` / `CapacitorHapticsAdapter` stubs.

---

## [M4] — Workshops, Zones, Farming, Needs, Moods & Animated Home Screen (`F22–F26`) (Complete)

### Added
- **Animated Home Screen & Auto-Pause (`src/ui/HomeScreen.ts`, `src/ui/AutoPauseModal.ts`, `src/ui/AppShell.ts`)**: Added a DB32 animated pixel-art `home-art-canvas` title screen with Quick Start, Continue, New World, Save/Load, Settings, and Docs actions, plus configurable auto-pause triggers.
- **Workshops, Standing Orders, Skills & Quality (`src/sim/workshops/`, `src/ui/WorkshopModal.ts`)**: Implemented all `8` core `3×3` workshops (`Carpentry Bench`, `Stonecutter`, `Kiln`, `Smithy`, `Brewery`, `Kitchen`, `Loom`, `Jeweler`), order queues, Standing Orders, `16`-rank skill progression (`400 + 100 * L`), and `7`-tier quality (`Plain`–`Mastercraft` + `Legendary Relic`).
- **Furniture, Rooms/Zones & 4-Season Farming (`src/sim/rooms/`, `src/sim/farming/`, `src/ui/ZoneModal.ts`)**: Added furniture placement, room/zone designation and quality scoring (`-75%` overlap penalty), and `4`-season soil farming (`120 ticks/day`) across `12` crops with seed lifecycle.
- **Needs, Thoughts, Stress, Breakdowns & Strange Moods (`src/sim/needs/`, `src/ui/InspectSheet.ts`, `src/sim/engine.ts`)**: Implemented Thirst, Hunger, Sleep, and Clothing Wear needs, thought/stress modifiers, breakdowns, and Strange Moods.
- **Unit & E2E Verification (`tests/unit/m4-*.test.ts`, `tests/e2e/suite/tier*-m4-*.spec.ts`)**: Added Vitest unit tests (`m4-workshops-quality`, `m4-rooms-farming`, `m4-needs-moods`) and Playwright WebKit iPhone 13 portrait & landscape E2E tests covering the Animated Home Screen, workshops, zones, farming, needs, and moods.

---

## [M3] — Designations, Pathing, Hauling & Labors (`F16–F21`) (Complete)

### Added
- **Tile Geometry, Light Permanence & Structural Collapse (`src/sim/world/geometry.ts`, `src/sim/engine.ts`)**: Implemented `13` tile shapes, raycast `OUTSIDE` / `LIGHT_ABOVE_GROUND` / `REVEALED` permanence, ramp/stair traversal rules, falling impact (`>= 2 z`), and connectivity-based ceiling/island collapse.
- **Designations & Incremental 3D A* Pathing (`src/sim/path/`, `src/sim/engine.ts`, `src/ui/SubToolFlyout.ts`)**: Added priority `1–7` designations (`Mine`, `Channel`, `Ramp`, `Stair`, `Chop`, `Gather`, `Smooth`, `Engrave`, `Forbid`, `Claim`, `Cancel`) with soil/stone/gem drops, incremental `regionId` connected-component flood fill for `O(1)` unreachable rejection, and traffic-weighted 3D A* pathfinding (`3×3` wagon clearance check).
- **7-Stage Job Lifecycle, Stockpiles & Hauling (`src/sim/jobs/`, `src/sim/items/`, `src/sim/stockpiles/`, `src/ui/StockpileModal.ts`)**: Implemented `Queued -> Reserved -> Fetch -> Work -> Complete/Abort` job execution with atomic input/tile/slot lock release, `13`-category stockpiles with custom category/quality filters, `Cask/Vat/Crate/Sack/Handcart` container consolidation, workshop `Give/Take` links, and indoor refuse miasma.
- **Auto-Labor & Settler × Labor Grid (`src/sim/labors/`, `src/ui/LaborModal.ts`, `src/ui/InspectSheet.ts`)**: Added demand-driven tool-exclusive auto-assignment alongside an interactive touch Settler × Labor matrix (`Auto (•) -> Lock On (✓) -> Lock Off (✕)`) with row presets, accessible from the `Orders` / `InspectSheet` controls.
- **Unit & E2E Verification (`tests/unit/m3-*.test.ts`, `tests/e2e/suite/tier*-m3-*.spec.ts`)**: Added deterministic Vitest unit tests (`38/38` total) and Playwright WebKit iPhone 13 portrait & landscape E2E tests (`236/236` total) covering designations, pathing, stockpiles, hauling, and the Settler × Labor grid.

---

## [M2] — World Generation, Civilizations, Embark Site Picker & Starting Crew (In Progress)

### Added
- **Procedural World & History Generator (`src/sim/gen/`)**: Deterministic `33×33` / `17×17` world grid (`Mulberry32`) with elevation (`0..400`), latitude/altitude temperature, west-to-east rain shadow, drainage, savagery, `14` biomes, static river/brook routing, `4` factions (*Craghold League*, *Boughkin Conclave*, *Sunreach Freeholds*, *Ashfang Horde*), `50–100 yr` history simulation, `10–30` named historical figures, and chronicle events.
- **Local `96×96×40` Map & Crew (`src/sim/gen/`, `src/sim/engine.ts`)**: Geological strata (`0–4 z` soils, sedimentary/igneous extrusive/metamorphic/intrusive stone), meandering ore veins, gem clusters, static river beds (`RIVER_FORD` / `RIVER_DEEP`), biome trees & shrubs, `9×9` Embark Staging Clearing with dismantlable *Expedition Supply Cart*, Quick-Start `7` Cragkin preset, and `1,500`-pt custom crew validator.
- **Touch UI & 2D World Canvas (`src/ui/WorldGenModal.ts`, `DocsDrawer.ts`, `SaveModal.ts`, `AppShell.ts`, `styles.css`)**:
  - Full-screen DB32 `WorldGenModal` (`>= 44×44 pt` targets, `>= 16 px` inputs, portrait & landscape adaptive) launched from `DocsDrawer` (`🌍 New World & Embark`) and `SaveModal`.
  - 2D `<canvas>` (`world-canvas`, single WebGL context preserved) with `Biome / Elevation / Civs / Rivers` overlays, `2×2` / `3×3` cursor toggle, tap/drag selection, Site Finder filter drawer, Ocean/Peak `NO_VALID_LAND` block banner, Quick Embark, and `1,500`-pt Crew Point-Buy subview.
- **E2E Verification (`tests/e2e/m2.spec.ts`)**: Playwright WebKit iPhone 13 portrait & landscape tests covering WorldGenModal open, seed/world generation, Chronicle display, 2D Site Picker overlays/filters, Ocean/Peak rejection, Quick Embark, and Custom 1,500-pt Crew Embark.

---

## [M1] — Engine, Touch Shell, Save System & Offline PWA (Complete)

### Added
- **PixiJS v8 Renderer (`src/render/`)**: Added `ChunkCache.clear()` and `getTile(x, y, z)`, `EntityLayer.clear()`, `PixiRenderer.resetWorld()`, `atlas.baseTexture.source.update()` on `webglcontextrestored`, `TileFlag.REVEALED` & `TileFlag.FORBIDDEN` chunk rendering in `ChunkMeshManager`, and per-tile `#d95763` (`DB32.CORAL_RED`) invalid-tile marquee highlights in `OverlayLayer`.
- **Touch UX, Gestures & Adaptive HUD (`src/render/`, `src/ui/`)**:
  - Added 1-finger pan inertia/deceleration and `150 ms -> 450 ms` long-press radial fill ring in `GestureInput` + `AppShell`.
  - Added `96×96 pt` 2D `<canvas>` `MagnifierLoupe` (`3×` tile zoom, `1 px` `#5fcde4` crosshair, `-72 pt` / `+72 pt` top-edge flip) and toggle in Settings.
  - Added `48 pt` horizontal-scroll `SubToolFlyout` for `Dig`, `Build`, `Zone`, `Stockpile`, `Orders`, and `Military` (toggles on re-tap of active mode).
  - Added live `W × H (N tiles)` marquee pill, `ConfirmBar` resize re-drag flow, `▼ +2` landscape mode rail scroll cue, Alerts bell badge + event log popover, and `Prioritize Job` / `Forbid / Claim` context menu actions.
- **Saves & Offline PWA (`src/ui/SaveModal.ts`, `src/ui/AppShell.ts`)**: Added `SaveModal` (Safari storage-isolation banner, `Autosave` + `3` Manual Slots, `.pfsave` export download & file import), periodic/visibility-hidden autosave, and autosave flush before `updateSW(true)` on Service Worker reload.
- **E2E Verification (`tests/e2e/m1.spec.ts`)**: Added Playwright WebKit iPhone 13 portrait & landscape tests covering Z-slider, `SubToolFlyout`, drag-rect + `MagnifierLoupe` + `ConfirmBar`, long-press `ContextMenu`, `SaveModal` save/load + `.pfsave` export, and offline `context.setOffline(true)` reload.

---

## [M0.2] — Web Worker Multi-Z Diorama, Touch Shell, PWA, CI & GitHub Pages (Complete)

### Added
- **Tooling & PWA Shell**: Configured Vite 6 + TypeScript + PixiJS v8 (`^8.24.0`) + Vitest 3 + Playwright (`1.65.2` WebKit iPhone 13) + `vite-plugin-pwa` (`registerType: 'prompt'`, `/pocket-fortress/` base, `apple-touch-icon-180-v1.png`, `--app-height` standalone cold-start fix, `public/.nojekyll`).
- **Pure-TS Web Worker Simulation (`src/shared/`, `src/sim/`)**: Implemented `WorldGrid` (`96×96×40` typed arrays), `Mulberry32` PRNG, `visualTileCode` packing, `16 B` `EntityDelta`, zero-copy transferable `DirtyChunkDiff` (`FullChunk` / `SparseCells`), and deterministic `10 Hz` `SimEngine` (`z = 0..4` M0 diorama with 7 animated Cragkin settlers, live `Dig` designations, `SET_SPEED`, `SET_VIEW_Z`, `INSPECT_AT`).
- **PixiJS v8 Renderer & Responsive Touch UX (`src/render/`, `src/ui/`)**: Single WebGL2 context (`nearest`, `roundPixels: true`, `#222034`), `9` `32×32` chunk meshes for `activeZ` + depth-dimmed `activeZ - 1`, pooled entity sprites, `GestureInput` (`1`-finger pan, `2`-finger pinch+pan, `<250 ms` tap inspect, `450 ms` long-press context menu, drag-rect + `✓/✕` Confirm Bar), adaptive portrait (`390×844`) & landscape (`844×390`) HUD with `>= 44×44 pt` targets and `env(safe-area-inset-*)`.
- **Audio, Storage & CI**: Added iOS-safe `AudioManager` (`.wav` SFX/ambient + `'interrupted'` recovery + mute toggle), `IndexedDbStorageAdapter` + `.pfsave` (`fflate`) codec, Vitest unit tests, Playwright WebKit iPhone 13 E2E tests, and `.github/workflows/ci.yml` + `deploy-pages.yml`.

---

## [M0.1a] — Clean-Room Design, Touch UX & Technical Blueprint (Complete)

### Added
- **Repository Bootstrap**: Initialized clean-room Git repository (`main` branch), `.gitignore`, and project `README.md`.
- **Clean-Room Game Design Document ([docs/GDD.md](GDD.md))**:
  - Authored complete v1 fortress-mode mechanics specification in original prose with the **Original Naming Dictionary** (*Cragkin* settlers, **Marks (`mk` / `◈`)**, `4` factions: *Craghold League*, *Boughkin Conclave*, *Sunreach Freeholds*, *Ashfang Horde*, `12` original calendar months, `14` biomes, `5` soils, `4` stone layer classes, `5` ores, `6` gems, `6` metals, `12` crops, `9` surface trees, `16` wildlife & raider entries, `8` core `3×3` workshops + `5×5` *Trade Post*, `18` labors, `5` Strange Moods, and `8`-zone body-part combat).
  - Rescaled mobile calendar to `10 Hz` (`120 ticks/day`, `28` days/month, `336` days/year) and aligned all cross-system parameters (`13` tile shapes, `7` tile flags, `8` room quality tiers, obtainable v1 mood materials, zero fluid bleed).
  - Locked explicit **Deferred Boundary Checklist** excluding caverns, fluid physics, temperature simulation, nobles/mandates, and livestock/pets from v1.
- **Touch UX Specification & DB32 SVG Wireframes ([docs/TOUCH_UX.md](TOUCH_UX.md) & [docs/wireframes/](wireframes/))**:
  - Specified responsive portrait (`390×844 pt`) and landscape (`844×390 pt`) layouts with iOS `env(safe-area-inset-*)` insets, `100vh`/`window.innerHeight` standalone cold-start sizing, `>= 44×44 pt` touch targets (`>= 8 pt` gaps), `>= 16 px` input text, unified `PointerEvent` state machine, and all `15` HUD/colony management screens.
  - Created `5` strictly validated XML SVG wireframes using only the 32-color **DawnBringer 32 (DB32)** palette: `portrait-hud.svg`, `landscape-hud.svg`, `confirm-loupe-inspect.svg`, `worldgen-embark.svg`, and `colony-modals.svg`.
- **Technical Architecture Specification ([docs/TECH_SPEC.md](TECH_SPEC.md))**:
  - Defined zero-`SharedArrayBuffer` Web Worker bridge with all `18` `SimCommand` variants, zero-copy transferable `DirtyChunkDiff` (`5,120 B` full / `8 B × N` sparse) and `16 B` `EntityDelta` buffers, `UiSnapshot` throttling (`<= 5 Hz`), `7`-layer `WorldGrid` typed arrays (`368,640` tiles), single-context PixiJS v8 `32×32` chunked rendering, iOS PWA `/pocket-fortress/` + Workbox `registerType: 'prompt'`, `AudioManager` `'interrupted'` recovery & `.wav`/`.mp3`/`.m4a` policy, `.pfsave` portable saves, and Capacitor `base: './'` adapter readiness.

### Next in Milestone M0
- **M0.1b**: Download and verify CC0/CC-BY art and audio packs, build the `16×16 px` DB32 sprite atlas (`atlas.png` / `atlas.json`), generate opaque iOS PWA icons and `.wav`/`.mp3` SFX/ambient assets, and publish `LICENSES.md`.
- **M0.2**: Scaffold Vite 8 + TypeScript + PixiJS v8 + Vitest 5 + Playwright `1.65.2` (WebKit iPhone 13) + GitHub Actions CI & GitHub Pages deployment with a playable multi-Z interactive M0 diorama for user approval.

---

## Planned Milestones Summary (M1–M6)

- **[M1] — Engine, Touch Shell & PWA Foundation**: Full `96×96×40` Worker engine, PixiJS `32×32` chunked tilemap (`activeZ` + dimmed `Z - 1`), full gesture arbitration (`Look` / `Dig` preview / `96×96 pt` loupe / Confirm Bar / `450 ms` context menu / Z-slider / portrait & landscape HUD), offline Service Worker, and IndexedDB + `.pfsave` save/load skeleton.
- **[M2] — World Generation & Embark**: `33×33` procedural world map (`14` biomes, rain shadows, static rivers), `4` civilizations & `50–100 yr` history with `10–30` historical figures, World Canvas Embark Site Picker + filters, `96×96×40` local strata/veins/trees, and `7` starting Cragkin settlers (Quick-Start or `1,500`-pt custom) + Expedition Supply Cart.
- **[M3] — Designations, Pathing, Hauling & Labors**: `13` tile shapes, raycast light permanence, structural collapse, full designation toolset, incremental `regionId` flood fill + traffic-weighted 3D A*, `7`-stage job reservation lifecycle, `13`-category stockpiles + containers + workshop links + indoor miasma, and Auto-Labor allocator + interactive Settler × Labor Override Grid.
- **[M4] — Workshops, Zones, Farming, Needs & Moods**: All `8` core `3×3` workshops + Standing Orders, `16`-rank skill curve & `7`-tier quality (`Plain..Mastercraft` + `Legendary Relic`), furniture placement & room value scoring (`-75%` overlap), `4`-season soil farming (`12` crops + seed lifecycle), Thirst/Hunger/Sleep/Clothing Wear needs, thoughts/stress/breakdowns, and Strange Moods.
- **[M5] — Wildlife, Combat, Military & Trade**: Surface wildlife & crossbow hunting, `8`-zone body-part combat + wounds + combat log, Infirmary triage/suture/splint/bandage, `<= 4` military squads + uniform presets + barracks training + Safe Zone recall, *Ashfang Horde* raids/sieges, and `5×5` Trade Post + `3` seasonal caravans + barter + migrant waves.
- **[M6] — Audio, Polish, E2E Tiers 1–5 & v1 Release**: Full CC SFX/ambient tracks + iOS audio session polish, onboarding tooltips, iPhone 13 `60 fps` / `< 8 ms` optimization & balance pass, `.pfsave` migration polish, Capacitor native wrap readiness, and full Tiers 1–5 E2E verification.
