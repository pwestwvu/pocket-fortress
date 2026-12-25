# Pocket Fortress — Touch UX & Adaptive Interface Specification

**Target Primary Device:** iPhone 13+ (`390 × 844 pt` CSS logical, `1170 × 2532 px` `@3x` physical; adaptive across Dynamic Island iPhones and larger screens)  
**Supported Orientations:** Portrait & Landscape (continuous live adaptation preserving active tool, pending marquee, `activeZ`, and inspected target)  
**Palette Standard:** Strictly **DawnBringer 32 (DB32)** — all 32 verified hex colors below  

---

## 1. Design Principles & Apple HIG Compliance

1. **Touch Target Geometry (`>= 44 × 44 pt`)**: Every interactive button, mode pill, Z-stepper arrow (`▲ / ▼`), slider thumb, matrix cell, modal tab, stepper (`- / +`), and list action row enforces `min-width: 44px; min-height: 44px` in CSS logical points (`pt`), separated by **`>= 8 pt`** spacing between distinct primary actions to prevent mis-taps.
2. **Input Auto-Zoom Prevention (`>= 16 px`)**: Every `<input>` and `<textarea>` (World Name, Seed entry, Custom Settlement Name, Save Slot label, Order threshold) enforces `font-size >= 16px` so iOS Safari never triggers automatic viewport zooming on keyboard focus.
3. **Safe-Area Insets (`env(safe-area-inset-*)`)**:

| Orientation / Device Class | Top Inset | Bottom Inset | Left Inset | Right Inset |
|---|---|---|---|---|
| **iPhone 13 / 14 Portrait (`390 × 844 pt`)** | `47 pt` | `34 pt` (Home Bar) | `0 pt` | `0 pt` |
| **Dynamic Island Portrait (iPhone 14 Pro–16)** | `59 pt` | `34 pt` (Home Bar) | `0 pt` | `0 pt` |
| **iPhone 13 / 14 Landscape (`844 × 390 pt`)** | `0 pt` | `21 pt` (Home Bar) | `47 pt` (Notch side) | `47 pt` |
| **Dynamic Island Landscape** | `0 pt` | `21 pt` (Home Bar) | `59 pt` | `59 pt` |

4. **Standalone Cold-Start Viewport Fix**:
   - Bare `height: 100dvh` fails to initialize reliably on cold start in standalone Home Screen PWAs until device rotation; bare `height: 100%` collapses `viewport-fit=cover` under the status bar.
   - Root shell CSS enforces:
     ```css
     .app-shell {
       position: fixed;
       inset: 0;
       overflow: hidden;
       height: var(--app-height, 100vh);
     }
     @media (display-mode: standalone) {
       .app-shell {
         height: 100vh;
       }
     }
     ```
     paired with JS synchronizing `--app-height: ${window.innerHeight}px` on `resize` and `orientationchange` in Safari browser mode.
5. **CSS Touch & Safari Edge-Swipe Guards**:
   - WebGL `<canvas>`: `touch-action: none; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent;`
   - Scrollable modals & sheets: `touch-action: pan-y; overscroll-behavior: contain;`
   - Buttons & toolbar controls: `touch-action: manipulation;` (eliminates `300 ms` double-tap zoom delay)
   - Edge-swipe back/forward guard: Single-Page App history discipline plus `{ passive: false }` `touchstart` `preventDefault()` within `24 pt` of left/right viewport edges in non-standalone Safari mode, plus `gesturestart` / `gesturechange` `preventDefault()` to suppress DOM-level pinch distortion.

---

## 2. Canonical DB32 Color Token Table

All UI CSS tokens, PixiJS background/overlay colors, and the `5` SVG wireframes in [docs/wireframes/](wireframes/) strictly use **only** the verified 32-color DawnBringer 32 palette:

| Semantic UI / Wireframe Role | DB32 Name | Hex |
|---|---|---|
| Void / Outer Screen Frame / Hard Shadow | Void Black | `#000000` |
| Primary HUD & Artboard Surface | Deep Slate Night | `#222034` |
| Card / Toolbar Container Surface | Charcoal Teal | `#323c39` |
| Elevated Modal / Sheet / Active Tab Surface | Indigo Panel | `#3f3f74` |
| Threat / Hostile / Raiders Card Surface | Dark Plum | `#45283c` |
| Subtle Divider / Track Border | Basalt Grey | `#595652` |
| Stone Wall / Slider Track | Slate Grey | `#696a6a` |
| Stone Floor / Disabled Control | Ash Grey | `#847e87` |
| Crisp Panel Outline / Inactive Icon | Steel Silver | `#9badb7` |
| Primary Text / Icons | Pure White | `#ffffff` |
| Secondary / Muted Label Text | Mist White-Blue | `#cbdbfc` |
| Active Mode Highlight / Valid Designation | Bright Gold | `#fbf236` |
| Secondary Gold / Confirm Border / Amber Accent | Warm Sand | `#d9a066` |
| Warning Badge / Bronze | Amber Orange | `#df7126` |
| `✓ Apply` / Healthy / Locked On `✓` | Emerald Green | `#6abe30` |
| Zone Overlay / Safe Zone / Gather | Teal Moss | `#37946e` |
| Surface Grass / Trees | Forest Green | `#4b692f` |
| Lush Crop / High Stamina | Spring Lime | `#99e550` |
| Selection Marquee Border / Focus Ring | Royal Blue | `#5b6ee1` |
| Z-Slider Thumb / Info Pill / River Ford | Sky Cyan-Blue | `#639bff` |
| Loupe Crosshair / Light / Active Z Badge | Ice Cyan | `#5fcde4` |
| River Deep / Stockpile Accent | Deep Cobalt | `#306082` |
| `✕ Cancel` / Critical Alert / Locked Off `✕` | Crimson Red | `#ac3232` |
| Low Stock Pulse / Invalid Marquee Tile | Coral Red | `#d95763` |
| Strange Mood / Relic Accent | Royal Violet | `#76428a` |
| Workshop Timber / Furniture Accent | Ochre Wood | `#8f563b` |
| Soil / Deep Wood | Dark Bark | `#663931` |
| Olive Terrain / Soil Highlight | Olive Dirt | `#524b24` |
| Ore / Crate Accent | Bronze Olive | `#8a6f30` |
| Shrub / Herb | Moss Olive | `#8f974a` |
| Parchment / Sand | Pale Parchment | `#eec39a` |
| Rare Blossom | Blossom Pink | `#d77bba` |

---

## 3. Adaptive Portrait & Landscape Layouts

Live orientation changes smoothly re-anchor HUD panels without resetting the selected `ToolMode`, unconfirmed drag marquee, `activeZ`, or current inspected target.

### 3.1 Portrait Layout (`390 × 844 pt` Base — Wireframe: `portrait-hud.svg`)
- **Bottom Mode Toolbar Geometry**: `7` modes (`Look · Dig · Build · Zone · Stockpile · Orders · Military`) sit inside a `56 pt` dock as `46 × 44 pt` pills with `8 pt` gaps and `10 pt` side padding (`7 × 46 + 6 × 8 + 20 = 390 pt` exact fit; `overflow-x: auto` safety fallback on narrower viewports).

```text
+------------------------------------------+  y = 0
|        Top Safe Inset (47 pt)            |  [Notch / Status Bar]
+------------------------------------------+  y = 47
| [||] [1x] Yr1 Thaw14 | 7 | F:42 D:38 [2][M][=]| Top Bar (48 pt)
+------------------------------------------+  y = 95
|  [ Toast: Autumn Craghold Caravan Soon ] |  Floating Toast (<= 2, 4s)
|                                          |
|                                     +--+ |
|         PixiJS WebGL2 Canvas        |▲ | |  Z-Rail (52 pt wide,
|       (16x16 DB32 Pixel Art)        |[]| |  right edge, vertically
|     Active Z + Dimmed Z-1 Layer     |Z0| |  centered: ▲ 44x44,
|                                     |▼ | |  140-180pt scrub track,
|                                     |⌂ | |  ▼ 44x44, ⌂ Z0 snap)
|                                     +--+ |
+------------------------------------------+  y = 650 (optional Confirm Bar 52pt)
| [Mine][Chan][Ramp][Stair][Chop]  [› +3]     |  Sub-Tool Flyout (48 pt H-Scroll)
+------------------------------------------+  y = 754
| [Look][Dig*][Build][Zone][Pile][Ord][Mil]|  Bottom Mode Toolbar (56 pt)
+------------------------------------------+  y = 810
|       Bottom Safe Inset (34 pt)          |  [Home Indicator]
+------------------------------------------+  y = 844
```

### 3.2 Landscape Layout (`844 × 390 pt` Base — Wireframe: `landscape-hud.svg`)
- `44 pt` Top Bar spanning `[x = 47..797]` inside left/right safe areas.
- `64 pt` Left Compact Scrollable Mode Rail (`x = 47..111`, `y = 44..369`, `325 pt` tall) displays `5` unclipped `54 × 44 pt` mode pills (`Look`..`Stockpile`) plus an unclipped `44 pt` `▼ +2` scroll indicator / vertical `touch-action: pan-y` scroll (`8 pt` vertical gaps) to reach `Orders` and `Military` without clipping any button mid-pill.
- **`300 pt` Right Inspect Side Panel** (`x = 497..797`) opens docked inside the right safe edge; when open, the `52 pt` Z-Rail smoothly shifts left from `[x = 745..797]` to **`[x = 441..493]`** so controls never overlap.

```text
+----+--------------------------------------------------------------+----+
| S  | [||][2x] Yr1 Thaw14 Spr | Pop:7 | F:42 D:38 | [2] [Mute] [=] | S  | y=0..44
| A  +------+------------------------------------+-------+----------+ A  |
| F  | Look |                                    | [▲]   | INSPECT  | F  |
| E  | Dig* |        PixiJS WebGL2 Canvas        | |Z|   | Bramwell | E  |
|    | Build|     (Z-2 Stone Hall + Z-3 Dim)     | Z-2   | Needs..  |    |
| 47 | Zone |                                    | [▼]   | Wounds.. | 47 | y=44..369
| pt | Pile |      (Z-Rail shifts to x=441..493  | [⌂Z0] | [Follow] | pt |
|    | [▼+2]|       when 300pt panel is open)    |       | [Labors] |    |
|    | (Scr)|                                    |       | [Gear]   |    |
+----+------+------------------------------------+-------+----------+----+
|                  Bottom Safe Inset (21 pt Home Bar)                    | y=369..390
+------------------------------------------------------------------------+
```

### 3.3 Drag-Rectangle, Magnifier Loupe & Confirm Bar (`confirm-loupe-inspect.svg`)
```text
             +------------------+
             |  Magnifier Loupe |   96x96 pt (3x tile zoom + 1px #5fcde4 crosshair)
             |     [ + ]        |   Anchored -72 pt Y above touch (+72 pt if near top safe)
             +------------------+
                      |
      +---------------+---------------+
      |  #5b6ee1 / #fbf236 Marquee    |  Grid-snapped 16x16 tiles, W x H (N tiles)
      |  [#d95763 red tint = invalid] |
      +-------------------------------+
  ============================================  Docked 52 pt Confirm Bar
  [ ✓ Apply (22) ]   [ ✎ Resize ]   [ ✕ Cancel ]   (2-finger pan/zoom stays active!)
```

### 3.4 Portrait Inspect Bottom Sheet (`35%` Peek / `65%` Expanded)
```text
+------------------------------------------+
|             [ ==== ]  (Drag Handle)      |
|  Bramwell Flintbeard · Miner        [✕]  |  44x44 close button
|  Task: Mining Specklegranite (Z-2)       |
|  Thirst ██████░░  Hunger ███████░        |  35% Peek (~295 pt)
|  L.Arm: Cut (Sutured) · Broadaxe (Neat)  |
+ - - - - - - - - - - - - - - - - - - - - -+
|  [Follow]  [Labors]  [Gear]  [Draft]     |  >=44x44 pt action pills
|  Recent Thoughts · Skill Ranks · Bio     |  65% Expanded (~550 pt)
+------------------------------------------+
```

---

## 4. Unified Pointer State Machine (`GestureInput.ts`) & Gesture Matrix

`GestureInput` maintains an authoritative `Map<number, PointerState>` across `pointerdown`, `pointermove`, `pointerup`, and `pointercancel`:

| Active Pointers | Mode | Threshold / Timing | Resulting Action |
|---|---|---|---|
| `1` pointer | `Look` | Movement `< 8 px`, duration `< 250 ms` | **Tap Inspect** at world tile `(tx, ty, activeZ)` (`INSPECT_AT`) |
| `1` pointer | `Look` (or non-drag) | Movement `< 8 px`, hold `>= 450 ms` (`150 ms -> 450 ms` radial fill ring) | **Long-Press Context Menu** (`max 4–5` `44 pt` rows anchored clear of edges) |
| `1` pointer | `Look` | Movement `>= 8 px` | **1-Finger Pan** with gentle deceleration |
| `1` pointer | Tool (`Dig`, `Build`, `Zone`, `Stockpile`) | Movement `>= 8 px` | **Grid-Snapped Drag-Rectangle** (`16×16` tiles) + `W × H (N tiles)` pill + `#d95763` invalid tile tint + `96×96 pt` **Magnifier Loupe** (`3×` zoom, `1 px` crosshair, `-72 pt` Y offset flipping `+72 pt` below when `< 110 pt` from top safe edge). On `pointerup`, locks marquee & opens **Confirm Bar** (`[✓ Apply (N)]`, `[✎ Resize]`, `[✕ Cancel]`). |
| `2` pointers | **Any Mode** (including pending Confirm Bar!) | Second `pointerdown` | **Immediately cancels** any pending `450 ms` long-press timer and any unconfirmed single-finger drag; executes midpoint-anchored **Pinch Zoom** (`0.5× .. 4.0×`, with gentle snap detents near integer `1× / 2× / 3× / 4×` for crisp `@3x` pixels) + **2-Finger Pan**. |
| System interrupt | **Any Mode** | `pointercancel` (Control Center, Notification Center, Home Bar steal) | Atomically clears `Map`, cancels active marquee/loupe/long-press timer with zero stuck states. |

---

## 5. Complete HUD & Colony Management Screens (15 Clean-Room Views)

1. **Persistent Top Bar (`48 pt` Portrait / `44 pt` Landscape)**:
   - Left cluster: Pause/Play `[|| / ▶]` (`44×44`), Speed cycle `[1× | 2× | 4×]` (`44×44`), Date/Season pill (`Yr 1 · Thawmarch 14 · Spr`), Population (`7`).
   - Right cluster: Food (`42`) & Drink (`38`) counters (pulsing Coral Red `#d95763` when `< 10`), Alerts bell badge (`2` -> opens event log), Audio Mute toggle (`44×44`), Menu (`☰` `44×44` -> Saves / Settings / Help / Credits & Licenses).
2. **Right-Edge Z-Slider + `▲ / ▼` + `⌂ Z0`**:
   - `▲` Up 1 Z-level (`44×44`), vertical scrub track (`140–180 pt` portrait / `110–128 pt` landscape, `44 pt` touch width, live `Z 0` / `Z -4` pill), `▼` Down 1 Z-level (`44×44`), and `⌂ Z0` quick surface snap (`44×44` hitbox), all separated by `>= 8 pt` gaps.
   - **Coordinate Display Contract**: Internal `WorldGrid` z-indices run `0..39` (`0 = Bedrock`, `UiSnapshot.surfaceZ` = embark surface, e.g., `24` or M0 diorama `3`). The Z-Rail formats relative depth as **`displayZ = z - surfaceZ`** (`Z 0`, `Z -2`), and tapping **`⌂ Z0`** dispatches `SET_VIEW_Z { z: surfaceZ }` using the raw `WorldGrid` index.
3. **7-Mode Toolbar + Sub-Tool Flyout (`48 pt`)**:
   - Modes: `Look`, `Dig`, `Build`, `Zone`, `Stockpile`, `Orders`, `Military` (`#fbf236` Bright Gold active indicator). In landscape (`325 pt` rail height), the Left Mode Rail scrolls vertically (`5` visible `>= 44 pt` pills + `▼ +2` scroll button for `Orders · Military`).
   - Contextual `48 pt` sub-tool flyout opens above bottom bar (portrait) or beside left rail (landscape) with horizontal `pan-x` scrolling (`>= 8 pt` pill gaps + `› +3` scroll cue in narrow portrait). Example (`Dig`): `Mine`, `Channel`, `Ramp`, `Stairs`, `Chop`, `Gather`, `Smooth`, `Cancel`. Tapping an already active mode toggles the flyout; switching modes discards unconfirmed marquees.
4. **Confirm Bar & `96×96 pt` Magnifier Loupe**:
   - Floating `52 pt` Confirm Bar: `[✓ Apply (N)]` (`>= 110×44 pt`, Emerald `#6abe30`), `[✎ Resize]` (`92×44 pt`, Indigo `#3f3f74`), `[✕ Cancel]` (`44×44 pt`, Crimson `#ac3232`). Keeps 2-finger camera inspection active prior to tapping `✓`.
5. **Tap Inspect Bottom Sheet (Portrait `35%/65%`) & Side Panel (`300 pt` Landscape)**:
   - Displays **Tile** (material, shape, `LIGHT/OUTSIDE` flag, active job `[Cancel]`, ground items), **Cragkin Settler** (role, active task, Thirst/Hunger/Rest/Stress bars, 8-zone wounds, gear, `[Follow] [Labors] [Gear] [Draft]`), **Workshop** (`10`-slot order queue, `[+ Add Recipe]`, `[Pause]`, `[Deconstruct]`), or **Stockpile / Zone** readouts (`[Edit Filters]`, `[Delete Zone]`).
6. **Long-Press Context Menu**:
   - Triggered at `450 ms` hold with `<= 4–5` rows (`44 pt` height each): `Inspect`, `Prioritize Job (1–7)`, `Forbid / Claim Item`, `Cancel Designation`, `Center Here`.
7. **World Gen & Embark Site Picker (`worldgen-embark.svg`)**:
   - *Setup*: World Name & Seed (`>= 16 px` input) + `[Dice]` (`44×44`), Size (`Small 33×33` / `Tiny 17×17`), History (`50 / 100 yrs`), `[Generate World]` (`48 pt`), World Chronicle preview (*Craghold League, Boughkin Conclave, Sunreach Freeholds, Ashfang Horde* + named historical figures).
   - *Embark Site Picker*: 2D Canvas World Map (`Biome / Elevation / Civs / Rivers` `44 pt` chips), `2×2` or `3×3` embark cursor (`96×96×40`), Site Finder filters (`River, Trees, Soil, Shallow/Deep Metals, Flux, Calm/Savage`), Ocean/Peak hard-block guard, and Embark Card with `[Quick Embark (7 Cragkin)]` and `[Customize Crew (1,500 pt)]`.
8. **Settler × Labor Override Matrix (`colony-modals.svg #1`)**:
   - Full-screen modal with `Auto-Assign All` toggle and per-labor active worker count badges.
   - Sticky `130 pt` left settler column (`[Auto]` pill + quick row presets: `Miner`, `Farmer`, `Builder`, `Crafter`, `Soldier/Off`, `All Auto`).
   - Horizontally scrollable `18`-labor columns with `44×44 pt` 3-state cells cycling **`• Auto` -> `✓ Locked On` -> `✕ Locked Off`** showing settler skill rank inside each cell.
9. **Stockpile Filter Modal (`colony-modals.svg #2`)**:
   - `[All]`, `[None]`, and scrollable `[Presets: Food · Wood · Stone · Ore · Goods · Refuse]` (`44 pt` chips); `48 pt` accordion category rows (`✓ / Partial / ✕` across all `13` categories); `44×44 pt` **`Max Casks -/+`** and **`Max Crates -/+`** steppers; Workshop `Give / Take` link selectors.
10. **Workshops & Standing Orders Screen (`colony-modals.svg #3`)**:
    - Two `44 pt` tabs: **Workshops** (manage the `8` core workshops: *Woodwright's Bench, Stonecutter's Yard, Artisan's Bench, Brewery Vat, Hearth Kitchen, Butcher's Block, Currier's Tannery, Bloomery Smithy*; `44 pt` recipe rows showing available materials, `[Repeat ∞]`, `[↑/↓/✕]`) and **Standing Orders** (conditional automation rules such as `"Brew Drink when < 30"` with `-/+` target & threshold steppers).
11. **Military Squads Screen (`colony-modals.svg #4`)**:
    - Max `4` squads (`+ New Squad`), `44 pt` settler roster rows with combat skill & morale badges, Uniform presets (**`Light Skirmisher`**, **`Heavy Infantry`**, **`Marksman`**, **`Custom`**), Schedule (`Train / Station / Off Duty`), `[Issue Order on Map]` (tap-to-target `Station` / `Attack`), and `[Alert: Retreat to Safe Zone]` civilian shelter toggle.
12. **Trade Post Barter Screen (`colony-modals.svg #5`)**:
    - Segmented `[Caravan Goods (N)]` / `[Fortress Offer (N)]` in portrait (side-by-side in landscape), Appraisal values in **Marks (`mk` / `◈`)**, Merchant Mood & Patience meter, Profit Margin readout, `[Propose Trade]`, `[Give Gift]`, `[Cancel]`, overflow `[Seize Goods]` (guarded by confirm modal), and inline *Boughkin Conclave* timber/wood/charcoal/bone/leather taboo warning.
13. **Save Slots & `.pfsave` Export/Import Screen (`colony-modals.svg #6`)**:
    - Unobtrusive Safari storage-isolation banner (`"Add to Home Screen to protect saves"`), `Autosave` + `3 Manual Slots` (`Save / Load / Delete` confirm), `[Export .pfsave]` and `[Import .pfsave]` (`>= 44 pt` buttons validating schema & CRC before committing).
14. **Notifications & Auto-Pause Modal**:
    - Max `2` floating toasts below top bar (`4 s` auto-dismiss, tap to center camera).
    - Critical Auto-Pause modal (`Strange Mood`, `Ashfang Siege/Raid`, `Settler Death`, `Caravan Arrived`, `Structural Collapse`, `Starvation Critical`) offering `[Jump to Location]`, `[Keep Paused]`, and `[Resume 1×]`.
15. **Settings, Onboarding Tooltips & Credits/Licenses Drawer**:
    - `44 pt` Master / SFX / Music sliders, Mute toggle, Play-Through-Silent-Switch (`navigator.audioSession` on iOS 16.4+) + Ring/Silent note, Magnifier Loupe toggle, Auto-Pause hook checkboxes, `How to Install on iPhone` card, and `Credits & Licenses` viewer (sourced from `LICENSES.md`, populated in **M0.1b**).

---

## 6. Wireframe Index (`docs/wireframes/`)

| Wireframe | ViewBox | Coverage |
|---|---|---|
| [portrait-hud.svg](wireframes/portrait-hud.svg) | `0 0 390 844` | Portrait HUD, safe insets, Top Bar, Toast, `16×16` Diorama, Z-Rail, `Dig` Flyout, `7`-Mode Toolbar, dimension callouts |
| [landscape-hud.svg](wireframes/landscape-hud.svg) | `0 0 844 390` | Landscape HUD, L/R/Bottom safe insets, Top Bar, `64 pt` Left Mode Rail, shifted `52 pt` Z-Rail, `300 pt` Right Inspect Side Panel |
| [confirm-loupe-inspect.svg](wireframes/confirm-loupe-inspect.svg) | `0 0 840 860` | Drag-Rect Marquee (`#fbf236` + `#d95763`), `96×96 pt` Magnifier Loupe (`3×`), `52 pt` Confirm Bar, `450 ms` Long-Press Radial Menu, Portrait `35%/65%` Inspect Bottom Sheet |
| [worldgen-embark.svg](wireframes/worldgen-embark.svg) | `0 0 840 860` | World Setup (`>= 16 px` input, `33×33` / `17×17`, `50/100 yr`, World Chronicle) & Embark Site Picker (`Biome/Elevation/Civs/Rivers` overlays, filters, Ocean/Peak guard, Quick/Custom embark) |
| [colony-modals.svg](wireframes/colony-modals.svg) | `0 0 860 1140` | All `6` colony management screens: Settler × Labor Grid, Stockpile Filters, Workshops & Standing Orders, Military Squads, Trade Post Barter, and Saves & Settings |
