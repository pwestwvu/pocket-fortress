# Asset Provenance & Licenses (`LICENSES.md`)

All third-party visual and audio assets used in **Pocket Fortress** are strictly **CC0 1.0** (Public Domain Dedication) or **Project-Original** procedural assets. Copyleft (`CC-BY-SA`, `GPL`) and `.ogg`-only runtime assets are excluded.

---

## Section A — Visual Assets (CC0 1.0)

All source packs below are `16×16` pixel-art tilesets by **Kenney** (`https://kenney.nl`), released under **Creative Commons Zero (CC0 1.0)** (`http://creativecommons.org/publicdomain/zero/1.0/`).

| Pack | Author | License | Source URL | Archive SHA-256 | Staged Raw Files (`assets/raw/`) | Mapped Sprite Keys (`assets/manifest.json`) | Post-Processing |
|---|---|---|---|---|---|---|---|
| **Roguelike/RPG Pack** | Kenney Vleugels (with help by Lynn Evers) | CC0 1.0 | `https://kenney.nl/assets/roguelike-rpg-pack` | `8e7d2378f8f794245645f6d7dc7aeeb246791410a7e512293c594b46a5a9524b` | `kenney_roguelike_rpg/roguelikeSheet_transparent.png`, `License.txt` | `soil_loam`, `soil_silt`, `grass_surface`, `river_ford`, `river_deep`, `ramp_up`, `tree_oak_trunk`, `tree_pine_trunk`, `shrub_berry`, `furniture_bunk`, `stockpile_wood`, `stockpile_food` | Sliced at `17px` stride (`16×16` tile + `1px` margin), quantized to nearest DB32 RGB color, binary alpha (`0` or `255`), packed into `public/assets/tiles/atlas.png` by `assets/scripts/pack_atlas.py`. |
| **Roguelike Caves & Dungeons** | Kenney Vleugels | CC0 1.0 | `https://kenney.nl/assets/roguelike-caves-dungeons` | `8ee0f7ce911e7bc0c425e98783058870d0a49572440ab0b89a5f44e68b74f0bf` | `kenney_roguelike_caves/roguelikeDungeon_transparent.png`, `License.txt` | `stone_wall_sedimentary`, `stone_floor_sedimentary`, `stone_wall_granite`, `stone_floor_granite`, `ore_copper`, `ore_iron`, `ore_gold`, `gem_cluster`, `bedrock`, `stair_up`, `stair_down`, `stockpile_stone` | Sliced at `17px` stride (`16×16` tile + `1px` margin); ores/gems composited over `stone_wall_granite`, `bedrock` composited over `#222034`; quantized to nearest DB32 RGB color. |
| **Tiny Town (1.1)** | Kenney | CC0 1.0 | `https://kenney.nl/assets/tiny-town` | `9768692dccff1d706408a5aedd6ca4f6cd1409506cbc84cb2f862919764be977` | `kenney_tiny_town/tilemap_packed.png`, `License.txt` | `door_wood`, `tree_oak_canopy`, `tree_pine_canopy`, `badge_pick` | Converted from indexed `P` mode to `RGBA`, sliced at `16px` stride (`0px` margin), quantized to nearest DB32 RGB color. |
| **Tiny Dungeon (1.0)** | Kenney | CC0 1.0 | `https://kenney.nl/assets/tiny-dungeon` | `c109438ab06f65fd80f9b2686a4cf9c7c11dc64444b47333ec71d602f8bb5fc7` | `kenney_tiny_dungeon/tilemap_packed.png`, `License.txt` | `wall_constructed`, `floor_constructed`, `furniture_cask`, `furniture_crate`, `furniture_table`, `settler_miner`, `settler_woodwright`, `settler_stonecutter`, `designation_dig`, `cursor_select` | Converted from indexed `P` mode to `RGBA`, sliced at `16px` stride (`0px` margin), quantized to nearest DB32 RGB color; `designation_dig` and `cursor_select` recolored to `#fbf236` / `#5fcde4`. |

---

## Section B — Audio Assets (CC0 1.0)

All runtime audio files in `public/assets/audio/` are iOS-Safari-compatible **16-bit PCM `.wav`** (zero `.ogg` files).

| Pack / Track | Author | License | Source URL | Archive SHA-256 | Staged Raw Files (`assets/raw/`) | Runtime Output (`public/assets/audio/`) | Post-Processing / Verification |
|---|---|---|---|---|---|---|---|
| **The Essential Retro Video Game Sound Effects Collection [512 sounds]** | Juhani Junkala (`DezrasDragons`) | CC0 1.0 | `https://opengameart.org/content/512-sound-effects-8-bit-style` (`https://opengameart.org/sites/default/files/The%20Essential%20Retro%20Video%20Game%20Sound%20Effects%20Collection%20%5B512%20sounds%5D.zip`) | `6d4519229c6e2c9e09502cd4967940052f68664140549a467615b56bdfd1d031` | `oga_512_retro_sfx/sfx_menu_move1.wav`, `sfx_menu_select1.wav`, `sfx_sounds_error6.wav`, `sfx_sounds_impact3.wav`, `sfx_menu_move4.wav`, `INFO.txt` | `sfx_tap.wav` (`sfx_menu_move1.wav`), `sfx_confirm.wav` (`sfx_menu_select1.wav`), `sfx_cancel.wav` (`sfx_sounds_error6.wav`), `sfx_dig.wav` (`sfx_sounds_impact3.wav`), `sfx_zstep.wav` (`sfx_menu_move4.wav`) | Selectively extracted 5 mono 16-bit PCM 44100 Hz `.wav` files; copied and verified via `assets/scripts/gen_audio.py`. |

---

## Section C — Custom / Procedural Assets (Project-Original)

The following assets are deterministically generated from scratch by project Python scripts (`assets/scripts/`) with zero third-party source material:

| Asset / Sprite Keys | Generator Script | License | Specification & Post-Processing |
|---|---|---|---|
| `air_void` | `assets/scripts/pack_atlas.py` | Project Original | `16×16` fully transparent `(0, 0, 0, 0)` tile so `activeZ - 1` renders underneath `OPEN_SPACE`. |
| `stair_up_down` | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 split stone staircase (`#696a6a`/`#847e87` steps) with `#fbf236` up-left and `#5fcde4` down-right micro-chevrons. |
| `workshop_woodwright_0`..`8` (9 tiles, `3×3` row-major) | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 timber plank workshop (`#8f563b`/`#663931`) with corner posts, sawbuck (`#d9a066`), log/plank stacks, center workbench + chisel (`#9badb7`), and passable sawdust front tiles (`#eec39a`). |
| `workshop_stonecutter_0`..`8` (9 tiles, `3×3` row-major) | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 dressed stone workshop (`#696a6a`/`#595652`) with corner pillars, chisel rack (`#9badb7`), boulder, center carving block + mallet (`#d9a066`), ashlar blocks, and passable stone-chip front tiles (`#cbdbfc`). |
| `badge_idle` | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 crisp `Zzz` idle badge (`#cbdbfc` fill with `#222034` 1px outline). |
| `public/icons/apple-touch-icon-180-v1.png` (`180×180`), `icon-192.png` (`192×192`), `icon-512.png` (`512×512`), `icon-512-maskable.png` (`512×512`) | `assets/scripts/make_icons.py` | Project Original | Opaque (`min(alpha) == 255`) DB32 pixel-art fortress keep emblem on `#222034` Deep Slate Night background, nearest-neighbor scaled; `icon-512-maskable.png` keeps the emblem inside the central 80% safe zone. |
| `public/assets/audio/ambient_fortress.wav` | `assets/scripts/gen_audio.py` | Project Original | `4.000 s` (`88200` frames at `22050 Hz`, 1ch 16-bit PCM `.wav`) gapless integer-cycle harmonic drone (`110/165/220/330 Hz` with `0.25/0.50 Hz` cosine LFOs; seamless wrap with `abs(first_sample - last_sample) <= 64`). |
| `grass_surface_1`..`3`, `soil_loam_1`..`2`, `soil_silt_1`..`2`, `stone_floor_sedimentary_1`..`3`, `stone_floor_granite_1`..`3`, `stone_wall_sedimentary_1`..`2`, `stone_wall_granite_1`..`2` (17 tiles) | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 deterministic terrain/strata tile variants with subtle grass tufts, pebbles, mineral flecks, and rock cracks layered over CC0 base tiles. |
| `stone_smoothed`, `stone_engraved`, `carved_slit` (3 tiles) | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 polished ashlar floor (`#696a6a`/`#847e87`), geometric glyph-engraved stone (`#cbdbfc`/`#5fcde4`), and cross-slit fortification embrasure (`#595652`/`#222034`). |
| `ore_tin`, `ore_silver`, `ore_starvein`, `coal_vein`, `gem_ruby`, `gem_emerald`, `gem_sky`, `gem_amber`, `gem_onyx`, `gem_diamond` (10 tiles) | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 distinct mineral veins and faceted gem clusters (`#9badb7`, `#cbdbfc`, `#76428a`/`#fbf236`, `#222034`, `#ac3232`, `#37946e`, `#5fcde4`, `#df7126`, `#45283c`, `#ffffff`) embedded in CC0 stone walls. |
| `tree_birch_*`, `tree_palm_*`, `tree_willow_*`, `tree_maple_*`, `tree_cedar_*`, `tree_spruce_*`, `tree_ironwood_*` (14 tiles, trunk + canopy pairs) | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 biome-specific tree trunks and canopies (birch, palm, weeping willow, autumn maple, stoneheart cedar, frost-tipped spruce, deep ironwood). |
| `workshop_artisan_0`..`8`, `workshop_brewery_0`..`8`, `workshop_kitchen_0`..`8`, `workshop_butcher_0`..`8`, `workshop_tannery_0`..`8`, `workshop_smithy_0`..`8` (54 tiles, 6 × `3×3` row-major) | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 `3×3` workshop tile sets with passable front rows (`6..8`): gem/lathe artisan bench, copper-still brewery, hearth-fire kitchen, chopping-block butcher, vat/hide tannery, and bloomery-anvil smithy. |
| `furniture_chair`, `furniture_chest`, `furniture_cabinet`, `furniture_burial_stone`, `furniture_armor_stand`, `furniture_weapon_rack`, `furniture_statue`, `furniture_anvil`, `furniture_infirmary_table` (9 tiles) | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 furniture sprites with transparent backgrounds for batched `overlayMesh` rendering. |
| `trap_cage`, `trap_spike`, `trap_stonefall` (3 tiles) | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 trap sprites (wooden cage, steel spikes, suspended boulder). |
| `crop_stage_0`..`3`, `crop_fungal_0`..`3` (8 tiles) | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 4-stage surface crop and subterranean bioluminescent fungal crop growth sprites. |
| `cavern_moss`, `cavern_moss_1`, `lantern_cap`, `spore_stalk`, `glow_crystal`, `obsidian_glass`, `cavern_pool`, `cavern_stalagmite`, `stone_relief`, `grass_surface_4`, `stone_floor_cavern_1`..`2`, `creature_cave_crawler`, `creature_spore_bat`, `creature_silkmoth`, `creature_stone_stalker`, `creature_deepscale_wyrm` (17 tiles, IDs `177..193`) | `assets/scripts/pack_atlas.py` | Project Original | `16×16` DB32 cavern flora, bioluminescent fungi, glow crystals, volcanic obsidian glass, subterranean pool, stalagmites, carved stone relief, surface/cavern floor variants, and 5 clean-room cavern creature sprites. |
| `public/assets/audio/sfx_build.wav`, `sfx_chop.wav`, `sfx_combat.wav`, `sfx_alert.wav`, `sfx_trade.wav` | `assets/scripts/gen_audio.py` | Project Original | Deterministic `22050 Hz` 1ch 16-bit PCM `.wav` procedural SFX (hammer double-tap, axe chop, blade clash, two-tone fortress alert horn, coin-and-chord trade chime). |
