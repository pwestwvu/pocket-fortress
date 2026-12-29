# Pocket Fortress — v1.5 & v2.0 Design: Deeper World & Living Society

**Date:** 2026-12-27 (Updated 2026-12-29)  
**Status:** Ready for User Approval  
**Repo:** `/home/antigravity/pocket-fortress` (`v1.0.0` baseline @ `d88454d`)

---

## 1. Intent & Why

Pocket Fortress `v1.0.0` delivers a clean, playable core fortress loop (`96 × 96 × 40` map, digging, stockpiles, labors, 8 workshops, 4-season farming, needs/moods, 8-zone combat, squads, and seasonal trade). However, the world feels bounded (40 z-levels with no caverns) and settlers behave mostly as skilled workers rather than members of a living society.

The goal of this expansion is **cascading, ripple-effect management on iPhone**: small player decisions—breaching a deep cavern, opening a tavern, leaving a fallen settler unburied, or ignoring a noble's mandate—create chain reactions across morale, economy, politics, and defense.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Deeper, richer world (`v1.5`):** Expand underground depth (`MAP_DEPTH = 72`), introduce two distinct underground cavern layers with original ecology and deep resources, and upgrade visual texture/atmosphere across surface and underground layers.
- **Living society & politics (`v2.0`):** Add personalities, social relationships, memorials/ghosts, community zones (`Tavern`, `Temple`, `Guildhall`), visiting travelers, and leadership/politics (`Mayor`, `Nobles`, `Mandates`, `Petitions`, `Justice`).
- **Touch-first clarity:** Surface every new system through existing mobile-friendly patterns (bottom/side sheet, `ZoneModal`, `InspectSheet`, `TopBar` alerts, and `≥ 44 × 44 pt` hit targets) in both portrait and landscape on iPhone 13 through iPhone 15+.
- **Save continuity:** Migrate existing `v1.0.0` (`PFSTATE1`) saves cleanly into the new format without data loss.

### Non-Goals
- Still **Fortress Mode only** (no Adventure Mode or full Legends browser).
- Still **no full fluid simulation or thermodynamics** (no dynamic water flooding or magma physics in `v1.5`–`v2.0`; static cavern pools/glowing fissures remain terrain features).
- **No DF IP:** Zero Dwarf Fortress names, code, raws, art, or verbatim text. All creatures, plants, fungi, titles, and events use original clean-room names.

### Anti-Goals
- **Unreadable mobile menus:** Never bury core political or social actions in nested desktop-style submenus or sub-`44 pt` tables.
- **Simulation lag:** Never break the `< 8 ms` Web Worker tick budget or `60 fps` PixiJS render target on iPhone 13+.
- **Noise without consequence:** Every new social or cavern mechanic must visibly feed back into fortress survival, morale, wealth, or threats.

---

## 3. Constraints

- **Clean-room IP & `LICENSES.md`:** All new sprites, audio, and names must be original or CC-licensed and logged in `LICENSES.md`.
- **Architecture:** TypeScript + PixiJS v8 (single WebGL2 context) + Web Worker simulation (zero `SharedArrayBuffer`, transferable `DirtyChunkDiff` / `EntityDelta` buffers).
- **Mobile budget:** `96 × 96 × 72` (`663,552` tiles) must keep Web Worker tick `< 8 ms` and initial local map gen `< 2.5 s` on iPhone 13+.
- **Offline PWA & Capacitor-ready:** No external runtime network dependencies; IndexedDB + `.pfsave` export/import must remain self-contained.

---

## 4. Approaches Considered

| Approach | Summary | Trade-off |
|---|---|---|
| **1. Two-Phase Rollout: v1.5 Deeper World & Textures → v2.0 Living Society** *(Picked)* | Ship `72` z-levels, 2 cavern layers, richer textures, and `PFSTATE2` migration first (`v1.5`), then layer personalities, community spaces, and politics/justice on top (`v2.0`). | Gives a playable build halfway through, isolates `72`-z-level memory/perf tuning before adding social AI, and bounds each release's UI scope. |
| **2. Society First (`v1.5`) → Deeper World (`v2.0`)** | Build social/political systems on the existing `40` z-level map first, deferring caverns and textures. | Faster political drama, but leaves the world shallow and visually flatter for longer. |
| **3. Single Big-Bang `v2.0`** | Combine `72` z-levels, caverns, textures, and full society simulation into one release. | Delays the next playable build and concentrates too much UI, sim, and perf risk in one step. |

**Decision:** **Option 1 (Two-Phase Rollout: `v1.5` → `v2.0`)**, chosen by the user.

---

## 5. Phase A Design: v1.5 — Deeper World & Textures

### 5.1 Expanded Z-Depth (`96 × 96 × 72`, `z = 0..71`)
- Increase `MAP_DEPTH` from `40` to `72` (surface elevation `surfaceZ` shifted to `~50–58`, leaving `~14` sky/peak z-levels above and `~50` underground z-levels below `z = 0` Bedrock).
- **Lazy chunk meshing:** Renderer continues to mesh only `activeZ` and `activeZ - 1` (`9` chunks of `32 × 32`), so GPU memory stays flat regardless of `MAP_DEPTH`.
- **Save migration (`PFSTATE2`):** On loading a `PFSTATE1` (`40`-z) save, shift all existing `z` coordinates up by `+32` (remapping tile indices, entities, jobs, zones, workshops, `miasma`, and `prioritizedTiles`) and pad the new `32` bottom layers with **solid stone and `z = 0` Bedrock only** (no caverns are generated retroactively in old `v1.0.0` saves; new worlds get caverns).

### 5.2 Two Underground Cavern Layers (Clean-Room Ecology)
Generated during `localMapGen.ts` as open vaulted chambers with natural stone pillars, uneven floors, and static glowing pools/mossy banks:
1. **Upper Fungal Cavern (`z ≈ 26..34`):**
   - Open vaults carpeted in *Gloom-Moss*, giant *Lantern-Caps* & *Spore-Stalks* (harvestable for cavern wood/fibers), and *Glow-Crystal* clusters.
   - Ambient cavern life: *Blind Cave-Crawlers*, *Spore-Bats*, and *Silkmoths* (source of cavern silk/webs).
2. **Deep Echo Cavern (`z ≈ 8..16`):**
   - Darker, craggier vaults with *Obsidian-Glass* outcrops, *Starvein* / deep-metal rich veins, and dangerous cavern predators (*Stone-Stalkers*, *Deepscale Wyrms*).
- **Cavern Population Cap & Deep Respawns:**
  - Cavern wildlife and predators spawn up to a **fixed cavern monster population limit**. When creatures are slain, replacements **periodically respawn near the bottom cavern edge/floor anchors** up to that cap, keeping gating and defense meaningful without unbounded spawns.
- **Cavern Breach Ripple Effect:**
  - Caverns remain `HIDDEN` (unrevealed) until a miner breaks into a cavern tile.
  - Breaching triggers an **Auto-Pause alert ("Cavern Breached!")**, opens a new `regionId` pathing graph connecting the fortress to cavern wildlife/raiders, and unlocks cavern timber/silk/ores—forcing the player to decide whether to wall/gate the breach or harvest it.

### 5.3 Richer World Textures & Atmosphere
- **Expanded DB32 Atlas (`256×256` → `384×384` or `512×512`):** Add multi-variant surface grass/soil/cliff tiles, cavern moss/fungal caps/stalagmites, carved/engraved stone reliefs, and distinct workshop/furniture details.
- **Visual Depth & Lighting Cues:**
  - Subtle **torch/brazier & bioluminescent fungus warm/cool tinting** on nearby revealed underground tiles (renderer-only visual pass, zero thermodynamics sim).
  - **Animated ambient details:** drifting cavern spores, flickering workshop hearths/braziers, and subtle water-edge shimmer on static `RIVER_FORD` / cavern pool tiles.

---

## 6. Phase B Design: v2.0 — Living Society & Politics

### 6.1 Personalities, Relationships & Ghosts
- **Personality Traits (layered with `Temperament` — *builder call*):** Keep existing `Temperament` (`resilient | balanced | volatile`) as the base stress-resistance scalar (no breaking migration), and layer `3` deterministic personality traits (e.g., *Stoic*, *Gregarious*, *Hot-Tempered*, *Pious*, *Ambitious*, *Artistic*) on top to shape thought weights, social affinity, and breakdown style.
- **Social Graph:** Settlers build **Friendships**, **Rivalries/Grudges**, and **Marriages** while working or socializing in community spaces.
  - *Ripple effect:* Losing a spouse or close friend causes severe grief thoughts; rival settlers near each other risk tavern brawls.
- **Memorials & Ghosts (*builder call on Shade behavior*):**
  - If a deceased settler's remains are not interred in a **Tomb** (or commemorated with a **Memorial Slab** crafted at the *Stonecutter's Yard*) within `3` days, their **Restless Shade** spawns as a **non-combat morale/disruption hazard** (immune to weapons; frightens settlers, interrupts sleep/work, and drives stress up until laid to rest by burial or a Memorial Slab).

### 6.2 Community Spaces & Visitors (`ZoneModal` Additions)
Three new community room/zone types (*builder call on overlaps*):
1. **Tavern / Alehouse (`tavern`):** Coexists with `meeting_hall`; settlers prioritize `tavern` for drinking and socializing. Requires tables, chairs, and an assigned *Tavernkeeper* (or auto-labor). Settlers recover social/stress needs—**or** start brawls if stressed.
2. **Temple / Shrine (`temple`):** Requires an *Altar/Pedestal* (crafted at Stonecutter/Artisan). Settlers visit to pray, gaining *Peaceful* thoughts; neglecting a temple lowers morale for *Pious* settlers.
3. **Guildhall / Study (`guildhall`):** Assigned to a craft or general scholarship; settlers share skill XP (`+15%` nearby skill gain) and draft *Chronicle Scrolls*.
- **Visitors (Autonomous + Assignable):**
  - Peaceful travelers, bards, and mercenaries from allied factions (*Craghold*, *Boughkin*, *Sunreach*) visit open **Taverns** or **Temples** (with an *"Open to Visitors"* toggle in `ZoneModal`), bringing faction news, extra Marks, or **Petitions** to stay.
  - Approved visitors act as **autonomous residents by default** (performing, studying, socializing, or helping defend), **and can also be assigned** labors, admin roles, or government offices by the player in the labor/society screens if desired.

### 6.3 Leadership, Nobles, Mandates & Justice
- **Fortress Offices (Unlocked as Population & Wealth Grow):**
  - **Expedition Leader** (from start) → **Elected Mayor** (`Pop >= 20`, chosen by settler popularity/social ties).
  - **Broker** (improves trade appraisal accuracy) & **Bookkeeper** (sharpens stockpile counts).
  - **Captain of the Guard** (leads justice enforcement).
  - **Noble Envoy / Baron** (arrives or is elevated at high fortress wealth + population).
- **Noble Room Demands & Mandates (*builder call on rooms*):**
  - Nobles/Mayor expect private rooms: **`Office`** (new `ZoneKind`, requires chair + table), **`Bedroom`** (existing `bedroom` with `ownerUnitId`), and **`Dining Room`** (reuses `dining_hall` with `ownerUnitId`) meeting a minimum Room Quality tier. Unmet room demands generate steady negative thoughts.
  - Periodic **Mandates** (e.g., *"Craft 2 Iron Shields"* or *"Ban export of Gems for 1 season"*).
    - **Fulfilled:** Positive morale boost and **mild** external faction favor.
    - **Ignored / Broken:** Triggers an **internal Justice / Unrest** penalty.
- **Diplomacy Balance:** Mandates, visitor petitions, and noble interactions are **mostly internal** (driving fortress morale, unrest, and politics), with a **mild, non-dominant influence** on external `WorldCiv` relations (small nudges to trade pricing, caravan frequency, and raid pressure).
- **Petitions & Player-Chosen Justice:**
  - Settlers and guilds submit **Petitions** (build a temple, raise a guildhall, allow a visitor to stay) via a compact notification card (`Approve` / `Defer` / `Reject`).
  - **Justice Loop:** When a crime occurs (tavern brawl, tantrum vandalism, broken mandate), **the player picks the sentence** (*Reprimand*, *Fine*, or *Stockade* in a **`Guardroom`** `ZoneKind` with a cage/cell) via the Society/Justice prompt, and the **Captain of the Guard** carries out the arrest/enforcement. Unpunished crimes upset law-abiding settlers; overly harsh sentences anger friends of the accused.

### 6.4 Touch UI Surface (Mobile-First)
- **Society / Nobles Modal** (accessible from `Orders` / `TopBar` badge):
  - 3 clean tabs: **Offices & Mandates** (active leaders, room demand status bars, mandate countdowns), **Petitions & Justice** (one-tap Approve/Reject cards + sentence picker), and **Chronicle & Relationships** (notable bonds, memorials needed, active visitors).
- **`InspectSheet`:** Shows settler's `3` personality traits, top `2` relationships, and current office/residency status.
- **`ZoneModal`:** Adds `Tavern`, `Temple`, `Guildhall`, `Office`, and `Guardroom` zone presets with clear missing-furniture checklists and visitor toggles.

---

## 7. Left to the Builder

- Exact DB32 sprite coordinates, atlas packing dimensions (`384×384` vs `512×512`), and shader/tint math for torch & fungus glow.
- Exact tuning constants for cavern vault noise thresholds, creature spawn caps, mandate timers, election intervals, and stress/thought deltas.
- Milestone breakdown (`v1.5` M7–M8 and `v2.0` M9–M11, or similar) and Vitest / Playwright WebKit iPhone 13 & 15+ test suites.
