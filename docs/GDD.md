# Pocket Fortress — Game Design Document (v1)

**Status:** M0 Design Deliverable (Pending User Approval)  
**Product Title:** Pocket Fortress  
**Genre:** Clean-Room, Touch-First, Pixel-Art Fortress Colony Simulator (Fortress Mode)  
**Target Platform:** iPhone 13+ (iOS Safari & Add-to-Home-Screen PWA, portrait & landscape; Capacitor-ready)  

---

## 1. Core Vision & Scope

**Pocket Fortress** is an original, clean-room, deep yet bounded **fortress-mode colony simulator** engineered natively for touchscreens. Players guide an expedition of **Cragkin** settlers (*Delvers*) establishing a self-sustaining mountain or hillside stronghold across a `96 × 96 × 40` multi-elevation voxel slice of a procedurally generated world.

### Design Pillars
1. **Touch-Native Depth Without Keyboard Friction**: A 7-mode bottom/side toolbar (`Look · Dig · Build · Zone · Stockpile · Orders · Military`), world-locked drag-rectangle selection with a non-destructive `✓ / ✕` Confirm Bar, an optional `96 × 96 pt` Magnifier Loupe, tap inspection, long-press context menus, adaptive portrait/landscape layouts, and `>= 44 × 44 pt` hit targets make complex colony management effortless on a phone screen.
2. **Cohesive Core Survival Loop**: Carve earth and stone strata, stockpile and consolidate goods, automate or override settler labors, operate `8` core workshops, farm `12` seasonal crops across subterranean dark soil and sunlit ground, fulfill settler needs and mood demands to forge `Legendary Relics`, defend against wildlife and **Ashfang Horde** sieges, and barter with seasonal caravans using **Marks (`mk` / `◈`)**.
3. **Bounded v1 Discipline**: Deep systems that require excessive mobile clutter or incompatible simulation models—specifically **Caverns, Fluids, Temperature, Nobles & Mandates, and Livestock & Pets**—are cleanly excluded from v1 (`M0–M6`) so every active mechanic stays tight, legible, and performant (`60 fps` render / `< 8 ms` simulation tick).

---

## 2. World, Factions & Material Dictionary

Every people, faction, creature, plant, mineral, item, workshop, mood, and calendar unit in Pocket Fortress uses an original clean-room identity.

### 2.1 Peoples, Factions & Currency
| Category | Name | Role & Behavior |
|---|---|---|
| **Playable People** | **Cragkin** (UI: *Settler* / *Delver*) | Hardy subterranean/highland colony builders and artisans |
| **Currency & Value** | **Marks (`mk` / `◈`)** | Standard appraisal, trade barter, and created-wealth unit |
| **Homeland Faction** | **Craghold League** | Allied mountain/hill guilds (`1` capital + `2` outposts); sends Autumn wagon caravans and wealth-driven migrant waves |
| **Woodland Faction** | **Boughkin Conclave** | Forest-dwelling traders (`1` woodland grove); dispatches Spring pack-beast caravans; strictly refuses timber logs, felled-wood goods, charcoal, bone, and leather offers |
| **Valley Faction** | **Sunreach Freeholds** | River-valley folk (`1` grassland/river town); dispatches Summer wagon caravans carrying leather, cloth, ores, tools, and provisions |
| **Hostile Faction** | **Ashfang Horde** | Raider warbands (`1` badlands/mountain stronghold); dispatches *Gnarlkin Scouts*, *Gnarlkin Marauders*, *Gnarlkin Bolters*, and *Brute Hulkers* |

### 2.2 Simulation Clock & Clean-Room Calendar
Pocket Fortress runs a deterministic **`10 Hz`** simulation loop (`100 ms/tick` base rate, strict **`< 8 ms`** tick execution budget). Player speed controls support **`Pause (0×)`**, **`1×`**, **`2×`**, and **`4×`**.

To fit mobile play sessions while keeping relative hunger, thirst, sleep, and harvest ratios faithful:
- **`120 ticks` = `1 Day`** (`12 s` real-time at `1×`; `3 s` at `4×`)
- **`28 Days` = `1 Month`** (`3,360 ticks`; `5.6 min` at `1×`; `1.4 min` at `4×`)
- **`3 Months` = `1 Season`** (`84 Days`, `10,080 ticks`; `4.2 min` at `4×`)
- **`12 Months` = `4 Seasons` = `1 Year`** (`336 Days`, `40,320 ticks`)

| Season | Month 1 | Month 2 | Month 3 |
|---|---|---|---|
| **Spring** | **Thawmarch** | **Sproutrise** | **Verdantide** |
| **Summer** | **Suncrest** | **Highblaze** | **Amberwane** |
| **Autumn** | **Reapfall** | **Rustleaf** | **Frostveil** |
| **Winter** | **Deepchill** | **Hearthhold** | **Rimegate** |

---

## 3. World Generation & Embark (`33×33` World -> `96×96×40` Local)

### 3.1 Procedural World Map (`33×33` Region Grid)
Each regional tile `(wx, wy)` stores deterministic fields generated from a user-selected or random world seed:
- `elevation` (`0..400`, with Ocean `< 100` and Mountain Peaks `>= 300`)
- `temperature` (`-20..100`, derived from latitude curve minus `0.15` per elevation unit above sea level `100`, moderated by dense forest cover)
- `rainfall` (`0..100`, modified by prevailing west-to-east winds: boosting windward slopes near `elevation >= 260` and casting leeward rain shadows)
- `drainage` (`0..100`, governing wetland formation, soil depth, and hilly relief)
- `savagery` (`0..100`, scaling wildlife hostility and predator frequency)
- `biomeId` (`1..14`)
- `riverFlow` (`0 = none`, `1 = brook/ford`, `2 = major river`) + `riverOutDir`
- `strataProfileId` (soil depth + upper/mid/deep rock classes + mineral/flux flags)
- `ownerFactionId` (`-1 = wilderness`)

**World Generation Pipeline** (`< 2 s` mobile ceiling):
1. Generate multi-octave fractal elevation, rainfall, drainage, temperature, and savagery fields, followed by orographic rain shadows and cliff smoothing.
2. Trace steepest-descent **static river channels** from highland rainfall peaks (`elevation >= 140`) down to Ocean tiles (`elevation < 100`) or basin lakes, accumulating flow into brooks and rivers.
3. Classify every world cell into the **14 canonical biomes**. Reject and deterministically re-seed degenerate worlds lacking embarkable valleys.

### 3.2 The 14 Canonical Biomes
| # | Biome | Classification Rule & Sub-Variants | Embarkable? |
|---|---|---|---|
| 1 | **Ocean** | `elevation < 100` (*Arctic*, *Temperate*, *Tropical* climate variants) | No |
| 2 | **Mountain Peak** | `elevation >= 300` | No |
| 3 | **Glacier** | `100..299`, `temp <= -5`, `drainage >= 75` | Yes |
| 4 | **Tundra** | `100..299`, `temp <= -5`, `drainage < 75` | Yes |
| 5 | **Badlands** | `100..299`, `rain < 10`, `drainage < 33` | Yes |
| 6 | **Rocky Wasteland** | `100..299`, `rain < 10`, `33 <= drainage < 66` | Yes |
| 7 | **Sand Desert** | `100..299`, `rain < 10`, `drainage >= 66` | Yes |
| 8 | **Highland Hills** | `100..299`, `10 <= rain <= 32`, `drainage >= 50` | Yes |
| 9 | **Grassland** | `100..299`, `10 <= rain <= 32`, `drainage < 50`, `temp < 65` | Yes |
| 10 | **Savanna** | `100..299`, `10 <= rain <= 32`, `drainage < 50`, `temp >= 65` | Yes |
| 11 | **Freshwater Marsh** | `100..299`, `33 <= rain <= 65`, `drainage < 50` | Yes |
| 12 | **Shrubland** | `100..299`, `33 <= rain <= 65`, `drainage >= 50` | Yes |
| 13 | **Swamp** | `100..299`, `rain >= 66`, `drainage < 50` (`temp >= 65`: warm *Tide Swamp* variant) | Yes |
| 14 | **Forest** | `100..299`, `rain >= 66`, `drainage >= 50` (`<= 9`: *Boreal Taiga*, `10..64`: *Temperate Broadleaf/Conifer*, `>= 65`: *Tropical Forest*) | Yes |

### 3.3 Light Civilizations & World Chronicle (`50–100 Years`)
World creation seeds `4` factions in biome-appropriate sites:
- **Craghold League**: `1` mountain capital + `2` highland outposts
- **Boughkin Conclave**: `1` deep forest grove
- **Sunreach Freeholds**: `1` lowland river town
- **Ashfang Horde**: `1` badlands/mountain stronghold

An annual history simulator runs for **`50` or `100` years**, growing site populations, establishing trade pacts or border skirmishes, and generating **`10–30` named Historical Figures** (guild masters, expedition champions, smith-lords, war-chiefs) alongside **`3–8` named historical battles or legendary works** viewable inside the **World Chronicle** card before embark.

### 3.4 Embark Site Picker & Local Map (`96×96×40`, `z = 0..39`)
- **Site Picker**: Players position a `2×2` or `3×3` embark cursor on the interactive 2D World Canvas (toggling `Biome`, `Elevation`, `Civs`, and `Rivers` layers) or run **Site Finder** filters (`River`, `Trees`, `Soil`, `Shallow Metals`, `Deep Metals`, `Flux Stone`, `Calm / Savage`).
- **Ratings & Hard Block**: Inspects biome overlap, elevation relief, tree cover (*None / Sparse / Dense*), soil depth (*None / Shallow / Deep*), metal/flux outlook, and land reachability to each of the `4` civilizations. Sites composed 100% of Ocean, Lake, or Mountain Peak tiles are blocked with `"No valid valley or flat land for camp"`.
- **Local Map Strata & Features (`96×96×40`)**:
  - Smooth interpolated `surfaceZ[x,y]` in `22..32`, with automatic natural surface **`RAMP`** tiles carved along `1-z` elevation steps.
  - Static `1–2 z` depressed river channels (`RIVER_FORD` shallow crossings and `RIVER_DEEP` impassable terrain) flanked by `River Silt` or `Dune Sand` banks.
  - Indestructible `Bedrock` sealing `z = 0`.
  - Soil depth `clamp(round((100 - drainage) / 25), 0, 4)` layers (`0` on Mountain Peaks/Rocky Wasteland), layered over Upper (`80%` Sedimentary, `20%` Igneous Extrusive near volcanic uplands), Mid (Metamorphic), and Deep (Igneous Intrusive) rock strata.
  - `12–28`-tile meandering **`1–2`-tile-wide Ore Veins**, `3–7`-tile circular **Gem Clusters**, biome **Wild Shrub** patches (`8–15` shrubs), non-overlapping **Trees**, and a flat `9×9` **Embark Staging Clearing** holding the dismantlable **Expedition Supply Cart** (disassembles into `3 Timber Logs`).

### 3.5 Starting Expedition Crew & Supplies
- **Quick-Start ("Embark Now") — 7 Cragkin Settlers**:
  1. *Proficient Miner (5)*, *Novice Appraiser (1)*
  2. *Proficient Miner (5)*, *Novice Stonecutter (1)*
  3. *Proficient Woodwright (5)*, *Competent Logger / Woodcutting (3)*
  4. *Proficient Stonecutter (5)*, *Novice Artisan (1)*
  5. *Proficient Grower / Farming (5)*, *Adequate Brewer (2)*, *Novice Cook (1)*
  6. *Competent Butcher (3)*, *Competent Tanner (3)*, *Competent Herbalist (3)*
  7. *Competent Smith (3)*, *Adequate Axeguard (2)*, *Novice Medic (1)*
- **Custom Point-Buy**: **`1,500` Embark Points**, max **`10`** skill picks per settler, starting skill rank capped at **`5`**, custom fortress and clan name. Warns if embarking with `0` mining picks or `0` brewed drinks; blocks `0` settlers.
- **Starting Supplies**:
  - Tools & Gear: `2` Red Copper Mining Picks, `2` Red Copper Broadaxes, `1` Forged Iron Smith's Anvil, `1` Handcart, `1` Step-Ladder
  - Sustenance & Farming: `60` units Brewed Drink (`12` Storage Casks), `30` units Provisions (dried meat + raw Glowcaps), `6` Seed Sacks (`5` seeds/spores each of the `6` subterranean crops)
  - Textiles, Hunting & Medical: `5` Woven Cloth, `5` Spools of Thread, `5` Woven Sacks, `3` Leather Quivers, `1` Wooden Crossbow + `30` Wooden Bolts, `3` Splints, `3` Crutches

---

## 4. Geology, Flora & Fauna Dictionaries

### 4.1 Soils, Stone Strata, Fuels, Ores, Gems & Metals
- **5 Soils** (`0–4 z`, `12 ticks` base mining time, `0%` boulder drop, immediately farmable without fluid irrigation):
  - `Topsoil Loam`, `River Silt`, `Peat`, `Potter's Clay`, `Dune Sand`
- **4 Stone Layer Classes** (`40 ticks` base mining time divided by `(1 + 0.1 * skill) * pickTierFactor`; `25%` boulder drop rate; base value `1 mk`, Flux stones `2 mk`, Darkglass `3 mk`):
  1. **Sedimentary** (`80%` upper stratum): `Dunesand Rock`, `Siltshale`, `Mudshale`, `Chalkstone` *(Flux)*, `Whitestone` *(Flux)*, `Dolostone` *(Flux)*, `Flintrock`
  2. **Igneous Extrusive** (`20%` upper stratum near volcanic highlands): `Ashbasalt`, `Felsite Rock`, `Darkglass` *(3 mk; crafts keen stone blades)*
  3. **Metamorphic** (Mid stratum): `Quarry Slate`, `Banded Gneiss`, `Veined Marble` *(Flux)*, `Mica Schist`, `Starquartz`
  4. **Igneous Intrusive** (Deep stratum): `Specklegranite`, `Dark Gabbro`, `Gray Diorite`
  - *(Plus `z = 0` indestructible **`Bedrock`**.)*
- **2 Fuel Veins** (Sedimentary layers): `Blackseam Coal`, `Brown Lignite` (`Refine Coke` yields `3` Fuel from `1` Coal/Lignite + `1` Fuel; `Burn Charcoal` yields `2` Fuel from `1` Timber Log with `0` input fuel).
- **5 Metal Ores** (`12–28`-tile veins; `25%` ore drop rate; `1 Ore + 1 Fuel -> 4 Ingots`):
  - `Verdigris Vein` / `Greenmalachite` -> **Red Copper**
  - `Tinstone` -> **Tin** (smelted directly with Red Copper into **Cast Bronze**)
  - `Rustspire Ore` / `Lodestone` -> **Forged Iron**
  - `Glimmervein` -> **Bright Silver**
  - `Sunflake Vein` -> **Pure Gold**
- **6 Precious Gems** (`3–7`-tile clusters; `100%` rough gem drop rate; `5–60 mk` cut value):
  - `Skygem`, `Bloodruby`, `Forestemerald`, `Sunamber`, `Nightonyx`, `Starlight Diamond` *(found in Dark Gabbro clusters)*
- **6 Metals & Alloys** (Combat tier: *Red Copper < Cast Bronze <= Forged Iron < Hardened Steel*; *Bright Silver* excels for heavy crushing weapons; *Pure Gold* serves luxury crafts & trade):
  - **Red Copper** (`2 mk`, Pick factor `1.0`)
  - **Cast Bronze** (`5 mk`, Pick factor `1.25`): `1` Red Copper Ore + `1` Tinstone Ore + `1` Fuel -> `8` Cast Bronze Ingots (or `1` Copper Ingot + `1` Tin Ingot + `1` Fuel -> `2` Cast Bronze Ingots)
  - **Forged Iron** (`10 mk`, Pick factor `1.4`)
  - **Bright Silver** (`10 mk`)
  - **Hardened Steel** (`30 mk`, Pick factor `1.7`): `1` Forged Iron Ingot + `1` Flux Stone (`Chalkstone`, `Whitestone`, `Dolostone`, or `Veined Marble`) + `2` Fuel -> `2` Hardened Steel Ingots
  - **Pure Gold** (`30 mk`)

### 4.2 Flora: 12 Crops & 9 Surface Trees
> **Note on `Cavern Rye`:** *Cavern Rye* is purely a traditional dark-soil subterranean grain crop planted in player-carved underground soil plots; it is unrelated to deep cavern ecosystems, which remain excluded from v1.

| # | Crop | Soil Light | Active Seasons | Grow Time | Products & Seed Recovery |
|---|---|---|---|---|---|
| 1 | **Glowcap** | Subterranean | All 4 | `25 d` | Eat raw, Cook, Brew (*Glowcap Ale*); recovers *Glowcap Spores* |
| 2 | **Spindlewort** | Subterranean | Sum, Aut | `25 d` | Brew (*Spindle Draught*), Process (*Spindle Fiber -> Thread -> Woven Cloth*); recovers *Spindle Seeds* |
| 3 | **Cavern Rye** | Subterranean | Sum, Aut | `42 d` | Mill (*Cavern Flour*), Brew (*Deepmalt Beer*); recovers *Rye Seeds* |
| 4 | **Honeybulb** | Subterranean | Spr, Sum | `42 d` | Brew (*Amber Rum*), Extract (*Sweet Syrup*), Mill (*Crystal Sugar*); recovers *Honeybulb Seeds* |
| 5 | **Stonefern** | Subterranean | All 4 | `42 d` | Prepare (*Stonefern Greens*, cookable); recovers *Stonefern Seeds* |
| 6 | **Indigocap** | Subterranean | All 4 | `42 d` | Mill (*Azure Dye* for cloth dyeing); recovers *Indigocap Spores* |
| 7 | **Crimsonberry** | Surface / Shrub | All 4 | `25 d` | Eat raw, Cook, Brew (*Crimson Wine*); recovers *Crimsonberry Seeds* |
| 8 | **Goldstalk** | Surface / Shrub | All 4 | `25 d` | Mill (*Goldstalk Flour*), Brew (*Meadow Beer*); recovers *Goldstalk Seeds* |
| 9 | **Flaxreed** | Surface / Shrub | Spr, Sum | `25 d` | Process (*Flax Fiber -> Thread -> Woven Cloth*); recovers *Flaxreed Seeds* |
| 10 | **Bitterroot** | Surface / Shrub | Spr, Aut | `25 d` | Eat raw, Cook, Brew (*Rootshine*); recovers *Bitterroot Seeds* |
| 11 | **Sunplum** | Surface / Shrub | Sum, Aut | `25 d` | Eat raw, Cook, Brew (*Sunplum Cider*); recovers *Sunplum Seeds* |
| 12 | **Saffronpetal** | Surface / Shrub | Spr, Sum | `25 d` | Mill (*Golden Dye* for cloth dyeing); recovers *Saffron Seeds* |

**9 Surface Tree Species** (`100 d` cycle, `2–3 z` trunks + `3×3` leafy canopy except `Dune Palm`, yielding `3–8` Timber Logs):
1. **Ironbark Oak** (broadleaf timber + gatherable acorns)
2. **Silver Birch** (pale hardwood; golden autumn foliage)
3. **Weeping Alder** (wetland & riverbank timber)
4. **Highland Pine** (evergreen resinous timber)
5. **Frost Larch** (boreal deciduous conifer)
6. **Sunapple Tree** (spring blossoms, autumn orchard fruit harvested via `Step-Ladder`)
7. **Ember Maple** (crimson autumn foliage)
8. **Dune Palm** (straight trunk with no wide canopy; yields edible *Palm Dates*)
9. **Tide Mangrove** (coastal/warm swamp timber)

### 4.3 Wildlife & Hostile Raiders (`16` Entries, Cap `12–20` Wild Entities)
- **Grazers & Prey (7)**:
  - **Mossback Elk** (Temperate Forest/Grassland — large meat, hide, bones, skull)
  - **Horned Craggoat** (Highland Hills/Shrubland — medium meat, hide, bones)
  - **Brambleboar** (Forest/Shrubland — medium omnivore; gores if cornered)
  - **Dune Antelope** (Savanna/Badlands — fast runner testing hunter *Stalker* skill)
  - **Tundra Caribou** (Taiga/Tundra — cold herd grazer)
  - **Marsh Tapir** (Freshwater Marsh/Swamp — wetland herbivore)
  - **Bristlehare** (Grassland/Shrubland/Hills — small swift prey)
- **Pilferers (2)**:
  - **Gale Magpie** (Forest/Hills/Grassland — flying scavenger snatching exposed surface goods)
  - **Briar Macaque** (Warm Forest/Shrubland — troop pilferer stealing unattended items)
- **Predators (3)**:
  - **Cinderwolf** (Taiga/Forest/Hills — pack hunter stalking isolated outdoor workers)
  - **Thornbear** (Forest/Hills — solitary heavy bruiser causing severe bleeds/bruises)
  - **Mirelurker** (Swamp/Riverbank — ambush reptile inflicting high bite/fracture trauma)
- **Ashfang Horde Raiders (4)**:
  - **Gnarlkin Scout** (stealth infiltrator creeping toward outer items or isolated settlers)
  - **Gnarlkin Marauder** (armored melee trooper with axe, sword, mace, or spear)
  - **Gnarlkin Bolter** (ranged skirmisher equipped with crossbow, bolts, and quiver)
  - **Brute Hulker** (towering late-siege shock fighter capable of smashing unlocked wooden doorways)

---

## 5. Terrain, Z-Levels, Collapse, Pathing & Jobs

### 5.1 Tile Shapes (`13`) & Flags (`7`)
Every coordinate `(x, y, z)` in the `96 × 96 × 40` grid stores:
- **`shape` (`0..12`)**: `0: OPEN_SPACE`, `1: FLOOR`, `2: WALL`, `3: RAMP`, `4: STAIR_UP`, `5: STAIR_DOWN`, `6: STAIR_UP_DOWN`, `7: FORTIFICATION`, `8: TREE_TRUNK`, `9: TREE_CANOPY`, `10: RIVER_FORD`, `11: RIVER_DEEP`, `12: CONSTRUCTED_FLOOR`.
- **`flags` (`7` bits `0..6`)**:
  - `OUTSIDE` (`1<<0`): Unobstructed sky column directly above `(x, y, z)`.
  - `LIGHT_ABOVE_GROUND` (`1<<1`): Permanently lit once struck by sky raycast (never reverts to dark even if roofed later).
  - `REVEALED` (`1<<2`): Visible to player (unopened interior rock remains hidden until adjacent wall is breached).
  - `SMOOTHED` (`1<<3`): Natural rock smoothed for value & engraving.
  - `ENGRAVED` (`1<<4`): Smoothed rock engraved with quality artwork.
  - `CONSTRUCTED` (`1<<5`): Player-built wall/floor/ramp/stair (removed via *Remove Construction*, not *Mine*).
  - `FORBIDDEN` (`1<<6`): Tile/items locked out of automatic hauling/job pickup.

### 5.2 Vertical Traversal, Falling & Structural Collapse
- **Ramp Traversal**: Stepping between `(x, y, z)` (`RAMP`) and `(nx, ny, z+1)` succeeds if and only if `(x, y, z+1)` is `OPEN_SPACE`, `(nx, ny, z)` is solid `WALL` or `TREE_TRUNK`, and `(nx, ny, z+1)` is walkable (`FLOOR`, `CONSTRUCTED_FLOOR`, `RAMP`, `STAIR_*`, `RIVER_FORD`).
- **Stair Traversal**: Vertical transit `(x, y, z) <-> (x, y, z+1)` succeeds iff `(x, y, z)` is `STAIR_UP` or `STAIR_UP_DOWN` AND `(x, y, z+1)` is `STAIR_DOWN` or `STAIR_UP_DOWN`.
- **Falling**: Unsupported entities/items over `OPEN_SPACE` drop down until reaching a solid walkable tile (including `TREE_CANOPY`). A `1-z` drop causes zero injury; `>= 2 z` inflicts blunt trauma (`Stun` + `Bruise`/`Fracture`) scaling with `(dropZ - 1)`.
- **Connectivity-Based Collapse**: Whenever support (`WALL`, `FLOOR`, or construction) is removed, a bounded flood fill verifies connectivity to the **Map Ground Anchor** (`z = 0` bedrock or map-edge natural rock). Any disconnected floating island detaches and plunges downward, crushing entities beneath, applying a `30-tick` dust stun to units standing atop it, and destroying buildings/fragile items while preserving boulders, rough gems, `Legendary Relics`, and corpses.

### 5.3 Designations, Pathing (`regionId` + 3D A*) & 7-Stage Job Lifecycle
- **Designations (`Priority 1–7`, default `4`, LIFO / nearest tie-break + optional Blueprint Marker Mode)**:
  - `Mine`, `Channel` (turns `(x, y, z)` into `OPEN_SPACE` and carves a `RAMP` into `(x, y, z-1)` if natural `WALL`), `Ramp`, `Stair_Up`, `Stair_Down`, `Stair_Up_Down`, `Remove Stair/Ramp`, `Chop Tree` (drops `3–8` Timber Logs away from logger), `Gather Shrub/Fruit`, `Smooth`, `Engrave`, `Carve Slit` (`FORTIFICATION`), `Cancel / Remove Construction`, `Forbid / Dump / Melt`.
- **Incremental `regionId` & Weighted 3D A***:
  - Contiguous 8-way horizontal + ramp/stair walkable tiles share an incrementally maintained `regionId` (`< 0.5 ms` amortized update via union/relabel on open and local `3×3×3` BFS `<= 64` steps on close), guaranteeing **O(1) unreachable rejection** before running A*.
  - 3D A* uses an admissible Chebyshev **distance estimate** (`minStepCost * max(|dx|, |dy|, |dz|)`), combining tile Traffic costs (`High = 1`, `Normal = 2`, `Low = 5`, `Restricted = 25`), `+3` for unit-occupied tiles, and `+4` for `RIVER_FORD`.
  - **Wagon Clearance**: `Trade Post` checks a dedicated `3×3` footprint path of purely horizontal `FLOOR`/`CONSTRUCTED_FLOOR`/`RIVER_FORD` tiles (no stairs, walls, or tree trunks).
- **7-Stage Job Lifecycle**:
  1. `QUEUED` (skipped while `simTick < retryAfterTick`)
  2. `REACHABILITY_PREFILTER` (`worker.regionId === job.accessRegionId` in O(1))
  3. `RESERVED / ASSIGNED` (acquire missing tool; atomically lock exact input items and target slot)
  4. `FETCHING` (3D A* haul of inputs to site)
  5. `WORKING` (`progress += workRate(skill, tool, soberPenalty, injuryPenalty)`)
  6. `COMPLETED` (consume inputs, spawn quality-rolled output, award XP, clear designation, refresh `regionId`)
  7. `ABORTED` (atomic release of ALL item, tile, and slot locks; safely drop carried inputs at feet; return job to `QUEUED` with `retryAfterTick = now + 30`)

---

## 6. Stockpiles, Containers, Miasma & Labors

### 6.1 Stockpiles (`13` Categories), Containers (`5`) & Links
- **13 Categories**: `Food`, `Wood`, `Stone`, `Bars & Blocks`, `Gems`, `Finished Goods`, `Furniture`, `Weapons`, `Armor`, `Ammo`, `Leather`, `Cloth & Thread`, `Refuse & Corpses`.
- **5 Consolidation Containers & Hauling Gear**:
  1. **Storage Cask** (wood): Holds up to `60` meal units, `1` brewed drink stack (`5–25` drinks), or raw crops/seed sacks.
  2. **Stone Vat** (stone): Sealed stone vessel equivalent to `Storage Cask`.
  3. **Goods Crate**: Consolidates `10–30` non-bulky items on `1` stockpile tile.
  4. **Woven Sack**: Holds seeds, flour, crystal sugar, and plant dyes.
  5. **Handcart**: Assigned to *Stone* and *Wood* stockpiles; haulers push `1–3` heavy boulders/logs at normal walk speed instead of `35%` encumbered speed.
- **Links & Filters**: Custom category/quality filters, `maxContainers` cap (preventing Food stockpiles from hoarding empty casks needed by `Brewery Vat`), `allowAnywhere`, `giveToWorkshopIds[]`, and `takeFromIds[]`.
- **Refuse & Miasma**: Spoiling meat/corpses/scraps inside indoor (`OUTSIDE == 0`) tiles emit `Miasma` (`120 tick` lifetime, `3`-tile spread, blocked by closed `Doorway`), generating negative stress thoughts.

### 6.2 18 Labors, Auto-Labor Scheduler & Settler × Labor Grid
| Group | Labors |
|---|---|
| **Extraction (4)** | `Mining` *(Pick)*, `Woodcutting` *(Broadaxe)*, `Hunting` *(Crossbow + Quiver + Bolts)*, `Herbalism` |
| **Logistics (3)** | `Hauling (Heavy/Stone/Wood)`, `Hauling (Food/Goods)`, `Burial & Refuse` |
| **Crafts & Build (5)** | `Construction`, `Carpentry`, `Masonry`, `Crafting & Tailoring`, `Smithing & Smelting` |
| **Sustenance (4)** | `Farming`, `Brewing`, `Cooking`, `Butchering & Tanning` |
| **Support (2)** | `Medical Care & Rescue`, `Stone Detailing` |

- **Auto-Labor Scheduler** (runs every `50 ticks` or on new job/arrival for `AUTO` cells):
  1. Computes per-labor **Demand Score** (`queuedJobs + pendingWorkshopOrders`).
  2. Enforces **Tool Exclusivity**: A civilian settler can actively equip only ONE of `{Mining, Woodcutting, Hunting}` at a time unless explicitly overridden, and civilian labors never override a soldier's squad weapon.
  3. Ranks eligible settlers by `(skillLevel * 3 + attrBonus - assignedLaborCount * 1.5)`, protecting high-skill specialists (`skill >= 4`) from routine hauling unless critical food/corpse hauling backlog exceeds `25` items.
- **Settler × Labor Grid**: Touch matrix where tapping any cell cycles `AUTO (•)` -> `LOCKED ON (✓)` -> `LOCKED OFF (✕)`, paired with quick row presets (`Miner`, `Farmer`, `Builder`, `Crafter`, `Soldier/Off-Work`, `All Auto`).

---

## 7. Workshops, Skills, Furniture, Rooms & Farming

### 7.1 The 8 Core `3×3` Workshops (+ `5×5` Trade Post)
Every `3×3` workshop defines a fixed passability mask (distinctly highlighted during placement so players never seal a `1`-tile corridor), holds up to `10` queued recipes with `Repeat`, `Suspend`, `Skill Filter`, **Standing Orders**, and incurs a speed penalty when clutter exceeds `10` items.

| Workshop | Build Cost & Labor | Core Recipes (Inputs -> Outputs) |
|---|---|---|
| **Woodwright's Bench** | `1` Log (`Carpentry`) | `1` Log -> `Timber Bunk` *(wood only)*, `Storage Cask`, `Goods Crate`, `Dining Table`, `Infirmary Table`, `Carved Seat`, `Doorway`, `Storage Chest`, `Handcart`, `Step-Ladder`, `Round Shield`, `Training Weapon`, `Wooden Crossbow`, `Splint`, `Crutch`, `4 Timber Blocks`. |
| **Stonecutter's Yard** | `1` Boulder (`Masonry`) | `1` Boulder -> `4 Dressed Blocks`, `Doorway`, `Dining Table`, `Infirmary Table`, `Carved Seat`, `Storage Chest`, `Gear Cabinet`, `Burial Stone`, `Armor Pedestal`, `Weapon Rack`, `Stone Statue`. |
| **Artisan's Bench** | `1` Log/Stone (`Crafting & Tailoring`) | `Trinket / Carved Mug / Figurine` (`1` log/stone/bone); `Stone Vat` (`1` stone); `10 Bolts` (`1` wood/bone); `Bone Armor` (`1–3` bone -> `Bone Helm`, `Bone Gauntlets`, `Bone Greaves`); `Process Fiber` (`1` Spindlewort/Flaxreed -> `Spool of Thread` + seeds); `Weave Cloth` (`1` thread -> `Woven Cloth`); `Dye Cloth` (`1` Woven Cloth + `1` Azure/Golden Dye -> `Dyed Cloth` value boost); `Sew Garments/Sack` (`1` cloth -> `Padded Tunic`, `Trousers`, `Boots`, `Woven Sack`); `Cut Gem` (`1` rough gem -> `Cut Gem`); `Encrust Item` (`1` cut gem + finished good). |
| **Brewery Vat** | `1` Log/Stone (`Brewing`) | `1` Brewable Crop/Fruit Stack (`N` units) + `1` Empty `Storage Cask` or `Stone Vat` -> `5×N` units `Brewed Drink` + `N` recovered Seeds/Spores. |
| **Hearth Kitchen** | `1` Log/Stone (`Cooking`) | `Mill Plant` (`1` Cavern Rye/Goldstalk/Honeybulb/Indigocap/Saffronpetal -> `1` Flour/Crystal Sugar/Dye + `1` Seed/Spore); `Prepare Greens/Syrup` (`1` Stonefern/Honeybulb -> `1` Stonefern Greens/Sweet Syrup + `1` Seed); `Cook Simple Ration` (`2` food stacks — crops, meat, or rendered `Fat` — -> `10` meals); `Cook Hearty Stew` (`3` stacks -> `15` meals); `Cook Feast Platter` (`4` stacks -> `20` meals). **Cooking destroys seeds**; default permissions set `Glowcap` and `Spindlewort` to `Brew = On, Cook = Off`. |
| **Butcher's Block** | `1` Log/Stone (`Butchering & Tanning`) | `1` Wild Animal Carcass -> `N` Meat stacks + `N` Fat + `1` Raw Hide + `N` Bones + `1` Skull + Scraps (Refuse). |
| **Currier's Tannery** | `1` Log/Stone (`Butchering & Tanning`) | `Cure Hide` (`1` Raw Hide -> `1` Tanned Hide, auto-queued if enabled); `Leather Gear` (`1–2` Tanned Hide -> `Leather Jerkin`, `Leather Leggings`, `Leather Cap`, `Boots`, `Quiver`, `Backpack`, `Leather Flask`). |
| **Bloomery Smithy** | `1` Smith's Anvil + `3` Stone/Logs (`Smithing & Smelting`) | *(Fuel-fired; zero magma/temperature)*: `Burn Charcoal` (`1` Log -> `2` Fuel, `0` input fuel); `Refine Coke` (`1` Coal/Lignite + `1` Fuel -> `3` Fuel); `Smelt Ore` (`1` Ore + `1` Fuel -> `4` Ingots); `Alloy Bronze` (`1` Red Copper Ore + `1` Tinstone Ore + `1` Fuel -> `8` Cast Bronze Ingots, or `1+1` Ingots -> `2` Cast Bronze Ingots); `Smelt Steel` (`1` Forged Iron Ingot + `1` Flux Stone + `2` Fuel -> `2` Hardened Steel Ingots); `Melt Item` (`1` metal item + `1` Fuel -> `1–2` Ingots); `Forge Tools/Arms/Armor` (`1–3` Ingots + `1` Fuel -> `Mining Pick`, `Broadaxe`, `Shortsword`, `Longspear`, `War Mace`, `Crag Hammer`, `Metal Crossbow`, `10 Metal Bolts`, `Chain Hauberk`, `Chain Leggings`, `Plate Cuirass`, `Plate Greaves`, `Helm`, `Gauntlets`, `Greave Boots`, `Smith's Anvil`, Metal Furniture). |

*(Plus `5×5` **Trade Post** built from `3` Wood/Stone for seasonal caravan barter.)*

### 7.2 Skill Progression (`16` Ranks) & Quality Tiers (`7` Tiers)
- **Skill XP Curve**: Ranks `0..15+` (*0 Dabbling*, *1 Novice*, *5 Proficient*, *15+ Legendary*). Advancing to rank `L` requires `400 + 100 * L` XP (`500` XP for Rank `1`; `18,000` cumulative XP for Rank `15` *Legendary*).
- **Quality Roll**: `roll = skill * 3 + rng(0..15) + moodModifier`:

| Roll Range | Quality Tier | Combat Multiplier | Value Multiplier | Notes |
|---|---|---|---|---|
| `0..21` | **Plain** | `×1.0` | `×1.0` | Standard utility item |
| `22..29` | **Neat** | `×1.2` | `×1.1` | Clean craftsmanship |
| `30..34` | **Fine** | `×1.4` | `×1.2` | Reliable artisan standard |
| `35..44` | **Superior** | `×1.6` | `×1.33` | Notable workshop piece |
| `45..54` | **Exquisite** | `×1.8` | `×1.5` | High-skill luxury item |
| `55+` (`33%` chance; else Exquisite) | **Mastercraft** | `×2.0` | `×2.0` | Creator happy thought + colony announcement |
| Strange Mood Creation | **Legendary Relic** | `×3.0` | `×12.0+` | Named, indestructible heirloom |

### 7.3 Furniture, `9` Rooms/Zones (+ `Refuse Dump` & `Farm Plot`) & `8` Room Grades
- **Two-Step Placement**: Craft furniture at workshop -> place blueprint via `Build` -> settler hauls item and installs (`10 ticks`).
- **9 Rooms & Zones**: `Bedroom`, `Dormitory`, `Dining Hall`, `Meeting Hall`, `Barracks`, `Infirmary`, `Tomb`, `Gather Zone`, `Safe Zone` *(plus **`Refuse Dump`** under Stockpiles/Logistics and **`Farm Plot`** placed via the `Zone` toolbar tab, §7.4)*.
- **Room Scoring**: `roomValue = sum(floorValue) + sum(enclosingWallValue) + sum(furnitureValue)`. Shared overlapping floor tiles inflict a **`-75%` (`×0.25`)** value penalty on all overlapping rooms; unenclosed rooms incur a `-50%` penalty.
- **8 Room Quality Grades**: `Sparse (< 50)`, `Plain (50–99)`, `Modest (100–249)`, `Tidy (250–499)`, `Fine (500–999)`, `Grand (1,000–1,999)`, `Splendid (2,000–4,999)`, `Magnificent (5,000+)`.

### 7.4 4-Season Farming
- Farm Plots (`1×1` to `8×8`) require natural **Soil** (bare rock disallowed; zero fluid irrigation needed). Each plot sets a target crop (or `Fallow`) per season and warns `"Mixed surface/cave light"` if spanning both `LIGHT_ABOVE_GROUND` and dark subterranean soil.
- Planting consumes `1` Seed/Spore (`5 ticks`); growth lasts `25 d` (`3,000 ticks`) or `42 d` (`5,040 ticks`); harvesting yields **`1 + floor(growerSkill / 3)`** units (capped at `5`). Eating raw, brewing, milling, or fiber processing recovers `1` seed per plant unit (capped at `200` seeds/crop); **cooking destroys seeds**. Incompatible crops wither on Day `1` of a new season.

---

## 8. Needs, Thoughts, Stress, Breakdowns & Strange Moods

### 8.1 Scaled Needs (`+1 / tick` at `120 ticks/day`)
- **Thirst**: `2,000` idle seek -> `2,500` flashing *Thirsty* -> `3,500` unhappy thought + job interrupt -> `5,000` *Dehydrated* -> `7,500` death. Consuming `Brewed Drink` reduces thirst by `-5,000` (min `0`). If zero `Brewed Drink` casks remain, severely thirsty settlers (`thirst >= 3,500`) auto-seek an accessible `RIVER_FORD` bank tile (if present on the map) as a fallback survival action (`-3,500` thirst, zero fluid-volume physics or bucket hauling), suffering the `-25%` `Sober` speed penalty and an unhappy thought; without brewed drink (`> 2,500` sober), settlers incur the same `-25%` `Sober` speed penalty + negative thought.
- **Hunger**: `4,000` idle seek -> `5,000` flashing *Hungry* -> `6,500` unhappy thought + job interrupt -> `7,500` *Starving* -> `10,000` death. Eating resets `-5,000` (prefers prepared meals at a `Dining Table`, gaining positive thoughts from variety).
- **Sleep**: `5,000` idle seek -> `5,760` flashing *Drowsy* -> `6,500` *Tired* thought -> `15,000` *Very Drowsy* -> `16,000` *Exhausted* (`-30%` speed; soldiers collapse unconscious) -> `20,000` severe stress spike. Sleeping in a `Timber Bunk` drains `-35/tick`.
- **Clothing Wear**: Garments degrade `+1` wear tier every `10` years (faster in combat); `Tattered (XX)` or missing torso/leg/foot wear causes persistent negative thoughts.

### 8.2 Thoughts, Stress (`-100,000..+100,000`), Breakdowns & Strange Moods
- Timed Thoughts (`1` season duration, half strength after `0.5` season) accumulate into `stress`, scaled by settler temperament (*Resilient*, *Balanced*, *Volatile*).
- **Temporary Breakdowns (`stress >= +25,000`)**: **Outburst** (breaks furniture or brawls), **Gloom** (sits idle in despair), **Stupor** (wanders listlessly).
- **Permanent Insanity (`stress >= +60,000` sustained)**: **Frenzied** (hostile rampage), **Broken** (refuses food and drink), **Vacant** (withdrawn and unresponsive), **Delirious** (erratic wandering until collapse).
- **5 Strange Moods -> `Legendary Relic`**:
  - Evaluated every `500 ticks` when `pop >= 15`, `activeMood == null`, `artifactsCreated < floor(pop / 8)`, and settler has never experienced a mood.
  - Selects highest crafting skill (`Carpentry, Masonry, Crafting, Tailoring, Smithing`). If `stress < 10,000`: `45%` **Inspired Frenzy**, `45%` **Guarded Obsession**, `10%` **Trance-Driven**. If `stress >= 25,000`: `70%` **Dark Compulsion**, `30%` **Grim Fixation**.
  - Claims matching workshop, triggers `Auto-Pause`, and demands `2–5` unforbidden **v1-obtainable materials** (`Timber Log`, `Boulder / Dressed Block`, `Metal Ingot`, `Rough / Cut Gem`, `Woven Cloth`, `Tanned Hide`, `Bone`) within `45` game days (`5,400 ticks`). Completing the mood produces a `3×` **`Legendary Relic`** and `+20,000` XP to `Legendary` (except *Trance-Driven*); missing a demanded material past the deadline triggers permanent insanity.

---

## 9. Wildlife, Combat, Medical Care, Military & Seasonal Trade

### 9.1 Hunting & 8-Zone Body-Part Combat
- **Hunting**: `Hunting` labor + `Wooden/Metal Crossbow` + `Leather Quiver` + `Bolts`. Hunter stalks prey within `12` tiles (`Stalker` skill), fires bolts, and marks kills for haul to `Butcher's Block`.
- **8 Body Zones**: `Torso (35%)`, `Head (15%)`, `L.Arm (10%)`, `R.Arm (10%)`, `L.Hand (5%)`, `R.Hand (5%)`, `L.Leg/Foot (10%)`, `R.Leg/Foot (10%)` *(lower-limb zones pair leg and foot coverage for `Boots` / `Greave Boots` and `Crutch` mobility)*.
- **Resolution Pipeline**: `Dodge` -> `Shield Block` / `Weapon Parry` -> `Armor Mitigation` (`weaponPenetration * metalTier * qualityMod` vs `armorResist * materialTier * qualityMod`).
  - *Slashing* (`Broadaxe, Shortsword`) -> `Cut`, `Bleeding`, rare `Sever`.
  - *Piercing* (`Longspear, Pick, Bolt`) -> `Cut/Puncture`, `Bleeding`, `Stun`.
  - *Crushing* (`War Mace, Crag Hammer, Fist, Fall`) -> `Bruise`, `Bone Fracture`, `Stun/Knockdown`.
- **Wounds & Blood**: Blood volume drops from `100` (`< 40` unconscious, `0` death). Arm/Hand fractures drop held items and halt labor; Leg/Foot fractures halve speed and require a `Crutch`.
- **Infirmary Care**: Orderly rescues wounded to `Infirmary` bunk -> Medic performs `Diagnose` -> `Suture` (`1` Thread) -> `Set & Splint` (`1` Splint) -> `Bandage` (`1` Cloth) -> `Feed/Tend` (`1–14` game days recovery).
- **Combat Log**: Rolling event buffer (`tick, attacker, defender, weapon, hitZone, defenseResult, woundApplied`) rendered as scannable mobile cards.

### 9.2 Military Squads & Ashfang Raids
- **Squads**: Up to `4` squads (`1–10` settlers each; `2–10` recommended for paired sparring), Uniform presets (`Light Skirmisher`, `Heavy Infantry`, `Marksman`, `Custom`; active soldiers carry a `Leather Flask` filled with `Brewed Drink` when stationed or patrolling so they stay hydrated without breaking formation), Orders (`Off Duty`, `Train` in Barracks with `3×` XP Sparring, `Station`, `Patrol`, `Attack`), and `Safe Zone` alert recall.
- **Raider Escalation**:
  - **Scout / Snatcher** (`Pop >= 12` or `Created Wealth >= 5,000 mk`): `1–3` stealth *Gnarlkin Scouts* creep toward exposed stockpiles/settlers.
  - **Ambush Raid** (`Pop >= 20` or `Wealth >= 15,000 mk`): `4–8` *Gnarlkin Marauders & Bolters*.
  - **Siege Company** (`Pop >= 30` or `Wealth >= 30,000 mk`): Triggers `Auto-Pause` with `8–18` raiders + `1–2` *Brute Hulkers*; blocks caravans/migrants and camps `~35–50` game days if fort entrances remain sealed.

### 9.3 Trade Post, Seasonal Caravans, Barter & Migrants
- **Trade Post (`5×5`)**: Requires `3` Wood/Stone and a `3×3` clear wagon path from any map edge (`1`-tile path suffices for *Boughkin* pack beasts).
- **Annual Caravans**:
  - **Spring — Boughkin Conclave** *(Pack beasts)*: Brings exotic fruits, surface seeds, woven cloth, plant dyes, and living-bark trinkets; strictly **refuses** timber logs, felled-wood furniture/crafts, charcoal, bone, or leather (offering them ends barter immediately).
  - **Summer — Sunreach Freeholds** *(Wagons)*: Brings leather, cloth, meats, ores/ingots, picks, axes, and mid-tier gear.
  - **Autumn — Craghold League** *(Wagons, guaranteed Year 1+)*: Brings picks, axes, iron/steel gear, anvils, brewed drinks, and subterranean seeds; reports `Created Wealth` back home, driving next Winter/Spring **Migrant Waves** (`2–10` Cragkin settlers up to the `60`-settler iPhone performance cap).
- **Barter**: `Appraiser` reveals exact `mk` prices; Profit Ratio = `(Offered - Requested) / Requested`; **Merchant Mood** (`Ecstatic -> Pleased -> Willing -> Impatient -> Leaves`) tunes acceptable margin from `~50–100%` down to `~20–30%` after generous trades or `Gifts`. Seizing caravan goods destroys trust and risks hostilities.

---

## 10. Milestones (M0–M6), Auto-Pause Hooks & Touch/Tech Summary

### 10.1 Milestone Scope Overview
- **M0 (Current)**: Clean-room GDD (`docs/GDD.md`), Touch UX spec & 5 DB32 SVG wireframes (`docs/TOUCH_UX.md`), Technical Spec (`docs/TECH_SPEC.md`), CC art/audio DB32 `16×16` atlas & `LICENSES.md` (`M0.1b`), and Vite + PixiJS v8 + Web Worker multi-Z interactive diorama (`z = 0..4`) deployed via CI to GitHub Pages (`M0.2`). **M0 User Approval Gate.**
- **M1**: Full `96×96×40` Worker loop, `32×32` chunked renderer, complete touch gestures & adaptive portrait/landscape HUD, offline Service Worker, IndexedDB + `.pfsave` save skeleton. *(Spawns parallel E2E Testing Track.)*
- **M2**: `33×33` procedural world gen + `14` biomes + static rivers, `4` civilizations + `50–100 yr` history, Embark Site Picker, `96×96×40` local strata/veins/trees, `7` starting settlers + cart.
- **M3**: `13` tile shapes, light permanence & collapse, full designations, incremental `regionId` + 3D A*, `7`-stage job lifecycle, `13`-category stockpiles + containers + miasma, Auto-Labor + Settler × Labor Grid.
- **M4**: `8` core `3×3` workshops + Standing Orders, skill XP & `7`-tier quality, furniture & room scoring, `4`-season soil farming, needs, stress/breakdowns, Strange Moods -> `Legendary Relics`.
- **M5**: Wildlife & hunting, `8`-zone combat & wounds, Infirmary care, `<=4` military squads & *Ashfang* sieges, `5×5` Trade Post + `3` seasonal caravans + migrants.
- **M6**: Audio SFX/ambient polish, onboarding tooltips, iPhone 13 `60 fps` / `< 8 ms` tuning, `.pfsave` polish, Capacitor native readiness, and full Tiers 1–5 E2E verification.

### 10.2 Auto-Pause Event Hooks
Critical events immediately pause the simulation (customizable in Settings) with a `[Jump to Location]`, `[Keep Paused]`, and `[Resume 1×]` modal:
`STRANGE_MOOD_START`, `SIEGE_ARRIVED`, `CARAVAN_ARRIVED`, `SETTLER_DIED`, `STRUCTURAL_COLLAPSE`, `STARVATION_CRITICAL`.

### 10.3 Touch & Technical Architecture Summary
- **Visuals & Touch**: Canonical `16×16 px` sprites quantized to the 32-color **DawnBringer 32 (DB32)** palette; `>= 44×44 pt` hit targets with `>= 8 pt` spacing; `7`-mode toolbar (`Look · Dig · Build · Zone · Stockpile · Orders · Military`); drag-rectangle + `✓/✕` Confirm Bar + `96×96 pt` Magnifier Loupe; Z-slider + `▲/▼` + `⌂ Z0`; adaptive `390×844` portrait & `844×390` landscape layouts (see [docs/TOUCH_UX.md](TOUCH_UX.md)).
- **Runtime**: Dedicated Web Worker using transferable `ArrayBuffer` diffs (zero `SharedArrayBuffer` for GitHub Pages compatibility), single WebGL2 PixiJS v8 context, iOS-safe `.wav`/`.mp3`/`.m4a` Web Audio + mute toggle, and IndexedDB + `.pfsave` export/import + Capacitor adapters (see [docs/TECH_SPEC.md](TECH_SPEC.md)).

---

## 11. Deferred Boundary Checklist (Strictly Excluded from v1 M0–M6)

- [x] **Caverns — Excluded**: No deep subterranean cave ecosystems, cavern breaches, cavern mushroom forests, or subterranean cavern creatures/megabeasts. Embark maps terminate at `z = 0` bedrock; subterranean soil crops grow directly in dark player-dug soil.
- [x] **Fluids (Water & Magma) — Excluded**: No liquid flow physics (`1/7–7/7`), flooding, drowning, water pressure, underground aquifers, wells, fluid-hauling vessels, mud irrigation, pumps, or magma pools/forges. Rivers are static terrain tiles (`RIVER_FORD`, `RIVER_DEEP`); crops plant on natural soil; the `Bloomery Smithy` runs on Charcoal and Refined Coke.
- [x] **Temperature & Thermodynamics — Excluded**: No per-tile heat simulation, freezing ice, melting thresholds, fire spread, hypothermia, or material heat ratings. Seasons govern farming, foliage color, caravans, and migrations without thermal math.
- [x] **Nobles & Mandates — Excluded**: No mayors, barons, monarchs, tax collectors, justice trials, production mandates, export bans, or royal throne room demands. Trade appraisal uses any skilled settler; squads use Squad Leaders.
- [x] **Livestock & Pets — Excluded**: No tameable animals, pack beasts owned by the fort, breeding, grazing pens, eggs, milking/shearing/cheese, pet adoption thoughts, or hunting/war hounds. Meat, hides, and bones come exclusively from wild hunting and seasonal caravans.
- [x] **Out-of-Scope Auxiliary Systems — Excluded**: No Adventure Mode, standalone Legends explorer beyond the World History chronicle, minecarts/tracks, siege artillery, mechanical lever/pressure traps, beekeeping, glass/ceramics/soap/lye chains, paper/libraries, or supernatural curses.
