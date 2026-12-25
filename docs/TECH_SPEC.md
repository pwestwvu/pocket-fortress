# Pocket Fortress — Technical Architecture & Platform Specification

**Target Architecture:** Pure TypeScript Web Worker Simulation + Single-Context PixiJS v8 WebGL2 Renderer + Responsive Vanilla TS DOM HUD  
**Target Hosting & Distribution:** GitHub Pages (`/pocket-fortress/` subpath, zero COOP/COEP headers) + iOS 13+ Safari PWA + Capacitor Native Wrap Ready (`base: './'`)  

---

## 1. System Topology & Zero-SAB Worker Protocol (`src/shared/protocol.ts`)

### 1.1 Why Zero `SharedArrayBuffer`
GitHub Pages (`https://pwestwvu.github.io/pocket-fortress/`) cannot emit `Cross-Origin-Opener-Policy` (`same-origin`) or `Cross-Origin-Embedder-Policy` (`require-corp`) headers, leaving `window.crossOriginIsolated === false` and `SharedArrayBuffer` undefined in WebKit. Polyfills such as `coi-serviceworker` introduce double-reload startup stalls and Service Worker registration conflicts on iOS standalone PWAs. Therefore, all bulk simulation-to-renderer state moves via **zero-copy transferable `ArrayBuffer` ownership transfer** (`postMessage(msg, transferList)`).

```text
+-----------------------------------+          +------------------------------------+
|        Main Thread (UI/WebGL)     |          |     Dedicated ES Web Worker        |
|                                   |          |                                    |
|  GestureInput -> SimCommand ------+--------->+  SimEngine (pure TS, 10 Hz tick)   |
|  PixiRenderer <- DirtyChunkDiff --+<---------+  WorldGrid (96x96x40 typed arrays) |
|  EntityLayer  <- EntityDelta    --+<---------+  EntityTable (SoA + binary pack)  |
|  DOM HUD      <- UiSnapshot <=5Hz-+<---------+  Systems (jobs, pathing, combat)   |
|  AudioManager / SaveStorageAdapter|          |  .pfsave Export / Import Codec     |
+-----------------------------------+          +------------------------------------+
```

### 1.2 Complete `SimCommand` Union (`Main -> Worker`, 18 Commands)
Every command is typed in `src/shared/protocol.ts` and labeled by milestone activation:

| # | Command | Exact Payload Signature | Active Milestone |
|---|---|---|---|
| 1 | `INIT_WORLD` | `{ type: 'INIT_WORLD'; seed: number; scenario: 'm0_diorama' \| 'fortress' }` | M0–M2 |
| 2 | `GENERATE_WORLD` | `{ type: 'GENERATE_WORLD'; seed: number; size: 'tiny' \| 'small'; historyYears: 50 \| 100 }` | M2 |
| 3 | `SELECT_EMBARK` | `{ type: 'SELECT_EMBARK'; wx: number; wy: number; cursorSize: 2 \| 3; settlementName: string; crew?: unknown }` | M2 |
| 4 | `SET_SPEED` | `{ type: 'SET_SPEED'; speed: 0 \| 1 \| 2 \| 4 }` | M0 / M1 |
| 5 | `STEP_TICKS` | `{ type: 'STEP_TICKS'; count: number }` *(deterministic test stepping)* | M0 / M1 |
| 6 | `SET_VIEW_Z` | `{ type: 'SET_VIEW_Z'; z: number }` | M0 / M1 |
| 7 | `ISSUE_DESIGNATION` | `{ type: 'ISSUE_DESIGNATION'; tool: 'dig' \| 'build' \| 'zone' \| 'stockpile'; rect: TileRect; z: number; subTool?: string; priority?: 1\|2\|3\|4\|5\|6\|7 }` | M0 Dig preview / M3 full |
| 8 | `PLACE_BUILDING` | `{ type: 'PLACE_BUILDING'; kind: string; x: number; y: number; z: number; materialFilter?: number }` | M3 / M4 |
| 9 | `QUEUE_WORKSHOP_ORDER` | `{ type: 'QUEUE_WORKSHOP_ORDER'; workshopId: number; recipeId: string; repeat?: boolean; suspend?: boolean; standingRule?: unknown }` *(used by `Orders` mode)* | M4 |
| 10 | `SET_STOCKPILE_FILTER` | `{ type: 'SET_STOCKPILE_FILTER'; zoneId: number; preset?: string; categoriesMask: number; maxCasks?: number; maxCrates?: number; giveWorkshopIds?: number[]; takeFromIds?: number[] }` | M3 |
| 11 | `SET_LABOR_LOCK` | `{ type: 'SET_LABOR_LOCK'; unitId: number; laborId: string; lock: 'auto' \| 'on' \| 'off' }` | M3 |
| 12 | `MILITARY_COMMAND` | `{ type: 'MILITARY_COMMAND'; action: 'create_squad' \| 'set_uniform' \| 'set_schedule' \| 'station' \| 'patrol' \| 'attack' \| 'toggle_alert'; squadId?: number; payload?: unknown }` | M5 |
| 13 | `TRADE_ACTION` | `{ type: 'TRADE_ACTION'; action: 'stage_goods' \| 'propose' \| 'gift' \| 'seize' \| 'dismiss'; offerItemIds?: number[]; requestItemIds?: number[] }` | M5 |
| 14 | `INSPECT_AT` | `{ type: 'INSPECT_AT'; x: number; y: number; z: number }` | M0 / M1 |
| 15 | `CLEAR_INSPECT` | `{ type: 'CLEAR_INSPECT' }` | M0 / M1 |
| 16 | `CONTEXT_ACTION` | `{ type: 'CONTEXT_ACTION'; actionId: string; x: number; y: number; z: number; entityId?: number }` | M1 / M3 |
| 17 | `REQUEST_SAVE` | `{ type: 'REQUEST_SAVE'; slotId: string }` | M1 |
| 18 | `LOAD_SAVE` | `{ type: 'LOAD_SAVE'; buffer: ArrayBuffer }` *(`buffer` transferred zero-copy)* | M1 |

### 1.3 `WorkerOutMessage` Union (`Worker -> Main`)
- **`READY`**: `{ type: 'READY'; protocolVersion: 1; mapWidth: number; mapHeight: number; mapDepth: number; defaultZ: number }` *(where `defaultZ` is a raw `WorldGrid` index `0..mapDepth - 1`)*
- **`WORLD_GENERATED`**: `{ type: 'WORLD_GENERATED'; width: 33; height: 33; gridBuffer: ArrayBuffer; chronicle: WorldChronicle }` *(response to `GENERATE_WORLD`; `gridBuffer` is transferred zero-copy and stores per-cell elevation, temperature, rainfall, drainage, savagery, biome, river, and faction ownership for the 2D `<canvas>` Site Picker)*
- **`EMBARK_REJECTED`**: `{ type: 'EMBARK_REJECTED'; reasonCode: 'NO_VALID_LAND'; message: string }` *(response when `SELECT_EMBARK` targets a 100% Ocean/Peak footprint; valid `SELECT_EMBARK` initializes the `96×96×40` map and emits `READY` + initial `FRAME_DELTA`)*
- **`FRAME_DELTA`**: `{ type: 'FRAME_DELTA'; tick: number; chunks: DirtyChunkDiff[]; entities: EntityDelta; snapshot?: UiSnapshot }`
- **`SAVE_EXPORT`**: `{ type: 'SAVE_EXPORT'; slotId: string; compressedBuffer: ArrayBuffer }` *(`compressedBuffer` transferred)*
- **`ERROR`**: `{ type: 'ERROR'; message: string }`

#### A. `DirtyChunkDiff` Binary Layout (`CHUNK_SIZE = 32`, `CHUNK_TILES = 1,024`)
A `96×96` z-slice partitions into `3 × 3 = 9` chunks (`cx, cy in 0..2`). Each diff transfers ownership of `buffer: ArrayBuffer`. To preserve exact wire size while communicating tile geometry, every `u16` entry in the `material` field (both `FullChunk` and `SparseCells`) carries a packed **`visualTileCode: u16 = ((shape & 0x0F) << 12) | (materialId & 0x0FFF)`** (4-bit `shape` `0..12` + 12-bit `materialId` `0..4095`), giving `ChunkCache` / `ChunkMeshManager` full access to `OPEN_SPACE`, `FLOOR`, `WALL`, `RAMP`, `STAIR_*`, `FORTIFICATION`, `TREE_*`, `RIVER_*`, and `CONSTRUCTED_FLOOR` without altering the wire budget:
- **`ChunkDiffMode.FullChunk = 0`** (**`5,120` bytes** per chunk; all fields 2-byte aligned):
  - Bytes `0..2047`: `material: Uint16Array(1024)` *(packed `visualTileCode`)*
  - Bytes `2048..3071`: `flags: Uint8Array(1024)`
  - Bytes `3072..5119`: `overlay: Uint16Array(1024)`
  - Bandwidth: `1` z-level (`9` chunks) = **`46,080 B`** (`~45 KB`); `[activeZ - 1, activeZ]` initial sync = **`92,160 B`** (`~90 KB`).
- **`ChunkDiffMode.SparseCells = 1`** (**`8 * cellCount` bytes**; `8` bytes per dirty cell):
  - Bytes `0..1`: `localIdx: u16` (`ly * 32 + lx`)
  - Bytes `2..3`: `material: u16` *(packed `visualTileCode`)*
  - Byte `4`: `flags: u8`
  - Byte `5`: `pad: u8`
  - Bytes `6..7`: `overlay: u16`
  - Bandwidth: Typical mining/hauling tick (`<= 16` mutated cells) = **`<= 128 B`**.

#### B. `EntityDelta` Fixed-Stride Binary Layout (`ENTITY_RECORD_BYTES = 16`)
Little-endian `16`-byte stride inside `recordsBuffer: ArrayBuffer` (transferred) plus `removedIdsBuffer: ArrayBuffer` (`Uint32Array`, transferred) and optional `metaUpserts?: EntityMetaEntry[]` (emitted only on spawn, rename, or role change):

| Byte Offset | Type | Field | Semantics |
|---|---|---|---|
| `0..3` | `u32` | `id` | Stable entity ID |
| `4..5` | `u16` | `sprite` | Atlas sprite frame index |
| `6..7` | `u16` | `x_fp` | World tile X × `256` fixed-point (`0..255.996`) |
| `8..9` | `u16` | `y_fp` | World tile Y × `256` fixed-point (`0..255.996`) |
| `10` | `u8` | `z` | Active elevation slice (`0..39`) |
| `11` | `u8` | `kindAndFacing` | Bits `0..3` kind, `4..5` facing, `6` selected, `7` hostile |
| `12` | `u8` | `hpPct` | Health percentage (`0..100`) |
| `13` | `u8` | `status` | Need / mood / wound status badge code |
| `14..15` | `u16` | `badge` | Overlay action badge sprite ID (`0` = none) |

- **Bandwidth**: `200` visible settlers, wildlife, raiders, and active items occupy **`3,200 B`** per delta.

#### C. `UiSnapshot` (`<= 5 Hz` or Immediate State Transition)
JSON payload containing `{ tick, calendarLabel, speed, paused, pauseReason, activeZ, surfaceZ, minZ, maxZ, population, idleCount, foodCount, drinkCount, alerts, inspected, perf: { lastTickMs, avgTickMs } }`.

- **`surfaceZ` & Signed Display-Depth Contract**: All `WorldGrid` z-indices (`0..39`, where `z = 0` is `Bedrock` and `surfaceZ` is the embark surface reference, typically `22..32` in full worlds or `3` in the M0 diorama) and all `SimCommand` / `WorkerOutMessage` coordinates (`READY.defaultZ`, `SET_VIEW_Z { z }`, `INSPECT_AT { z }`, `ISSUE_DESIGNATION { z }`, `PLACE_BUILDING { z }`, `CONTEXT_ACTION { z }`, `EntityDelta.z`, `UiSnapshot.activeZ / surfaceZ / minZ / maxZ`) strictly carry **raw `WorldGrid` indices**. HUD components format relative depth for display as **`displayZ = z - surfaceZ`** (e.g., `Z 0` at `surfaceZ`, `Z -2` two levels below surface), and tapping `⌂ Z0` dispatches `SET_VIEW_Z { z: surfaceZ }`.

---

## 2. `WorldGrid` Typed Arrays & Headless `SimEngine` (`src/sim/`)

### 2.1 `WorldGrid` Memory Layout (`96 × 96 × 40 = 368,640` Tiles)
Indexed linearly by `idx = z * 9216 + y * 96 + x`, storing **7 exact typed-array layers** totaling **`3,686,400 B` (`~3.52 MiB`)**:

| # | Field | TypedArray | Byte Size | Purpose |
|---|---|---|---|---|
| 1 | `shape` | `Uint8Array` | `368,640 B` | `13` tile shapes (`0..12`): `OPEN_SPACE`, `FLOOR`, `WALL`, `RAMP`, `STAIR_UP`, `STAIR_DOWN`, `STAIR_UP_DOWN`, `FORTIFICATION`, `TREE_TRUNK`, `TREE_CANOPY`, `RIVER_FORD`, `RIVER_DEEP`, `CONSTRUCTED_FLOOR` |
| 2 | `materialId` | `Uint16Array` | `737,280 B` | Soil, rock layer, ore, gem, timber, or constructed material ID |
| 3 | `flags` | `Uint8Array` | `368,640 B` | Bitmask (`bits 0..6`): `OUTSIDE (1<<0)`, `LIGHT_ABOVE_GROUND (1<<1)`, `REVEALED (1<<2)`, `SMOOTHED (1<<3)`, `ENGRAVED (1<<4)`, `CONSTRUCTED (1<<5)`, `FORBIDDEN (1<<6)` |
| 4 | `designation` | `Uint8Array` | `368,640 B` | Queued designation enum + priority |
| 5 | `traffic` | `Uint8Array` | `368,640 B` | `0=High (1)`, `1=Normal (2)`, `2=Low (5)`, `3=Restricted (25)` |
| 6 | `regionId` | `Uint16Array` | `737,280 B` | Incremental connected-component ID for O(1) reachability prefilter |
| 7 | `overlay` | `Uint16Array` | `737,280 B` | Visible furniture, workshop, crop, stockpile, or designation sprite key |

> **Strict Deferred Exclusions**: `WorldGrid` allocates **zero** fluid depth/flow arrays, **zero** per-tile temperature arrays, and **zero** deep cavern ecosystem tables.

### 2.2 Pure TypeScript `SimEngine` & Performance Budget
- `src/sim/engine.ts` contains **zero** imports from `WorkerGlobalScope`, DOM APIs, or PixiJS so `Vitest` executes deterministic multi-season simulations directly in Node.js (`tests/unit/`).
- PRNG uses `Mulberry32` / `SplitMix32` (`src/shared/rng.ts`) seeded identically across browser Worker and Node tests.
- Fixed tick rate: `10 Hz` (`100 ms/tick`, `120 ticks/day`) with **`< 8 ms`** single-tick ceiling at `96×96×40` default map size.
- M0 delivers a deterministic multi-Z diorama (`z = 0..4`, `surfaceZ = 3`, `defaultZ = 3`) proving transferable `DirtyChunkDiff` + `EntityDelta` streaming and touch controls; **M1** scales `SimEngine` to the full `96×96×40` voxel grid (`surfaceZ` typically `22..32`), preserving raw `WorldGrid` indices across the Worker boundary and formatting `displayZ = z - surfaceZ` exclusively in the HUD.

---

## 3. PixiJS v8 Single-Context Chunked Renderer (`src/render/`)

1. **Single WebGL2 Context**:
   - iOS Safari limits tabs to `8–16` WebGL contexts system-wide and enforces a `~300–500 MiB` tab Jetsam ceiling. Therefore Pocket Fortress creates **exactly 1 WebGL2 context** via PixiJS v8:
     ```ts
     TextureStyle.defaultOptions.scaleMode = 'nearest';
     const app = new Application();
     await app.init({
       preference: 'webgl',
       resizeTo: container,
       resolution: Math.min(window.devicePixelRatio || 1, 3),
       autoDensity: true,
       roundPixels: true,
       antialias: false,
       backgroundColor: 0x222034,
     });
     ```
   - Secondary graphics (**World Gen Embark Canvas** and **`96×96 pt` Magnifier Loupe**) use lightweight **2D `<canvas>`** contexts so no extra WebGL contexts are ever allocated.
2. **Atlas & Chunked Meshes (`60 fps` Target on iPhone 13 `1170×2532 px` `@3x`)**:
   - All `16×16 px` DB32 sprites pack into a single **`<= 2048×2048`** texture atlas (`~16 MB` uncompressed GPU memory, well inside Apple A15 `MAX_TEXTURE_IMAGE_UNITS = 16`).
   - `ChunkMeshManager` maintains `9` chunk geometry meshes (`32×32` tiles each) for `activeZ` plus a depth-dimmed `activeZ - 1` layer visible beneath `OPEN_SPACE` tiles (avoiding thousands of individual `Sprite` scene-graph nodes).
   - `EntityLayer` pools sprite instances fed directly from `EntityDelta` `DataView` reads; `OverlayLayer` renders grid-snapped selection marquees, valid/invalid (`#fbf236`/`#d95763`) tile highlights, and zone hatches.
3. **WebGL Context-Loss Resilience**:
   - Bind `webglcontextlost` (`event.preventDefault()`, pause render loop, display non-destructive recovery badge) and `webglcontextrestored` (re-upload atlas texture and rebuild dirty chunk meshes cleanly from `ChunkCache`).

---

## 4. iOS PWA, AudioManager, Storage & Capacitor Readiness

### 4.1 GitHub Pages Subpath & Workbox PWA (`vite.config.ts`)
- **Parameterized Base Path**: `base: process.env.VITE_BASE_PATH ?? '/pocket-fortress/'` (`'/pocket-fortress/'` for GitHub Pages and `vite preview`; `'./'` for Capacitor).
- **`public/.nojekyll`**: Required so GitHub Pages serves `_`-prefixed or static assets without Jekyll interference.
- **`manifest.webmanifest`**:
  - `"id": "/pocket-fortress/"`, `"start_url": "/pocket-fortress/"`, `"scope": "/pocket-fortress/"`
  - `"display": "standalone"`, `"orientation": "any"`
  - `"background_color": "#222034"`, `"theme_color": "#222034"` (DB32 Deep Slate Night)
  - Icons: `icon-192.png` (`purpose: "any"`), `icon-512.png` (`purpose: "any"`), `icon-512-maskable.png` (`purpose: "maskable"`).
- **Opaque Versioned Apple Icon**: `<link rel="apple-touch-icon" sizes="180x180" href="/pocket-fortress/icons/apple-touch-icon-180-v1.png">` (opaque pixels only—transparent pixels render solid black on iOS—with `-v1` filename versioning to bypass multi-week iOS icon caching).
- **Workbox Update Strategy**: **`registerType: 'prompt'`** (never `autoUpdate`!) displaying a `44×44 pt` `"Update available — Reload"` toast that flushes an autosave before reloading so players never lose an active colony session. Precache globs bundle the app shell, ES worker, sprite atlas, and `.wav`/`.mp3`/`.m4a` audio assets.

### 4.2 Cold-Start Viewport & Meta Tags (`index.html`)
- Required meta tags:
  ```html
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
  <meta name="apple-mobile-web-app-title" content="Pocket Fortress">
  ```
- Root container avoids bare `height: 100dvh` (standalone cold-start initialization bug) and `height: 100%` (cover collapse), combining `@media (display-mode: standalone) { height: 100vh; }` with JS `--app-height` (`window.innerHeight`) synchronization.

### 4.3 `AudioManager` (`src/audio/AudioManager.ts`)
- **Gesture Unlock**: Singleton `AudioContext`; `unlockFromGesture()` executes synchronously inside `pointerup`, `touchend`, and `keydown` listeners (never `touchstart` alone) until `ctx.state === 'running'`.
- **iOS `'interrupted'` Recovery**: `handleVisibilityChange()` + `ctx.onstatechange` handles Apple's non-standard `'interrupted'` state cleanly—**never** invoking `ctx.suspend()` while `ctx.state === 'interrupted'` (which throws in WebKit), and re-arming gesture resume upon returning to foreground.
- **Audio Format Policy**: Ships **`.wav` (16-bit PCM)** and **`.mp3` / `.m4a` (AAC-LC)** ONLY — **zero `.ogg`-only runtime assets** because iOS Safari `decodeAudioData()` rejects Ogg Vorbis. Gapless loops use `.wav` or trimmed `.m4a` to avoid `.mp3` encoder priming gaps.
- **Ring/Silent Switch**: Respects hardware Silent switch by default, pairing an explanatory audio hint in Settings with an optional `navigator.audioSession.type = 'playback'` toggle on iOS 16.4+.

### 4.4 `SaveStorageAdapter`, `.pfsave` & `HapticsAdapter` (`src/storage/`)
- **`SaveStorageAdapter` Interface**:
  `saveSlot(id, meta, bytes)`, `loadSlot(id)`, `listSlots()`, `deleteSlot(id)`, `exportPfSave(id)`, `importPfSave(bytes)`.
- **Web Implementation (`IndexedDbStorageAdapter`)**: Uses `idb`, calls `navigator.storage.persist()` on boot/save, and checks `navigator.storage.estimate()` to catch and surface `QuotaExceededError` gracefully.
- **`.pfsave` Portable Format**: `fflate`-deflated container holding a JSON header (format version, colony metadata, CRC32 checksum) + binary `WorldGrid` & `EntityTable` snapshot buffers. Mandatory bridge because iOS completely isolates Safari `IndexedDB` from Home Screen PWA `IndexedDB` after installation.
- **`HapticsAdapter`**: Clean no-op on Safari/web (no `Vibration` API on iOS Safari), swappable to `@capacitor/haptics` (`impact` / `selection`) for native App Store wrap.

### 4.5 Capacitor Native Wrap Guide (`base: './'`)
1. Build web bundle with relative paths: `VITE_BASE_PATH=./ pnpm build`.
2. Initialize Capacitor targeting `webDir: 'dist'` inside `capacitor.config.ts`.
3. Swap `SaveStorageAdapter` to **`CapacitorStorageAdapter`** backed by `@capacitor/filesystem` (`Directory.Data` / `Documents`), bypassing embedded `WKWebView`'s lower `15%` per-origin / `20%` overall disk quota and eviction risks.
4. Swap `HapticsAdapter` to **`@capacitor/haptics`** without modifying `SimEngine`, `PixiRenderer`, or `AppShell`.

---

## 5. Devbox Toolchain & M0.2 Verification Baseline

*(For M0.1b and M0.2 execution — no M0.2 configuration files are created in M0.1a.)*

- **Devbox Runtime**: `Node v22.23.5`, `pnpm 12.21.0`, `Git 2.56.1` (`git init -b main` required because `init.defaultBranch` is unset).
- **Pinned M0.2 Package Versions**:
  - **`@playwright/test@1.65.2`** (exact pin mandatory to match pre-installed `/opt/ms-playwright` `webkit-2388`, `chromium-1255`, `ffmpeg-1013` without browser mismatch).
  - `vite@8.4.6`, `vitest@5.1.2`, `pixi.js@8.24.0`, `typescript@7.1.2` *(fallback to `typescript@^5.8`/`6.x` if any ESLint/plugin edge case surfaces during M0.2)*, `vite-plugin-pwa@2.0.0`, `idb@8.0.4`, `fflate@0.8.4`.
- **Lighthouse 13 & PWA Verification Workaround**:
  - `lighthouse@13.9.1` / `@lhci/cli@0.18.0` **removed the `pwa` category** from `default-config.js` (supporting only `performance`, `accessibility`, `best-practices`, `seo`, `agentic-browsing`).
  - Therefore CI executes Lighthouse on `performance,accessibility,best-practices` (`CHROME_PATH=/usr/bin/google-chrome` locally) **paired with** Playwright WebKit tests (`serviceWorkers: 'allow'`) asserting `manifest.webmanifest`, `apple-touch-icon`, `navigator.serviceWorker.ready`, and `context.setOffline(true)` offline reload.
- **M0.1b Asset & Audio Script Environment**:
  - Because ImageMagick, `optipng`, `pngquant`, `sox`, and audio-enabled `ffmpeg` are absent on the devbox (`/opt/ms-playwright/ffmpeg-1013` excludes audio codecs), M0.1b scripts use **`python3` (`3.12.16`) + `Pillow 13.0.0`** (`NEAREST`, DB32 quantizer, opaque icons) and Python stdlib **`wave`** + direct `.wav`/`.mp3` CC packs (passing a browser `User-Agent` header when fetching from `kenney.nl`).
