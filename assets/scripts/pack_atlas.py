#!/usr/bin/env python3
"""
Pocket Fortress — Canonical 16x16 DB32 Texture Atlas & Manifest Packer.

Reads curated CC0 Kenney spritesheets from assets/raw/, applies nearest-color
DB32 palette quantization, composites ore/bedrock layers, generates Section C
procedural 16x16 sprites (air_void, stair_up_down, 3x3 workshops, badge_idle),
and outputs:
  - public/assets/tiles/atlas.png (128x128 RGBA PNG, <=2048x2048)
  - public/assets/tiles/atlas.json (PixiJS v8 JSON Hash Spritesheet)
  - assets/manifest.json (authoritative sprite ID, frame, category & license index)
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Callable

from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parents[2]
RAW_DIR = REPO_ROOT / "assets" / "raw"
OUT_ATLAS_PNG = REPO_ROOT / "public" / "assets" / "tiles" / "atlas.png"
OUT_ATLAS_JSON = REPO_ROOT / "public" / "assets" / "tiles" / "atlas.json"
OUT_MANIFEST = REPO_ROOT / "assets" / "manifest.json"

TILE_SIZE = 16

DB32_HEXES: list[str] = [
    "#000000", "#222034", "#323c39", "#3f3f74",
    "#45283c", "#595652", "#696a6a", "#847e87",
    "#9badb7", "#ffffff", "#cbdbfc", "#fbf236",
    "#d9a066", "#df7126", "#6abe30", "#37946e",
    "#4b692f", "#99e550", "#5b6ee1", "#639bff",
    "#5fcde4", "#306082", "#ac3232", "#d95763",
    "#76428a", "#8f563b", "#663931", "#524b24",
    "#8a6f30", "#8f974a", "#eec39a", "#d77bba",
]


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))


DB32_RGB: list[tuple[int, int, int]] = [hex_to_rgb(h) for h in DB32_HEXES]
DB32_SET: set[tuple[int, int, int]] = set(DB32_RGB)
C = {h: hex_to_rgb(h) for h in DB32_HEXES}


def nearest_db32(rgb: tuple[int, int, int]) -> tuple[int, int, int]:
    r, g, b = rgb
    best = DB32_RGB[0]
    best_dist = 1 << 30
    for pr, pg, pb in DB32_RGB:
        d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2
        if d < best_dist:
            best_dist = d
            best = (pr, pg, pb)
    return best


def quantize_db32(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    out = Image.new("RGBA", rgba.size, (0, 0, 0, 0))
    src_px = rgba.load()
    dst_px = out.load()
    w, h = rgba.size
    cache: dict[tuple[int, int, int], tuple[int, int, int]] = {}
    for y in range(h):
        for x in range(w):
            r, g, b, a = src_px[x, y]
            if a < 128:
                dst_px[x, y] = (0, 0, 0, 0)
            else:
                rgb = (r, g, b)
                q = cache.get(rgb)
                if q is None:
                    q = nearest_db32(rgb)
                    cache[rgb] = q
                dst_px[x, y] = (q[0], q[1], q[2], 255)
    return out


def crop_tile(sheet: Image.Image, col: int, row: int, stride: int) -> Image.Image:
    x = col * stride
    y = row * stride
    tile = sheet.crop((x, y, x + TILE_SIZE, y + TILE_SIZE)).convert("RGBA")
    assert tile.size == (TILE_SIZE, TILE_SIZE)
    return tile


def recolor_bright(img: Image.Image, target_hex: str, accent_hex: str | None = None) -> Image.Image:
    rgba = img.convert("RGBA")
    out = Image.new("RGBA", rgba.size, (0, 0, 0, 0))
    src_px = rgba.load()
    dst_px = out.load()
    target = C[target_hex]
    accent = C[accent_hex] if accent_hex else target
    for y in range(rgba.height):
        for x in range(rgba.width):
            r, g, b, a = src_px[x, y]
            if a < 128:
                dst_px[x, y] = (0, 0, 0, 0)
            else:
                lum = (r + g + b) / 3.0
                col = target if lum >= 180 else accent
                dst_px[x, y] = (col[0], col[1], col[2], 255)
    return out


def make_solid_tile(hex_color: str) -> Image.Image:
    rgb = C[hex_color]
    return Image.new("RGBA", (TILE_SIZE, TILE_SIZE), (rgb[0], rgb[1], rgb[2], 255))


def draw_pixels(img: Image.Image, coords: list[tuple[int, int]], hex_color: str) -> None:
    rgb = C[hex_color]
    px = img.load()
    for x, y in coords:
        if 0 <= x < TILE_SIZE and 0 <= y < TILE_SIZE:
            px[x, y] = (rgb[0], rgb[1], rgb[2], 255)


def make_air_void() -> Image.Image:
    return Image.new("RGBA", (TILE_SIZE, TILE_SIZE), (0, 0, 0, 0))


def make_stair_up_down() -> Image.Image:
    img = make_solid_tile("#323c39")
    d = ImageDraw.Draw(img)
    # Stone steps background
    for i in range(4):
        y0 = i * 4
        col = "#696a6a" if i % 2 == 0 else "#847e87"
        d.rectangle([2, y0 + 1, 13, y0 + 3], fill=(*C[col], 255))
        d.line([2, y0 + 3, 13, y0 + 3], fill=(*C["#595652"], 255))
    # Up-left Bright Gold micro-chevron
    draw_pixels(img, [(4, 2), (3, 3), (5, 3), (2, 4), (6, 4), (4, 3), (4, 4), (4, 5)], "#fbf236")
    # Down-right Ice Cyan micro-chevron
    draw_pixels(img, [(11, 13), (10, 12), (12, 12), (9, 11), (13, 11), (11, 10), (11, 11), (11, 12)], "#5fcde4")
    return img


def make_woodwright_tile(idx: int) -> Image.Image:
    # 3x3 row-major workshop tiles (0..8)
    # 0..5 = timber plank base (#8f563b / #663931), 6..8 = passable front floor with sawdust (#eec39a)
    if idx >= 6:
        img = make_solid_tile("#524b24")
        d = ImageDraw.Draw(img)
        for y in range(0, 16, 4):
            d.line([0, y, 15, y], fill=(*C["#663931"], 255))
        # Sawdust flecks
        flecks = [(2, 3), (5, 7), (10, 4), (13, 11), (7, 13), (3, 12)]
        if idx == 7:
            flecks += [(8, 6), (9, 7), (6, 9), (11, 8)]
        draw_pixels(img, flecks, "#eec39a")
        return img

    img = make_solid_tile("#8f563b")
    d = ImageDraw.Draw(img)
    # Plank seams
    for y in (0, 5, 10, 15):
        d.line([0, y, 15, y], fill=(*C["#663931"], 255))
    d.rectangle([0, 0, 15, 15], outline=(*C["#45283c"], 255))

    if idx == 0:
        # NW corner post
        d.rectangle([2, 2, 7, 7], fill=(*C["#663931"], 255), outline=(*C["#d9a066"], 255))
    elif idx == 1:
        # Sawbuck
        d.line([3, 3, 12, 12], fill=(*C["#d9a066"], 255), width=2)
        d.line([12, 3, 3, 12], fill=(*C["#d9a066"], 255), width=2)
        d.line([2, 7, 13, 7], fill=(*C["#9badb7"], 255))
    elif idx == 2:
        # NE corner post
        d.rectangle([8, 2, 13, 7], fill=(*C["#663931"], 255), outline=(*C["#d9a066"], 255))
    elif idx == 3:
        # Log stack
        for ry in (3, 8):
            d.rectangle([2, ry, 13, ry + 3], fill=(*C["#663931"], 255))
            d.rectangle([3, ry + 1, 12, ry + 2], fill=(*C["#d9a066"], 255))
    elif idx == 4:
        # Center workbench + chisel
        d.rectangle([2, 4, 13, 12], fill=(*C["#d9a066"], 255), outline=(*C["#663931"], 255))
        d.line([5, 6, 11, 10], fill=(*C["#9badb7"], 255))
        d.point([4, 5], fill=(*C["#cbdbfc"], 255))
    elif idx == 5:
        # Plank stack
        for ry in (3, 7, 11):
            d.rectangle([2, ry, 13, ry + 2], fill=(*C["#eec39a"], 255), outline=(*C["#8f563b"], 255))
    return img


def make_stonecutter_tile(idx: int) -> Image.Image:
    # 3x3 row-major workshop tiles (0..8)
    # 0..5 = dressed stone base (#696a6a / #595652), 6..8 = passable front floor with stone chips (#cbdbfc)
    if idx >= 6:
        img = make_solid_tile("#595652")
        d = ImageDraw.Draw(img)
        for y in (0, 8):
            d.line([0, y, 15, y], fill=(*C["#323c39"], 255))
        chips = [(3, 4), (7, 11), (12, 5), (5, 13), (10, 9)]
        if idx == 7:
            chips += [(8, 4), (9, 6), (6, 8)]
        draw_pixels(img, chips, "#cbdbfc")
        return img

    img = make_solid_tile("#696a6a")
    d = ImageDraw.Draw(img)
    d.line([0, 8, 15, 8], fill=(*C["#595652"], 255))
    d.line([8, 0, 8, 8], fill=(*C["#595652"], 255))
    d.rectangle([0, 0, 15, 15], outline=(*C["#323c39"], 255))

    if idx == 0:
        # NW corner pillar
        d.rectangle([2, 2, 7, 7], fill=(*C["#847e87"], 255), outline=(*C["#323c39"], 255))
    elif idx == 1:
        # Chisel rack
        d.rectangle([2, 3, 13, 5], fill=(*C["#8f563b"], 255))
        for cx in (4, 8, 11):
            d.line([cx, 5, cx, 12], fill=(*C["#9badb7"], 255))
            d.point([cx, 12], fill=(*C["#cbdbfc"], 255))
    elif idx == 2:
        # NE corner pillar
        d.rectangle([8, 2, 13, 7], fill=(*C["#847e87"], 255), outline=(*C["#323c39"], 255))
    elif idx == 3:
        # Rough boulder
        d.polygon([(3, 11), (4, 5), (9, 3), (13, 6), (12, 12), (5, 13)], fill=(*C["#847e87"], 255), outline=(*C["#323c39"], 255))
    elif idx == 4:
        # Center carving block + mallet
        d.rectangle([3, 4, 12, 12], fill=(*C["#9badb7"], 255), outline=(*C["#595652"], 255))
        d.rectangle([5, 6, 9, 8], fill=(*C["#d9a066"], 255))
        d.line([7, 8, 11, 11], fill=(*C["#8f563b"], 255))
    elif idx == 5:
        # Cut ashlar blocks
        d.rectangle([2, 3, 7, 7], fill=(*C["#9badb7"], 255), outline=(*C["#323c39"], 255))
        d.rectangle([8, 5, 13, 9], fill=(*C["#847e87"], 255), outline=(*C["#323c39"], 255))
        d.rectangle([3, 9, 9, 13], fill=(*C["#9badb7"], 255), outline=(*C["#323c39"], 255))
    return img


def make_badge_idle() -> Image.Image:
    # Crisp Zzz idle badge (#cbdbfc fill with #222034 1px outline)
    img = make_air_void()
    fill_px = [
        # Big Z (top-left)
        (2, 2), (3, 2), (4, 2), (5, 2),
        (5, 3), (4, 4), (3, 5),
        (2, 6), (3, 6), (4, 6), (5, 6),
        # Mid z
        (7, 6), (8, 6), (9, 6),
        (9, 7), (8, 8),
        (7, 9), (8, 9), (9, 9),
        # Small z (bottom-right)
        (11, 10), (12, 10), (13, 10),
        (12, 11),
        (11, 12), (12, 12), (13, 12),
    ]
    fill_set = set(fill_px)
    outline_set: set[tuple[int, int]] = set()
    for x, y in fill_set:
        for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            nx, ny = x + dx, y + dy
            if (nx, ny) not in fill_set and 0 <= nx < TILE_SIZE and 0 <= ny < TILE_SIZE:
                outline_set.add((nx, ny))
    draw_pixels(img, list(outline_set), "#222034")
    draw_pixels(img, fill_px, "#cbdbfc")
    return img


def build_sprites() -> list[tuple[str, str, str, str, Image.Image]]:
    rpg = Image.open(RAW_DIR / "kenney_roguelike_rpg" / "roguelikeSheet_transparent.png").convert("RGBA")
    caves = Image.open(RAW_DIR / "kenney_roguelike_caves" / "roguelikeDungeon_transparent.png").convert("RGBA")
    town = Image.open(RAW_DIR / "kenney_tiny_town" / "tilemap_packed.png").convert("RGBA")
    dungeon = Image.open(RAW_DIR / "kenney_tiny_dungeon" / "tilemap_packed.png").convert("RGBA")

    granite_wall_raw = crop_tile(caves, 10, 0, 17)
    bedrock_base = make_solid_tile("#222034")

    def kenney_rpg(col: int, row: int) -> Image.Image:
        return quantize_db32(crop_tile(rpg, col, row, 17))

    def kenney_caves(col: int, row: int) -> Image.Image:
        return quantize_db32(crop_tile(caves, col, row, 17))

    def kenney_caves_over_granite(col: int, row: int) -> Image.Image:
        comp = Image.alpha_composite(granite_wall_raw, crop_tile(caves, col, row, 17))
        return quantize_db32(comp)

    def kenney_town(col: int, row: int) -> Image.Image:
        return quantize_db32(crop_tile(town, col, row, 16))

    def kenney_dungeon(col: int, row: int) -> Image.Image:
        return quantize_db32(crop_tile(dungeon, col, row, 16))

    SRC_RPG = "kenney/roguelike-rpg-pack (roguelikeSheet_transparent.png)"
    SRC_CAVES = "kenney/roguelike-caves-dungeons (roguelikeDungeon_transparent.png)"
    SRC_TOWN = "kenney/tiny-town (tilemap_packed.png)"
    SRC_DUNGEON = "kenney/tiny-dungeon (tilemap_packed.png)"
    SRC_PROC = "pocket-fortress/assets/scripts/pack_atlas.py (procedural DB32)"

    LIC_CC0 = "CC0 1.0"
    LIC_PROC = "Project Original (MIT/CC0)"

    specs: list[tuple[str, str, str, str, Callable[[], Image.Image]]] = [
        # Terrain / Geology (15)
        ("air_void", "terrain", SRC_PROC, LIC_PROC, make_air_void),
        ("soil_loam", "terrain", SRC_RPG, LIC_CC0, lambda: kenney_rpg(6, 0)),
        ("soil_silt", "terrain", SRC_RPG, LIC_CC0, lambda: kenney_rpg(7, 0)),
        ("grass_surface", "terrain", SRC_RPG, LIC_CC0, lambda: kenney_rpg(5, 0)),
        ("river_ford", "terrain", SRC_RPG, LIC_CC0, lambda: kenney_rpg(1, 0)),
        ("river_deep", "terrain", SRC_RPG, LIC_CC0, lambda: kenney_rpg(0, 0)),
        ("stone_wall_sedimentary", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves(8, 0)),
        ("stone_floor_sedimentary", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves(16, 10)),
        ("stone_wall_granite", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves(10, 0)),
        ("stone_floor_granite", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves(17, 10)),
        ("ore_copper", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves_over_granite(14, 13)),
        ("ore_iron", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves_over_granite(10, 10)),
        ("ore_gold", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves_over_granite(11, 12)),
        ("gem_cluster", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves_over_granite(10, 12)),
        ("bedrock", "terrain", SRC_CAVES, LIC_CC0, lambda: quantize_db32(Image.alpha_composite(bedrock_base, crop_tile(caves, 14, 10, 17)))),

        # Verticality / Structure (7)
        ("ramp_up", "structure", SRC_RPG, LIC_CC0, lambda: kenney_rpg(13, 17)),
        ("stair_up", "structure", SRC_CAVES, LIC_CC0, lambda: kenney_caves(16, 1)),
        ("stair_down", "structure", SRC_CAVES, LIC_CC0, lambda: kenney_caves(20, 1)),
        ("stair_up_down", "structure", SRC_PROC, LIC_PROC, make_stair_up_down),
        ("wall_constructed", "structure", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(4, 2)),
        ("floor_constructed", "structure", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(0, 3)),
        ("door_wood", "structure", SRC_TOWN, LIC_CC0, lambda: kenney_town(1, 7)),

        # Flora (5)
        ("tree_oak_trunk", "flora", SRC_RPG, LIC_CC0, lambda: kenney_rpg(27, 9)),
        ("tree_oak_canopy", "flora", SRC_TOWN, LIC_CC0, lambda: kenney_town(4, 1)),
        ("tree_pine_trunk", "flora", SRC_RPG, LIC_CC0, lambda: kenney_rpg(27, 10)),
        ("tree_pine_canopy", "flora", SRC_TOWN, LIC_CC0, lambda: kenney_town(4, 0)),
        ("shrub_berry", "flora", SRC_RPG, LIC_CC0, lambda: kenney_rpg(23, 9)),
    ]

    # Workshops (18)
    for i in range(9):
        specs.append((f"workshop_woodwright_{i}", "workshop", SRC_PROC, LIC_PROC, lambda idx=i: make_woodwright_tile(idx)))
    for i in range(9):
        specs.append((f"workshop_stonecutter_{i}", "workshop", SRC_PROC, LIC_PROC, lambda idx=i: make_stonecutter_tile(idx)))

    # Furniture / Stockpiles (7)
    specs.extend([
        ("furniture_cask", "furniture", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(10, 6)),
        ("furniture_crate", "furniture", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(3, 5)),
        ("furniture_bunk", "furniture", SRC_RPG, LIC_CC0, lambda: kenney_rpg(21, 5)),
        ("furniture_table", "furniture", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(0, 6)),
        ("stockpile_wood", "stockpile", SRC_RPG, LIC_CC0, lambda: kenney_rpg(53, 19)),
        ("stockpile_stone", "stockpile", SRC_CAVES, LIC_CC0, lambda: kenney_caves(13, 16)),
        ("stockpile_food", "stockpile", SRC_RPG, LIC_CC0, lambda: kenney_rpg(54, 15)),
    ])

    # Entities & Overlays (7)
    specs.extend([
        ("settler_miner", "entity", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(1, 7)),
        ("settler_woodwright", "entity", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(2, 7)),
        ("settler_stonecutter", "entity", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(3, 7)),
        ("designation_dig", "overlay", SRC_DUNGEON, LIC_CC0, lambda: recolor_bright(crop_tile(dungeon, 2, 5, 16), "#fbf236")),
        ("cursor_select", "overlay", SRC_DUNGEON, LIC_CC0, lambda: recolor_bright(crop_tile(dungeon, 0, 5, 16), "#fbf236", "#5fcde4")),
        ("badge_pick", "overlay", SRC_TOWN, LIC_CC0, lambda: kenney_town(7, 9)),
        ("badge_idle", "overlay", SRC_PROC, LIC_PROC, make_badge_idle),
    ])

    return [(k, cat, src, lic, fn()) for k, cat, src, lic, fn in specs]


def main() -> None:
    sprites = build_sprites()
    assert len(sprites) == 59, f"Expected 59 sprites, got {len(sprites)}"

    cols = 8
    rows = (len(sprites) + cols - 1) // cols  # 8 rows -> 128x128
    atlas_w = cols * TILE_SIZE
    atlas_h = rows * TILE_SIZE
    assert atlas_w <= 2048 and atlas_h <= 2048

    atlas_img = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    manifest_sprites: dict[str, dict] = {}

    for idx, (key, category, source, license_name, tile_img) in enumerate(sprites):
        tile_img = tile_img.convert("RGBA")
        assert tile_img.size == (TILE_SIZE, TILE_SIZE), f"{key} bad size {tile_img.size}"
        # Verify strict DB32 + clean alpha
        px = tile_img.load()
        for ty in range(TILE_SIZE):
            for tx in range(TILE_SIZE):
                r, g, b, a = px[tx, ty]
                if a == 0:
                    assert (r, g, b, a) == (0, 0, 0, 0), f"{key} non-zero RGB at transparent pixel"
                else:
                    assert a == 255, f"{key} non-binary alpha {a}"
                    assert (r, g, b) in DB32_SET, f"{key} non-DB32 color {(r, g, b)}"

        gx = (idx % cols) * TILE_SIZE
        gy = (idx // cols) * TILE_SIZE
        atlas_img.paste(tile_img, (gx, gy))

        frame_rect = {"x": gx, "y": gy, "w": TILE_SIZE, "h": TILE_SIZE}
        frames[key] = {
            "frame": frame_rect,
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": TILE_SIZE, "h": TILE_SIZE},
            "sourceSize": {"w": TILE_SIZE, "h": TILE_SIZE},
        }
        manifest_sprites[key] = {
            "id": idx,
            "category": category,
            "frame": frame_rect,
            "source": source,
            "license": license_name,
        }

    OUT_ATLAS_PNG.parent.mkdir(parents=True, exist_ok=True)
    atlas_img.save(OUT_ATLAS_PNG, format="PNG", optimize=True)

    atlas_json = {
        "frames": frames,
        "meta": {
            "app": "pocket-fortress/assets/scripts/pack_atlas.py",
            "version": "1.0",
            "image": "atlas.png",
            "format": "RGBA8888",
            "size": {"w": atlas_w, "h": atlas_h},
            "scale": "1",
        },
    }
    OUT_ATLAS_JSON.write_text(json.dumps(atlas_json, indent=2) + "\n", encoding="utf-8")

    manifest = {
        "version": 1,
        "tileSize": TILE_SIZE,
        "palette": "DB32",
        "paletteHexes": DB32_HEXES,
        "atlas": {
            "image": "public/assets/tiles/atlas.png",
            "json": "public/assets/tiles/atlas.json",
            "width": atlas_w,
            "height": atlas_h,
        },
        "sprites": manifest_sprites,
    }
    OUT_MANIFEST.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    print(f"Packed {len(sprites)} sprites into {atlas_w}x{atlas_h} atlas -> {OUT_ATLAS_PNG}")


if __name__ == "__main__":
    main()
