#!/usr/bin/env python3
"""
Pocket Fortress — Canonical 16x16 DB32 Texture Atlas & Manifest Packer (256x256).

Reads curated CC0 Kenney spritesheets from assets/raw/, applies nearest-color
DB32 palette quantization, composites ore/gem/bedrock layers, generates Section C
procedural 16x16 sprites (tile variants, ores, gems, biome trees, all 8 3x3
workshops, furniture, traps, 4-stage crops, badges), and outputs:
  - public/assets/tiles/atlas.png (256x256 RGBA PNG, 16x16 grid, <=2048x2048)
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
    for i in range(4):
        y0 = i * 4
        col = "#696a6a" if i % 2 == 0 else "#847e87"
        d.rectangle([2, y0 + 1, 13, y0 + 3], fill=(*C[col], 255))
        d.line([2, y0 + 3, 13, y0 + 3], fill=(*C["#595652"], 255))
    draw_pixels(img, [(4, 2), (3, 3), (5, 3), (2, 4), (6, 4), (4, 3), (4, 4), (4, 5)], "#fbf236")
    draw_pixels(img, [(11, 13), (10, 12), (12, 12), (9, 11), (13, 11), (11, 10), (11, 11), (11, 12)], "#5fcde4")
    return img


def make_woodwright_tile(idx: int) -> Image.Image:
    if idx >= 6:
        img = make_solid_tile("#524b24")
        d = ImageDraw.Draw(img)
        for y in range(0, 16, 4):
            d.line([0, y, 15, y], fill=(*C["#663931"], 255))
        flecks = [(2, 3), (5, 7), (10, 4), (13, 11), (7, 13), (3, 12)]
        if idx == 7:
            flecks += [(8, 6), (9, 7), (6, 9), (11, 8)]
        draw_pixels(img, flecks, "#eec39a")
        return img

    img = make_solid_tile("#8f563b")
    d = ImageDraw.Draw(img)
    for y in (0, 5, 10, 15):
        d.line([0, y, 15, y], fill=(*C["#663931"], 255))
    d.rectangle([0, 0, 15, 15], outline=(*C["#45283c"], 255))

    if idx == 0:
        d.rectangle([2, 2, 7, 7], fill=(*C["#663931"], 255), outline=(*C["#d9a066"], 255))
    elif idx == 1:
        d.line([3, 3, 12, 12], fill=(*C["#d9a066"], 255), width=2)
        d.line([12, 3, 3, 12], fill=(*C["#d9a066"], 255), width=2)
        d.line([2, 7, 13, 7], fill=(*C["#9badb7"], 255))
    elif idx == 2:
        d.rectangle([8, 2, 13, 7], fill=(*C["#663931"], 255), outline=(*C["#d9a066"], 255))
    elif idx == 3:
        for ry in (3, 8):
            d.rectangle([2, ry, 13, ry + 3], fill=(*C["#663931"], 255))
            d.rectangle([3, ry + 1, 12, ry + 2], fill=(*C["#d9a066"], 255))
    elif idx == 4:
        d.rectangle([2, 4, 13, 12], fill=(*C["#d9a066"], 255), outline=(*C["#663931"], 255))
        d.line([5, 6, 11, 10], fill=(*C["#9badb7"], 255))
        d.point([4, 5], fill=(*C["#cbdbfc"], 255))
    elif idx == 5:
        for ry in (3, 7, 11):
            d.rectangle([2, ry, 13, ry + 2], fill=(*C["#eec39a"], 255), outline=(*C["#8f563b"], 255))
    return img


def make_stonecutter_tile(idx: int) -> Image.Image:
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
        d.rectangle([2, 2, 7, 7], fill=(*C["#847e87"], 255), outline=(*C["#323c39"], 255))
    elif idx == 1:
        d.rectangle([2, 3, 13, 5], fill=(*C["#8f563b"], 255))
        for cx in (4, 8, 11):
            d.line([cx, 5, cx, 12], fill=(*C["#9badb7"], 255))
            d.point([cx, 12], fill=(*C["#cbdbfc"], 255))
    elif idx == 2:
        d.rectangle([8, 2, 13, 7], fill=(*C["#847e87"], 255), outline=(*C["#323c39"], 255))
    elif idx == 3:
        d.polygon([(3, 11), (4, 5), (9, 3), (13, 6), (12, 12), (5, 13)], fill=(*C["#847e87"], 255), outline=(*C["#323c39"], 255))
    elif idx == 4:
        d.rectangle([3, 4, 12, 12], fill=(*C["#9badb7"], 255), outline=(*C["#595652"], 255))
        d.rectangle([5, 6, 9, 8], fill=(*C["#d9a066"], 255))
        d.line([7, 8, 11, 11], fill=(*C["#8f563b"], 255))
    elif idx == 5:
        d.rectangle([2, 3, 7, 7], fill=(*C["#9badb7"], 255), outline=(*C["#323c39"], 255))
        d.rectangle([8, 5, 13, 9], fill=(*C["#847e87"], 255), outline=(*C["#323c39"], 255))
        d.rectangle([3, 9, 9, 13], fill=(*C["#9badb7"], 255), outline=(*C["#323c39"], 255))
    return img


def make_badge_idle() -> Image.Image:
    img = make_air_void()
    fill_px = [
        (2, 2), (3, 2), (4, 2), (5, 2),
        (5, 3), (4, 4), (3, 5),
        (2, 6), (3, 6), (4, 6), (5, 6),
        (7, 6), (8, 6), (9, 6),
        (9, 7), (8, 8),
        (7, 9), (8, 9), (9, 9),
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


# ---------------------------------------------------------------------------
# M6 Tile Variants & Stone Details
# ---------------------------------------------------------------------------

def make_grass_variant(base: Image.Image, variant: int) -> Image.Image:
    img = base.copy()
    if variant == 1:
        draw_pixels(img, [(3, 4), (3, 3), (4, 4), (11, 10), (11, 9), (12, 10)], "#99e550")
        draw_pixels(img, [(7, 12), (8, 12)], "#4b692f")
    elif variant == 2:
        draw_pixels(img, [(2, 11), (3, 10), (12, 3), (13, 4), (6, 6)], "#4b692f")
        draw_pixels(img, [(9, 5), (10, 5), (9, 6)], "#8f974a")
    elif variant == 3:
        draw_pixels(img, [(4, 8), (11, 4), (7, 13)], "#fbf236")
        draw_pixels(img, [(5, 8), (11, 5), (7, 12)], "#99e550")
    return img


def make_soil_variant(base: Image.Image, variant: int, dark_hex: str, light_hex: str) -> Image.Image:
    img = base.copy()
    if variant == 1:
        draw_pixels(img, [(3, 5), (4, 5), (11, 11), (8, 3)], dark_hex)
        draw_pixels(img, [(6, 9), (12, 4)], light_hex)
    elif variant == 2:
        draw_pixels(img, [(2, 12), (10, 7), (13, 13), (5, 2)], dark_hex)
        draw_pixels(img, [(3, 11), (10, 6), (7, 10)], light_hex)
    return img


def make_stone_floor_variant(base: Image.Image, variant: int, dark_hex: str, light_hex: str) -> Image.Image:
    img = base.copy()
    if variant == 1:
        draw_pixels(img, [(3, 3), (4, 4), (5, 4), (11, 12), (12, 12)], dark_hex)
        draw_pixels(img, [(9, 5), (2, 10)], light_hex)
    elif variant == 2:
        draw_pixels(img, [(10, 3), (11, 4), (11, 5), (4, 11), (5, 12)], dark_hex)
        draw_pixels(img, [(6, 7), (13, 9)], light_hex)
    elif variant == 3:
        draw_pixels(img, [(2, 6), (3, 7), (8, 13), (9, 13), (13, 4)], dark_hex)
        draw_pixels(img, [(5, 3), (10, 10), (14, 4)], light_hex)
    return img


def make_stone_wall_variant(base: Image.Image, variant: int, dark_hex: str, light_hex: str) -> Image.Image:
    img = base.copy()
    d = ImageDraw.Draw(img)
    if variant == 1:
        d.line([2, 5, 6, 7], fill=(*C[dark_hex], 255))
        d.line([9, 11, 13, 10], fill=(*C[dark_hex], 255))
        draw_pixels(img, [(3, 4), (10, 10), (12, 3)], light_hex)
    elif variant == 2:
        d.line([10, 2, 12, 6], fill=(*C[dark_hex], 255))
        d.line([3, 10, 7, 13], fill=(*C[dark_hex], 255))
        draw_pixels(img, [(5, 3), (9, 8), (4, 9)], light_hex)
    return img


def make_stone_smoothed() -> Image.Image:
    img = make_solid_tile("#696a6a")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=(*C["#595652"], 255))
    d.line([1, 1, 14, 1], fill=(*C["#847e87"], 255))
    d.line([1, 1, 1, 14], fill=(*C["#847e87"], 255))
    d.line([1, 8, 14, 8], fill=(*C["#595652"], 255))
    d.line([8, 1, 8, 7], fill=(*C["#595652"], 255))
    d.line([4, 9, 4, 14], fill=(*C["#595652"], 255))
    draw_pixels(img, [(2, 2), (10, 10)], "#9badb7")
    return img


def make_stone_engraved() -> Image.Image:
    img = make_stone_smoothed()
    # Geometric fortress glyph border + center diamond
    glyph = [
        (4, 3), (5, 3), (10, 3), (11, 3),
        (3, 4), (12, 4),
        (7, 5), (8, 5),
        (6, 6), (9, 6),
        (5, 7), (10, 7),
        (5, 8), (10, 8),
        (6, 9), (9, 9),
        (7, 10), (8, 10),
        (3, 11), (12, 11),
        (4, 12), (5, 12), (10, 12), (11, 12),
    ]
    draw_pixels(img, glyph, "#cbdbfc")
    draw_pixels(img, [(7, 7), (8, 7), (7, 8), (8, 8)], "#5fcde4")
    return img


def make_carved_slit() -> Image.Image:
    img = make_solid_tile("#595652")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=(*C["#323c39"], 255))
    d.rectangle([2, 2, 13, 13], fill=(*C["#696a6a"], 255), outline=(*C["#847e87"], 255))
    # Cross-slit embrasure
    d.rectangle([6, 2, 9, 13], fill=(*C["#222034"], 255))
    d.rectangle([4, 6, 11, 8], fill=(*C["#222034"], 255))
    draw_pixels(img, [(5, 3), (10, 3), (5, 12), (10, 12)], "#323c39")
    return img


# ---------------------------------------------------------------------------
# v1.5 Cavern Flora, Crystals, Obsidian, Pools, Reliefs & Cavern Creatures
# ---------------------------------------------------------------------------

def make_cavern_moss(variant: int = 0) -> Image.Image:
    img = make_solid_tile("#323c39")
    # Organic moss patches in DB32 teal/forest/lime
    patches = [
        (1, 2), (2, 2), (3, 2), (2, 3), (3, 3),
        (10, 1), (11, 1), (12, 1), (11, 2), (12, 2),
        (5, 7), (6, 7), (7, 7), (6, 8), (7, 8), (8, 8),
        (12, 10), (13, 10), (14, 10), (13, 11), (12, 11),
        (2, 12), (3, 12), (4, 12), (3, 13), (4, 13),
    ]
    if variant == 1:
        patches = [(15 - x, y) for (x, y) in patches]
    draw_pixels(img, patches, "#4b692f")
    tufts = [(2, 2), (11, 2), (6, 7), (13, 11), (3, 12)]
    if variant == 1:
        tufts = [(15 - x, y) for (x, y) in tufts]
    draw_pixels(img, tufts, "#37946e")
    dew = [(3, 2), (7, 8), (12, 10)] if variant == 0 else [(4, 3), (9, 7), (13, 12)]
    draw_pixels(img, dew, "#5fcde4")
    return img


def make_lantern_cap() -> Image.Image:
    img = make_solid_tile("#323c39")
    d = ImageDraw.Draw(img)
    # Shadowed cavern floor base
    draw_pixels(img, [(2, 13), (3, 14), (12, 13), (13, 12), (4, 14), (11, 14)], "#222034")
    # Stem
    d.rectangle([7, 8, 8, 13], fill=(*C["#306082"], 255))
    draw_pixels(img, [(7, 9), (7, 11)], "#9badb7")
    # Glowing cyan dome cap
    d.rectangle([4, 4, 11, 7], fill=(*C["#306082"], 255))
    d.rectangle([5, 3, 10, 6], fill=(*C["#5fcde4"], 255))
    draw_pixels(img, [(6, 2), (7, 2), (8, 2), (9, 2)], "#5fcde4")
    draw_pixels(img, [(6, 3), (7, 3), (9, 4)], "#cbdbfc")
    draw_pixels(img, [(7, 4), (10, 5)], "#ffffff")
    # Small side cap
    d.rectangle([2, 10, 4, 11], fill=(*C["#5fcde4"], 255))
    draw_pixels(img, [(3, 12), (3, 9)], "#306082")
    return img


def make_spore_stalk() -> Image.Image:
    img = make_solid_tile("#323c39")
    d = ImageDraw.Draw(img)
    draw_pixels(img, [(3, 14), (12, 14), (5, 13), (10, 13)], "#222034")
    # Tall segmented fungal stalk
    d.rectangle([7, 5, 8, 13], fill=(*C["#45283c"], 255))
    draw_pixels(img, [(7, 6), (7, 9), (7, 12)], "#76428a")
    # Spore pods & tendrils
    d.rectangle([5, 2, 10, 4], fill=(*C["#76428a"], 255))
    draw_pixels(img, [(6, 2), (8, 3), (9, 2)], "#d77bba")
    d.rectangle([3, 6, 5, 8], fill=(*C["#76428a"], 255))
    draw_pixels(img, [(4, 6), (11, 8), (12, 7)], "#5fcde4")
    draw_pixels(img, [(4, 3), (11, 4), (12, 10)], "#d77bba")
    return img


def make_glow_crystal() -> Image.Image:
    img = make_solid_tile("#222034")
    d = ImageDraw.Draw(img)
    # Dark rock base
    d.polygon([(1, 15), (3, 11), (12, 11), (14, 15)], fill=(*C["#323c39"], 255))
    # Main central crystal spire
    d.polygon([(6, 13), (6, 4), (8, 1), (10, 4), (10, 13)], fill=(*C["#306082"], 255))
    d.polygon([(7, 12), (7, 4), (8, 2), (9, 5), (9, 12)], fill=(*C["#639bff"], 255))
    draw_pixels(img, [(8, 3), (8, 4), (8, 5), (7, 6), (7, 7)], "#5fcde4")
    draw_pixels(img, [(8, 2), (8, 6)], "#ffffff")
    # Left & right smaller shards
    d.polygon([(3, 13), (2, 7), (4, 5), (5, 8), (5, 13)], fill=(*C["#5fcde4"], 255))
    d.polygon([(11, 13), (11, 7), (13, 5), (14, 8), (13, 13)], fill=(*C["#5fcde4"], 255))
    draw_pixels(img, [(3, 7), (13, 6)], "#cbdbfc")
    return img


def make_obsidian_glass() -> Image.Image:
    img = make_solid_tile("#000000")
    d = ImageDraw.Draw(img)
    # Deep volcanic glass facets
    d.polygon([(0, 15), (3, 6), (7, 2), (11, 5), (15, 15)], fill=(*C["#222034"], 255))
    d.polygon([(4, 14), (7, 3), (10, 7), (8, 14)], fill=(*C["#3f3f74"], 255))
    # Sharp specular edge highlights
    d.line([7, 2, 4, 8], fill=(*C["#9badb7"], 255))
    d.line([11, 5, 13, 11], fill=(*C["#595652"], 255))
    draw_pixels(img, [(7, 2), (6, 4), (5, 6), (11, 5)], "#cbdbfc")
    return img


def make_cavern_pool() -> Image.Image:
    img = make_solid_tile("#222034")
    d = ImageDraw.Draw(img)
    d.rectangle([1, 1, 14, 14], fill=(*C["#306082"], 255))
    d.rectangle([2, 2, 13, 13], fill=(*C["#306082"], 255))
    # Subtle water ripples
    d.line([3, 4, 7, 4], fill=(*C["#5fcde4"], 255))
    d.line([8, 8, 12, 8], fill=(*C["#5fcde4"], 255))
    d.line([4, 11, 8, 11], fill=(*C["#37946e"], 255))
    draw_pixels(img, [(4, 4), (10, 8), (6, 6)], "#cbdbfc")
    return img


def make_cavern_stalagmite() -> Image.Image:
    img = make_solid_tile("#323c39")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=(*C["#222034"], 255))
    # Tapered rocky spire
    d.polygon([(2, 14), (5, 5), (8, 2), (11, 6), (13, 14)], fill=(*C["#595652"], 255))
    d.polygon([(4, 14), (6, 6), (8, 3), (9, 8), (8, 14)], fill=(*C["#696a6a"], 255))
    d.line([8, 2, 6, 7], fill=(*C["#847e87"], 255))
    draw_pixels(img, [(8, 2), (7, 4), (6, 6)], "#9badb7")
    return img


def make_stone_relief() -> Image.Image:
    img = make_stone_smoothed()
    d = ImageDraw.Draw(img)
    # Recessed inner frame + carved pillar & arch relief
    d.rectangle([2, 2, 13, 13], outline=(*C["#323c39"], 255))
    d.rectangle([4, 4, 11, 11], fill=(*C["#595652"], 255), outline=(*C["#847e87"], 255))
    draw_pixels(img, [(7, 5), (8, 5), (6, 6), (9, 6), (6, 7), (9, 7), (7, 8), (8, 8), (6, 9), (9, 9), (7, 10), (8, 10)], "#d9a066")
    draw_pixels(img, [(7, 7), (8, 7)], "#cbdbfc")
    return img


def make_grass_variant_4(base: Image.Image) -> Image.Image:
    img = base.copy()
    draw_pixels(img, [(3, 3), (4, 3), (11, 11), (12, 11)], "#37946e")
    draw_pixels(img, [(3, 2), (11, 10), (8, 6)], "#cbdbfc")
    draw_pixels(img, [(8, 7), (7, 6)], "#6abe30")
    return img


def make_cavern_stone_floor(base: Image.Image, variant: int) -> Image.Image:
    img = base.copy()
    if variant == 1:
        draw_pixels(img, [(2, 3), (3, 3), (3, 4), (10, 11), (11, 11)], "#323c39")
        draw_pixels(img, [(2, 4), (11, 12), (7, 7)], "#306082")
    else:
        draw_pixels(img, [(4, 9), (5, 9), (12, 4), (13, 4)], "#37946e")
        draw_pixels(img, [(9, 13), (10, 13), (3, 2)], "#847e87")
    return img


def _outline_sprite(img: Image.Image, outline_hex: str = "#222034") -> Image.Image:
    px = img.load()
    outline_rgb = (*C[outline_hex], 255)
    to_outline: list[tuple[int, int]] = []
    for y in range(TILE_SIZE):
        for x in range(TILE_SIZE):
            if px[x, y][3] == 0:
                for dx, dy in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nx, ny = x + dx, y + dy
                    if 0 <= nx < TILE_SIZE and 0 <= ny < TILE_SIZE and px[nx, ny][3] == 255:
                        to_outline.append((x, y))
                        break
    for x, y in to_outline:
        px[x, y] = outline_rgb
    return img


def make_creature_cave_crawler() -> Image.Image:
    img = make_air_void()
    d = ImageDraw.Draw(img)
    # Segmented blind crawler body
    d.rectangle([4, 5, 11, 11], fill=(*C["#d9a066"], 255))
    d.rectangle([5, 6, 10, 9], fill=(*C["#eec39a"], 255))
    draw_pixels(img, [(6, 5), (9, 5), (6, 10), (9, 10)], "#8f563b")
    # Legs
    draw_pixels(img, [(3, 6), (3, 8), (3, 10), (12, 6), (12, 8), (12, 10)], "#847e87")
    # Feelers
    draw_pixels(img, [(5, 3), (6, 4), (10, 3), (9, 4)], "#cbdbfc")
    return _outline_sprite(img)


def make_creature_spore_bat() -> Image.Image:
    img = make_air_void()
    d = ImageDraw.Draw(img)
    # Spread wings
    d.polygon([(2, 5), (6, 7), (6, 10), (3, 9)], fill=(*C["#76428a"], 255))
    d.polygon([(13, 5), (9, 7), (9, 10), (12, 9)], fill=(*C["#76428a"], 255))
    # Body & ears
    d.rectangle([6, 6, 9, 11], fill=(*C["#45283c"], 255))
    draw_pixels(img, [(6, 5), (9, 5)], "#d77bba")
    # Glowing spore eyes
    draw_pixels(img, [(7, 7), (8, 7)], "#5fcde4")
    return _outline_sprite(img)


def make_creature_silkmoth() -> Image.Image:
    img = make_air_void()
    d = ImageDraw.Draw(img)
    # Luminous moth wings
    d.polygon([(2, 4), (6, 6), (6, 11), (3, 11)], fill=(*C["#cbdbfc"], 255))
    d.polygon([(13, 4), (9, 6), (9, 11), (12, 11)], fill=(*C["#cbdbfc"], 255))
    draw_pixels(img, [(4, 6), (11, 6), (4, 9), (11, 9)], "#5fcde4")
    draw_pixels(img, [(3, 5), (12, 5)], "#ffffff")
    # Thorax & antennae
    d.rectangle([7, 5, 8, 11], fill=(*C["#76428a"], 255))
    draw_pixels(img, [(6, 3), (9, 3), (6, 4), (9, 4)], "#d77bba")
    return _outline_sprite(img)


def make_creature_stone_stalker() -> Image.Image:
    img = make_air_void()
    d = ImageDraw.Draw(img)
    # Armored stone body
    d.rectangle([4, 5, 11, 10], fill=(*C["#696a6a"], 255))
    d.rectangle([5, 4, 10, 7], fill=(*C["#847e87"], 255))
    draw_pixels(img, [(6, 5), (9, 5)], "#9badb7")
    # Legs & claws
    draw_pixels(img, [(4, 11), (4, 12), (7, 11), (11, 11), (11, 12)], "#595652")
    # Glowing predator eyes
    draw_pixels(img, [(5, 7), (7, 7)], "#d95763")
    draw_pixels(img, [(3, 8), (3, 9)], "#cbdbfc")
    return _outline_sprite(img)


def make_creature_deepscale_wyrm() -> Image.Image:
    img = make_air_void()
    d = ImageDraw.Draw(img)
    # Coiled wyrm body
    d.rectangle([3, 9, 12, 12], fill=(*C["#306082"], 255))
    d.rectangle([4, 6, 9, 9], fill=(*C["#37946e"], 255))
    # Head & crest
    d.rectangle([7, 3, 12, 6], fill=(*C["#37946e"], 255))
    draw_pixels(img, [(8, 2), (10, 2), (6, 5), (5, 8)], "#5fcde4")
    draw_pixels(img, [(10, 4)], "#fbf236")
    draw_pixels(img, [(12, 5)], "#df7126")
    return _outline_sprite(img)


# ---------------------------------------------------------------------------
# M6 Distinct Ores, Fuel & Gems
# ---------------------------------------------------------------------------

def make_ore_vein(base_wall: Image.Image, dark_hex: str, mid_hex: str, hi_hex: str, pattern: int) -> Image.Image:
    img = base_wall.copy()
    if pattern == 0:
        dark = [(3, 4), (4, 5), (5, 5), (10, 10), (11, 11), (12, 11), (7, 12)]
        mid = [(3, 3), (4, 4), (5, 4), (10, 9), (11, 10), (12, 10), (6, 12), (8, 12)]
        hi = [(4, 3), (11, 9), (7, 11)]
    elif pattern == 1:
        dark = [(9, 3), (10, 4), (11, 4), (3, 9), (4, 10), (5, 11), (11, 12)]
        mid = [(8, 3), (9, 4), (10, 3), (3, 8), (4, 9), (5, 10), (10, 12)]
        hi = [(9, 2), (4, 8), (11, 11)]
    else:
        dark = [(2, 6), (3, 7), (7, 4), (8, 5), (11, 8), (12, 9), (6, 12)]
        mid = [(3, 6), (4, 6), (7, 3), (8, 4), (11, 7), (12, 8), (5, 12)]
        hi = [(3, 5), (8, 3), (12, 7)]
    draw_pixels(img, dark, dark_hex)
    draw_pixels(img, mid, mid_hex)
    draw_pixels(img, hi, hi_hex)
    return img


def make_gem_cluster(base_wall: Image.Image, dark_hex: str, mid_hex: str, hi_hex: str) -> Image.Image:
    img = base_wall.copy()
    # Two faceted crystals jutting out of rock
    dark = [
        (4, 11), (5, 11), (6, 11), (9, 12), (10, 12), (11, 12),
        (4, 7), (4, 8), (4, 9), (4, 10),
        (11, 8), (11, 9), (11, 10), (11, 11),
    ]
    mid = [
        (5, 6), (6, 6), (5, 7), (6, 7), (5, 8), (6, 8), (5, 9), (6, 9), (5, 10), (6, 10),
        (9, 7), (10, 7), (9, 8), (10, 8), (9, 9), (10, 9), (9, 10), (10, 10), (9, 11), (10, 11),
        (7, 9), (7, 10),
    ]
    hi = [(5, 4), (5, 5), (6, 5), (10, 6), (9, 6), (6, 7), (10, 8)]
    draw_pixels(img, dark, dark_hex)
    draw_pixels(img, mid, mid_hex)
    draw_pixels(img, hi, hi_hex)
    return img


# ---------------------------------------------------------------------------
# M6 Biome Trees (Trunk + Canopy)
# ---------------------------------------------------------------------------

def make_tree_trunk_sprite(dark_hex: str, mid_hex: str, hi_hex: str, style: str) -> Image.Image:
    img = make_air_void()
    d = ImageDraw.Draw(img)
    if style == "palm":
        # Slightly curved ringed palm trunk
        for y in range(2, 15):
            cx = 7 + (1 if y < 6 else (0 if y < 11 else -1))
            d.rectangle([cx - 1, y, cx + 1, y], fill=(*C[mid_hex], 255))
            d.point([cx - 1, y], fill=(*C[hi_hex], 255))
            d.point([cx + 1, y], fill=(*C[dark_hex], 255))
            if y % 3 == 0:
                d.line([cx - 1, y, cx + 1, y], fill=(*C[dark_hex], 255))
        d.line([5, 14, 9, 14], fill=(*C[dark_hex], 255))
    elif style == "birch":
        d.rectangle([6, 2, 9, 14], fill=(*C[mid_hex], 255))
        d.line([6, 2, 6, 14], fill=(*C[hi_hex], 255))
        d.line([9, 2, 9, 14], fill=(*C[dark_hex], 255))
        draw_pixels(img, [(7, 4), (8, 4), (7, 8), (8, 11)], "#222034")
        d.line([5, 14, 10, 14], fill=(*C[dark_hex], 255))
    else:
        d.rectangle([6, 2, 9, 14], fill=(*C[mid_hex], 255))
        d.line([6, 2, 6, 14], fill=(*C[hi_hex], 255))
        d.line([9, 2, 9, 14], fill=(*C[dark_hex], 255))
        d.rectangle([5, 12, 10, 14], fill=(*C[dark_hex], 255))
        draw_pixels(img, [(7, 5), (8, 9), (7, 11)], dark_hex)
    return img


def make_tree_canopy_sprite(dark_hex: str, mid_hex: str, hi_hex: str, style: str) -> Image.Image:
    img = make_air_void()
    d = ImageDraw.Draw(img)
    if style == "palm":
        # Radiating fronds
        d.ellipse([5, 5, 10, 10], fill=(*C[dark_hex], 255))
        fronds = [
            [(2, 4), (3, 4), (4, 5), (5, 6)],
            [(13, 4), (12, 4), (11, 5), (10, 6)],
            [(2, 10), (3, 9), (4, 8), (5, 8)],
            [(13, 10), (12, 9), (11, 8), (10, 8)],
            [(7, 2), (8, 2), (7, 3), (8, 3), (7, 4), (8, 4)],
        ]
        for f in fronds:
            draw_pixels(img, f, mid_hex)
        draw_pixels(img, [(3, 4), (12, 4), (7, 2), (8, 2), (3, 9), (12, 9)], hi_hex)
    elif style == "willow":
        # Drooping weeping curtains
        d.ellipse([2, 2, 13, 10], fill=(*C[dark_hex], 255))
        d.ellipse([3, 2, 12, 8], fill=(*C[mid_hex], 255))
        for x in (3, 5, 7, 9, 11, 12):
            d.line([x, 6, x, 13], fill=(*C[mid_hex], 255))
            d.point([x, 14], fill=(*C[dark_hex], 255))
        draw_pixels(img, [(5, 3), (6, 3), (8, 4), (10, 3), (7, 8)], hi_hex)
    elif style == "spruce" or style == "cedar":
        # Tiered conifer triangles
        d.polygon([(8, 1), (4, 6), (12, 6)], fill=(*C[mid_hex], 255))
        d.polygon([(8, 4), (2, 10), (14, 10)], fill=(*C[dark_hex], 255))
        d.polygon([(8, 7), (1, 14), (14, 14)], fill=(*C[mid_hex], 255))
        draw_pixels(img, [(8, 1), (7, 3), (5, 6), (11, 6), (3, 10), (13, 10), (2, 13), (13, 13)], hi_hex)
    else:
        # Rounded broadleaf / ironwood crown
        d.ellipse([2, 2, 13, 13], fill=(*C[dark_hex], 255))
        d.ellipse([3, 2, 12, 11], fill=(*C[mid_hex], 255))
        draw_pixels(img, [(5, 3), (6, 3), (7, 4), (9, 4), (4, 6), (8, 6), (10, 5)], hi_hex)
    return img


# ---------------------------------------------------------------------------
# M6 Remaining 6 Workshops (3x3 row-major)
# ---------------------------------------------------------------------------

def make_artisan_tile(idx: int) -> Image.Image:
    if idx >= 6:
        img = make_solid_tile("#524b24")
        d = ImageDraw.Draw(img)
        for y in (0, 8):
            d.line([0, y, 15, y], fill=(*C["#45283c"], 255))
        draw_pixels(img, [(4, 5), (11, 10), (8, 4)], "#d77bba")
        return img
    img = make_solid_tile("#8f563b")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=(*C["#45283c"], 255))
    if idx == 0:
        d.rectangle([2, 2, 8, 8], fill=(*C["#76428a"], 255), outline=(*C["#eec39a"], 255))
    elif idx == 1:
        # Gem & bone tray
        d.rectangle([2, 4, 13, 11], fill=(*C["#663931"], 255))
        draw_pixels(img, [(4, 7), (7, 6), (10, 8)], "#5fcde4")
        draw_pixels(img, [(5, 8), (9, 6)], "#d95763")
    elif idx == 2:
        d.rectangle([7, 2, 13, 8], fill=(*C["#76428a"], 255), outline=(*C["#eec39a"], 255))
    elif idx == 3:
        # Lathe
        d.rectangle([2, 5, 13, 10], fill=(*C["#9badb7"], 255), outline=(*C["#323c39"], 255))
        d.line([4, 7, 11, 7], fill=(*C["#fbf236"], 255))
    elif idx == 4:
        # Craft table
        d.rectangle([2, 3, 13, 12], fill=(*C["#d9a066"], 255), outline=(*C["#663931"], 255))
        draw_pixels(img, [(5, 6), (6, 7), (9, 7), (10, 6)], "#76428a")
        draw_pixels(img, [(7, 5), (8, 8)], "#fbf236")
    elif idx == 5:
        # Finished trinkets
        d.rectangle([3, 4, 6, 8], fill=(*C["#fbf236"], 255))
        d.rectangle([9, 6, 12, 10], fill=(*C["#d77bba"], 255))
    return img


def make_brewery_tile(idx: int) -> Image.Image:
    if idx >= 6:
        img = make_solid_tile("#524b24")
        d = ImageDraw.Draw(img)
        for y in (0, 8):
            d.line([0, y, 15, y], fill=(*C["#663931"], 255))
        draw_pixels(img, [(5, 6), (6, 7), (11, 11)], "#fbf236")
        return img
    img = make_solid_tile("#663931")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=(*C["#45283c"], 255))
    if idx == 0:
        # Copper still pot
        d.ellipse([2, 2, 13, 13], fill=(*C["#df7126"], 255), outline=(*C["#8a6f30"], 255))
        d.ellipse([5, 5, 10, 10], fill=(*C["#fbf236"], 255))
    elif idx == 1:
        # Condenser coil
        d.line([3, 8, 13, 8], fill=(*C["#df7126"], 255), width=2)
        d.arc([5, 3, 11, 11], 0, 360, fill=(*C["#d9a066"], 255))
    elif idx == 2:
        # Cask stack
        d.ellipse([3, 3, 12, 12], fill=(*C["#8f563b"], 255), outline=(*C["#9badb7"], 255))
    elif idx == 3:
        # Mash tun
        d.rectangle([2, 3, 13, 12], fill=(*C["#8f563b"], 255), outline=(*C["#323c39"], 255))
        d.rectangle([4, 5, 11, 10], fill=(*C["#fbf236"], 255))
    elif idx == 4:
        # Bottling bench
        d.rectangle([2, 4, 13, 11], fill=(*C["#d9a066"], 255), outline=(*C["#663931"], 255))
        draw_pixels(img, [(5, 6), (8, 6), (11, 6)], "#6abe30")
    elif idx == 5:
        # Barrel row
        for bx in (2, 9):
            d.rectangle([bx, 4, bx + 4, 11], fill=(*C["#8f563b"], 255), outline=(*C["#9badb7"], 255))
    return img


def make_kitchen_tile(idx: int) -> Image.Image:
    if idx >= 6:
        img = make_solid_tile("#595652")
        d = ImageDraw.Draw(img)
        d.line([0, 8, 15, 8], fill=(*C["#323c39"], 255))
        draw_pixels(img, [(4, 4), (11, 10)], "#eec39a")
        return img
    img = make_solid_tile("#696a6a")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=(*C["#323c39"], 255))
    if idx == 0:
        # Hearth fire
        d.rectangle([2, 2, 13, 13], fill=(*C["#323c39"], 255), outline=(*C["#847e87"], 255))
        d.polygon([(5, 11), (8, 4), (11, 11)], fill=(*C["#df7126"], 255))
        d.polygon([(6, 11), (8, 6), (10, 11)], fill=(*C["#fbf236"], 255))
    elif idx == 1:
        # Cauldron
        d.ellipse([3, 3, 12, 12], fill=(*C["#222034"], 255), outline=(*C["#847e87"], 255))
        d.ellipse([5, 5, 10, 9], fill=(*C["#6abe30"], 255))
    elif idx == 2:
        # Spice shelf
        d.rectangle([2, 3, 13, 12], fill=(*C["#8f563b"], 255))
        draw_pixels(img, [(4, 5), (7, 5), (10, 5), (5, 9), (9, 9)], "#d95763")
    elif idx == 3:
        # Flour sack & dough
        d.ellipse([3, 4, 11, 12], fill=(*C["#eec39a"], 255), outline=(*C["#8f563b"], 255))
    elif idx == 4:
        # Prep counter
        d.rectangle([2, 4, 13, 12], fill=(*C["#d9a066"], 255), outline=(*C["#663931"], 255))
        d.line([4, 7, 10, 7], fill=(*C["#9badb7"], 255))
        draw_pixels(img, [(11, 8), (11, 9)], "#df7126")
    elif idx == 5:
        # Cooling rack
        d.rectangle([2, 4, 13, 11], fill=(*C["#9badb7"], 255), outline=(*C["#595652"], 255))
        draw_pixels(img, [(5, 7), (9, 7)], "#8f563b")
    return img


def make_butcher_tile(idx: int) -> Image.Image:
    if idx >= 6:
        img = make_solid_tile("#595652")
        d = ImageDraw.Draw(img)
        d.line([0, 8, 15, 8], fill=(*C["#323c39"], 255))
        draw_pixels(img, [(6, 5), (7, 6), (10, 11)], "#ac3232")
        return img
    img = make_solid_tile("#696a6a")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=(*C["#323c39"], 255))
    if idx == 0:
        # Hooks rack
        d.line([2, 4, 13, 4], fill=(*C["#8f563b"], 255), width=2)
        for hx in (4, 8, 12):
            d.line([hx, 5, hx, 10], fill=(*C["#9badb7"], 255))
    elif idx == 1:
        # Cleaver rack
        d.rectangle([3, 3, 12, 6], fill=(*C["#663931"], 255))
        d.rectangle([5, 6, 9, 11], fill=(*C["#cbdbfc"], 255))
    elif idx == 2:
        # Salt barrel
        d.ellipse([3, 3, 12, 12], fill=(*C["#8f563b"], 255), outline=(*C["#cbdbfc"], 255))
    elif idx == 3:
        # Hide pile
        d.rectangle([3, 5, 12, 11], fill=(*C["#d9a066"], 255), outline=(*C["#663931"], 255))
    elif idx == 4:
        # Chopping block
        d.rectangle([3, 3, 12, 12], fill=(*C["#eec39a"], 255), outline=(*C["#663931"], 255))
        d.rectangle([5, 5, 10, 9], fill=(*C["#ac3232"], 255))
        draw_pixels(img, [(6, 6), (7, 6)], "#ffffff")
    elif idx == 5:
        # Cured cuts
        d.rectangle([3, 4, 7, 11], fill=(*C["#d95763"], 255))
        d.rectangle([9, 5, 12, 11], fill=(*C["#ac3232"], 255))
    return img


def make_tannery_tile(idx: int) -> Image.Image:
    if idx >= 6:
        img = make_solid_tile("#524b24")
        d = ImageDraw.Draw(img)
        d.line([0, 8, 15, 8], fill=(*C["#663931"], 255))
        draw_pixels(img, [(4, 6), (11, 9)], "#37946e")
        return img
    img = make_solid_tile("#8f563b")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=(*C["#45283c"], 255))
    if idx == 0:
        # Bark vat
        d.rectangle([2, 2, 13, 13], fill=(*C["#663931"], 255), outline=(*C["#d9a066"], 255))
        d.rectangle([4, 4, 11, 11], fill=(*C["#37946e"], 255))
    elif idx == 1:
        # Stretching frame
        d.rectangle([2, 2, 13, 13], outline=(*C["#d9a066"], 255))
        d.polygon([(4, 4), (11, 4), (12, 11), (3, 11)], fill=(*C["#eec39a"], 255))
    elif idx == 2:
        # Dye vat
        d.ellipse([3, 3, 12, 12], fill=(*C["#524b24"], 255), outline=(*C["#8a6f30"], 255))
    elif idx == 3:
        # Rolled leather
        for ry in (4, 9):
            d.rectangle([2, ry, 13, ry + 3], fill=(*C["#d9a066"], 255), outline=(*C["#663931"], 255))
    elif idx == 4:
        # Scraping bench
        d.rectangle([2, 4, 13, 11], fill=(*C["#d9a066"], 255), outline=(*C["#663931"], 255))
        d.line([4, 7, 11, 7], fill=(*C["#9badb7"], 255))
    elif idx == 5:
        # Cured hides stack
        d.rectangle([3, 4, 12, 11], fill=(*C["#663931"], 255), outline=(*C["#eec39a"], 255))
    return img


def make_smithy_tile(idx: int) -> Image.Image:
    if idx >= 6:
        img = make_solid_tile("#323c39")
        d = ImageDraw.Draw(img)
        d.line([0, 8, 15, 8], fill=(*C["#222034"], 255))
        draw_pixels(img, [(5, 5), (10, 11)], "#df7126")
        return img
    img = make_solid_tile("#595652")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 15, 15], outline=(*C["#222034"], 255))
    if idx == 0:
        # Bloomery furnace
        d.rectangle([2, 2, 13, 13], fill=(*C["#323c39"], 255), outline=(*C["#847e87"], 255))
        d.rectangle([5, 5, 10, 11], fill=(*C["#df7126"], 255))
        d.rectangle([6, 7, 9, 10], fill=(*C["#fbf236"], 255))
    elif idx == 1:
        # Bellows
        d.polygon([(3, 4), (12, 6), (12, 10), (3, 12)], fill=(*C["#8f563b"], 255), outline=(*C["#d9a066"], 255))
    elif idx == 2:
        # Quench trough
        d.rectangle([2, 3, 13, 12], fill=(*C["#696a6a"], 255))
        d.rectangle([4, 5, 11, 10], fill=(*C["#306082"], 255))
        draw_pixels(img, [(6, 7), (9, 8)], "#5fcde4")
    elif idx == 3:
        # Coal bin
        d.rectangle([2, 3, 13, 12], fill=(*C["#222034"], 255), outline=(*C["#696a6a"], 255))
        draw_pixels(img, [(5, 6), (8, 8), (10, 6)], "#595652")
    elif idx == 4:
        # Center anvil
        d.rectangle([4, 4, 11, 7], fill=(*C["#9badb7"], 255))
        d.line([2, 5, 13, 5], fill=(*C["#cbdbfc"], 255))
        d.rectangle([6, 7, 9, 11], fill=(*C["#847e87"], 255))
        d.rectangle([4, 11, 11, 13], fill=(*C["#696a6a"], 255))
    elif idx == 5:
        # Ingot stack
        for ry in (4, 9):
            d.rectangle([3, ry, 7, ry + 3], fill=(*C["#df7126"], 255))
            d.rectangle([8, ry, 12, ry + 3], fill=(*C["#9badb7"], 255))
    return img


# ---------------------------------------------------------------------------
# M6 Furniture, Traps & 4-Stage Crops
# ---------------------------------------------------------------------------

def make_furniture_sprite(kind: str) -> Image.Image:
    img = make_air_void()
    d = ImageDraw.Draw(img)
    if kind == "chair":
        d.rectangle([5, 2, 10, 8], fill=(*C["#8f563b"], 255), outline=(*C["#663931"], 255))
        d.rectangle([4, 8, 11, 10], fill=(*C["#d9a066"], 255))
        d.line([5, 11, 5, 14], fill=(*C["#663931"], 255))
        d.line([10, 11, 10, 14], fill=(*C["#663931"], 255))
    elif kind == "chest":
        d.rectangle([2, 5, 13, 12], fill=(*C["#8f563b"], 255), outline=(*C["#45283c"], 255))
        d.line([2, 8, 13, 8], fill=(*C["#45283c"], 255))
        d.rectangle([7, 7, 8, 9], fill=(*C["#fbf236"], 255))
    elif kind == "cabinet":
        d.rectangle([3, 2, 12, 13], fill=(*C["#663931"], 255), outline=(*C["#45283c"], 255))
        d.rectangle([4, 3, 11, 12], fill=(*C["#8f563b"], 255))
        d.line([8, 3, 8, 12], fill=(*C["#45283c"], 255))
        draw_pixels(img, [(6, 7), (9, 7)], "#d9a066")
    elif kind == "burial_stone":
        d.rectangle([3, 3, 12, 13], fill=(*C["#847e87"], 255), outline=(*C["#323c39"], 255))
        d.rectangle([4, 2, 11, 4], fill=(*C["#9badb7"], 255))
        draw_pixels(img, [(7, 6), (8, 6), (7, 7), (8, 7), (7, 8), (8, 8)], "#595652")
    elif kind == "armor_stand":
        d.line([8, 3, 8, 13], fill=(*C["#663931"], 255))
        d.line([5, 13, 11, 13], fill=(*C["#663931"], 255))
        d.rectangle([5, 4, 10, 9], fill=(*C["#9badb7"], 255), outline=(*C["#595652"], 255))
        d.rectangle([6, 2, 9, 4], fill=(*C["#cbdbfc"], 255))
    elif kind == "weapon_rack":
        d.rectangle([3, 11, 12, 13], fill=(*C["#663931"], 255))
        d.line([4, 4, 12, 4], fill=(*C["#8f563b"], 255))
        for wx in (5, 8, 11):
            d.line([wx, 2, wx, 11], fill=(*C["#cbdbfc"], 255))
            d.point([wx, 10], fill=(*C["#d9a066"], 255))
    elif kind == "statue":
        d.rectangle([4, 11, 11, 14], fill=(*C["#696a6a"], 255), outline=(*C["#323c39"], 255))
        d.rectangle([6, 5, 9, 11], fill=(*C["#9badb7"], 255))
        d.ellipse([6, 2, 9, 5], fill=(*C["#cbdbfc"], 255))
    elif kind == "anvil":
        d.rectangle([4, 5, 11, 7], fill=(*C["#9badb7"], 255))
        d.line([2, 6, 13, 6], fill=(*C["#cbdbfc"], 255))
        d.rectangle([6, 7, 9, 11], fill=(*C["#847e87"], 255))
        d.rectangle([4, 11, 11, 13], fill=(*C["#595652"], 255))
    elif kind == "infirmary_table":
        d.rectangle([2, 4, 13, 11], fill=(*C["#cbdbfc"], 255), outline=(*C["#696a6a"], 255))
        d.line([7, 5, 7, 10], fill=(*C["#ac3232"], 255))
        d.line([5, 7, 9, 7], fill=(*C["#ac3232"], 255))
        d.line([3, 12, 3, 14], fill=(*C["#663931"], 255))
        d.line([12, 12, 12, 14], fill=(*C["#663931"], 255))
    return img


def make_trap_sprite(kind: str) -> Image.Image:
    img = make_air_void()
    d = ImageDraw.Draw(img)
    if kind == "cage":
        d.rectangle([2, 2, 13, 13], outline=(*C["#8f563b"], 255))
        for x in (5, 8, 10):
            d.line([x, 3, x, 12], fill=(*C["#d9a066"], 255))
        d.line([3, 7, 12, 7], fill=(*C["#663931"], 255))
    elif kind == "spike":
        d.rectangle([3, 11, 12, 13], fill=(*C["#595652"], 255))
        for sx in (4, 8, 11):
            d.polygon([(sx - 1, 11), (sx, 4), (sx + 1, 11)], fill=(*C["#cbdbfc"], 255))
    elif kind == "stonefall":
        d.polygon([(3, 10), (5, 4), (10, 3), (13, 8), (11, 12), (5, 13)], fill=(*C["#847e87"], 255), outline=(*C["#323c39"], 255))
        d.line([2, 13, 13, 13], fill=(*C["#df7126"], 255))
    return img


def make_crop_sprite(stage: int, fungal: bool) -> Image.Image:
    img = make_air_void()
    if not fungal:
        if stage == 0:
            draw_pixels(img, [(4, 11), (8, 10), (11, 12), (6, 8)], "#d9a066")
        elif stage == 1:
            draw_pixels(img, [(5, 10), (5, 9), (6, 9), (10, 11), (10, 10), (11, 10)], "#6abe30")
        elif stage == 2:
            for bx in (4, 8, 11):
                draw_pixels(img, [(bx, 11), (bx, 10), (bx, 9), (bx - 1, 9), (bx + 1, 8)], "#6abe30")
                draw_pixels(img, [(bx, 8)], "#99e550")
        else:
            for bx in (3, 7, 11):
                draw_pixels(img, [(bx, 12), (bx, 11), (bx, 10), (bx, 9), (bx - 1, 10), (bx + 1, 9)], "#4b692f")
                draw_pixels(img, [(bx, 7), (bx, 8), (bx + 1, 7)], "#fbf236")
    else:
        if stage == 0:
            draw_pixels(img, [(5, 11), (9, 10), (11, 12)], "#5fcde4")
        elif stage == 1:
            draw_pixels(img, [(6, 11), (6, 10), (10, 11), (10, 10)], "#cbdbfc")
            draw_pixels(img, [(5, 9), (6, 9), (7, 9), (9, 9), (10, 9), (11, 9)], "#5b6ee1")
        elif stage == 2:
            draw_pixels(img, [(5, 12), (5, 11), (5, 10), (10, 12), (10, 11), (10, 10)], "#cbdbfc")
            draw_pixels(img, [(4, 9), (5, 8), (6, 8), (7, 9), (9, 9), (10, 8), (11, 8)], "#639bff")
            draw_pixels(img, [(5, 9), (10, 9)], "#5fcde4")
        else:
            d = ImageDraw.Draw(img)
            d.rectangle([6, 8, 9, 13], fill=(*C["#cbdbfc"], 255))
            d.ellipse([3, 3, 12, 9], fill=(*C["#5b6ee1"], 255))
            draw_pixels(img, [(5, 5), (7, 4), (9, 6), (10, 5)], "#5fcde4")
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

    # Base tiles for deterministic variants
    base_grass = kenney_rpg(5, 0)
    base_loam = kenney_rpg(6, 0)
    base_silt = kenney_rpg(7, 0)
    base_sed_wall = kenney_caves(8, 0)
    base_sed_floor = kenney_caves(16, 10)
    base_gran_wall = kenney_caves(10, 0)
    base_gran_floor = kenney_caves(17, 10)

    specs: list[tuple[str, str, str, str, Callable[[], Image.Image]]] = [
        # --- Preserved indices 0..58 (exact backwards compatibility) ---
        # Terrain / Geology (0..14)
        ("air_void", "terrain", SRC_PROC, LIC_PROC, make_air_void),
        ("soil_loam", "terrain", SRC_RPG, LIC_CC0, lambda: base_loam),
        ("soil_silt", "terrain", SRC_RPG, LIC_CC0, lambda: base_silt),
        ("grass_surface", "terrain", SRC_RPG, LIC_CC0, lambda: base_grass),
        ("river_ford", "terrain", SRC_RPG, LIC_CC0, lambda: kenney_rpg(1, 0)),
        ("river_deep", "terrain", SRC_RPG, LIC_CC0, lambda: kenney_rpg(0, 0)),
        ("stone_wall_sedimentary", "terrain", SRC_CAVES, LIC_CC0, lambda: base_sed_wall),
        ("stone_floor_sedimentary", "terrain", SRC_CAVES, LIC_CC0, lambda: base_sed_floor),
        ("stone_wall_granite", "terrain", SRC_CAVES, LIC_CC0, lambda: base_gran_wall),
        ("stone_floor_granite", "terrain", SRC_CAVES, LIC_CC0, lambda: base_gran_floor),
        ("ore_copper", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves_over_granite(14, 13)),
        ("ore_iron", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves_over_granite(10, 10)),
        ("ore_gold", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves_over_granite(11, 12)),
        ("gem_cluster", "terrain", SRC_CAVES, LIC_CC0, lambda: kenney_caves_over_granite(10, 12)),
        ("bedrock", "terrain", SRC_CAVES, LIC_CC0, lambda: quantize_db32(Image.alpha_composite(bedrock_base, crop_tile(caves, 14, 10, 17)))),

        # Verticality / Structure (15..21)
        ("ramp_up", "structure", SRC_RPG, LIC_CC0, lambda: kenney_rpg(13, 17)),
        ("stair_up", "structure", SRC_CAVES, LIC_CC0, lambda: kenney_caves(16, 1)),
        ("stair_down", "structure", SRC_CAVES, LIC_CC0, lambda: kenney_caves(20, 1)),
        ("stair_up_down", "structure", SRC_PROC, LIC_PROC, make_stair_up_down),
        ("wall_constructed", "structure", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(4, 2)),
        ("floor_constructed", "structure", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(0, 3)),
        ("door_wood", "structure", SRC_TOWN, LIC_CC0, lambda: kenney_town(1, 7)),

        # Flora (22..26)
        ("tree_oak_trunk", "flora", SRC_RPG, LIC_CC0, lambda: kenney_rpg(27, 9)),
        ("tree_oak_canopy", "flora", SRC_TOWN, LIC_CC0, lambda: kenney_town(4, 1)),
        ("tree_pine_trunk", "flora", SRC_RPG, LIC_CC0, lambda: kenney_rpg(27, 10)),
        ("tree_pine_canopy", "flora", SRC_TOWN, LIC_CC0, lambda: kenney_town(4, 0)),
        ("shrub_berry", "flora", SRC_RPG, LIC_CC0, lambda: kenney_rpg(23, 9)),
    ]

    # Workshops 0..1 (27..44)
    for i in range(9):
        specs.append((f"workshop_woodwright_{i}", "workshop", SRC_PROC, LIC_PROC, lambda idx=i: make_woodwright_tile(idx)))
    for i in range(9):
        specs.append((f"workshop_stonecutter_{i}", "workshop", SRC_PROC, LIC_PROC, lambda idx=i: make_stonecutter_tile(idx)))

    # Furniture / Stockpiles (45..51)
    specs.extend([
        ("furniture_cask", "furniture", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(10, 6)),
        ("furniture_crate", "furniture", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(3, 5)),
        ("furniture_bunk", "furniture", SRC_RPG, LIC_CC0, lambda: kenney_rpg(21, 5)),
        ("furniture_table", "furniture", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(0, 6)),
        ("stockpile_wood", "stockpile", SRC_RPG, LIC_CC0, lambda: kenney_rpg(53, 19)),
        ("stockpile_stone", "stockpile", SRC_CAVES, LIC_CC0, lambda: kenney_caves(13, 16)),
        ("stockpile_food", "stockpile", SRC_RPG, LIC_CC0, lambda: kenney_rpg(54, 15)),
    ])

    # Entities & Overlays (52..58)
    specs.extend([
        ("settler_miner", "entity", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(1, 7)),
        ("settler_woodwright", "entity", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(2, 7)),
        ("settler_stonecutter", "entity", SRC_DUNGEON, LIC_CC0, lambda: kenney_dungeon(3, 7)),
        ("designation_dig", "overlay", SRC_DUNGEON, LIC_CC0, lambda: recolor_bright(crop_tile(dungeon, 2, 5, 16), "#fbf236")),
        ("cursor_select", "overlay", SRC_DUNGEON, LIC_CC0, lambda: recolor_bright(crop_tile(dungeon, 0, 5, 16), "#fbf236", "#5fcde4")),
        ("badge_pick", "overlay", SRC_TOWN, LIC_CC0, lambda: kenney_town(7, 9)),
        ("badge_idle", "overlay", SRC_PROC, LIC_PROC, make_badge_idle),
    ])

    # --- M6 Expanded Sprites (59..176) ---
    # Tile variants & stone details (59..78)
    specs.extend([
        ("grass_surface_1", "terrain", SRC_PROC, LIC_PROC, lambda: make_grass_variant(base_grass, 1)),
        ("grass_surface_2", "terrain", SRC_PROC, LIC_PROC, lambda: make_grass_variant(base_grass, 2)),
        ("grass_surface_3", "terrain", SRC_PROC, LIC_PROC, lambda: make_grass_variant(base_grass, 3)),
        ("soil_loam_1", "terrain", SRC_PROC, LIC_PROC, lambda: make_soil_variant(base_loam, 1, "#663931", "#d9a066")),
        ("soil_loam_2", "terrain", SRC_PROC, LIC_PROC, lambda: make_soil_variant(base_loam, 2, "#663931", "#d9a066")),
        ("soil_silt_1", "terrain", SRC_PROC, LIC_PROC, lambda: make_soil_variant(base_silt, 1, "#8f563b", "#eec39a")),
        ("soil_silt_2", "terrain", SRC_PROC, LIC_PROC, lambda: make_soil_variant(base_silt, 2, "#8f563b", "#eec39a")),
        ("stone_floor_sedimentary_1", "terrain", SRC_PROC, LIC_PROC, lambda: make_stone_floor_variant(base_sed_floor, 1, "#595652", "#9badb7")),
        ("stone_floor_sedimentary_2", "terrain", SRC_PROC, LIC_PROC, lambda: make_stone_floor_variant(base_sed_floor, 2, "#595652", "#9badb7")),
        ("stone_floor_sedimentary_3", "terrain", SRC_PROC, LIC_PROC, lambda: make_stone_floor_variant(base_sed_floor, 3, "#595652", "#9badb7")),
        ("stone_floor_granite_1", "terrain", SRC_PROC, LIC_PROC, lambda: make_stone_floor_variant(base_gran_floor, 1, "#323c39", "#847e87")),
        ("stone_floor_granite_2", "terrain", SRC_PROC, LIC_PROC, lambda: make_stone_floor_variant(base_gran_floor, 2, "#323c39", "#847e87")),
        ("stone_floor_granite_3", "terrain", SRC_PROC, LIC_PROC, lambda: make_stone_floor_variant(base_gran_floor, 3, "#323c39", "#847e87")),
        ("stone_wall_sedimentary_1", "terrain", SRC_PROC, LIC_PROC, lambda: make_stone_wall_variant(base_sed_wall, 1, "#595652", "#9badb7")),
        ("stone_wall_sedimentary_2", "terrain", SRC_PROC, LIC_PROC, lambda: make_stone_wall_variant(base_sed_wall, 2, "#595652", "#9badb7")),
        ("stone_wall_granite_1", "terrain", SRC_PROC, LIC_PROC, lambda: make_stone_wall_variant(base_gran_wall, 1, "#323c39", "#9badb7")),
        ("stone_wall_granite_2", "terrain", SRC_PROC, LIC_PROC, lambda: make_stone_wall_variant(base_gran_wall, 2, "#323c39", "#9badb7")),
        ("stone_smoothed", "structure", SRC_PROC, LIC_PROC, make_stone_smoothed),
        ("stone_engraved", "structure", SRC_PROC, LIC_PROC, make_stone_engraved),
        ("carved_slit", "structure", SRC_PROC, LIC_PROC, make_carved_slit),
    ])

    # Distinct ores, fuel & gems (79..88)
    specs.extend([
        ("ore_tin", "terrain", SRC_PROC, LIC_PROC, lambda: make_ore_vein(base_gran_wall, "#595652", "#9badb7", "#cbdbfc", 0)),
        ("ore_silver", "terrain", SRC_PROC, LIC_PROC, lambda: make_ore_vein(base_gran_wall, "#639bff", "#cbdbfc", "#ffffff", 1)),
        ("ore_starvein", "terrain", SRC_PROC, LIC_PROC, lambda: make_ore_vein(base_gran_wall, "#45283c", "#76428a", "#fbf236", 2)),
        ("coal_vein", "terrain", SRC_PROC, LIC_PROC, lambda: make_ore_vein(base_sed_wall, "#000000", "#222034", "#595652", 0)),
        ("gem_ruby", "terrain", SRC_PROC, LIC_PROC, lambda: make_gem_cluster(base_gran_wall, "#45283c", "#ac3232", "#d95763")),
        ("gem_emerald", "terrain", SRC_PROC, LIC_PROC, lambda: make_gem_cluster(base_gran_wall, "#4b692f", "#37946e", "#99e550")),
        ("gem_sky", "terrain", SRC_PROC, LIC_PROC, lambda: make_gem_cluster(base_gran_wall, "#306082", "#639bff", "#5fcde4")),
        ("gem_amber", "terrain", SRC_PROC, LIC_PROC, lambda: make_gem_cluster(base_gran_wall, "#8f563b", "#df7126", "#fbf236")),
        ("gem_onyx", "terrain", SRC_PROC, LIC_PROC, lambda: make_gem_cluster(base_gran_wall, "#000000", "#45283c", "#76428a")),
        ("gem_diamond", "terrain", SRC_PROC, LIC_PROC, lambda: make_gem_cluster(base_gran_wall, "#639bff", "#cbdbfc", "#ffffff")),
    ])

    # Distinct biome trees (89..102)
    specs.extend([
        ("tree_birch_trunk", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_trunk_sprite("#847e87", "#cbdbfc", "#ffffff", "birch")),
        ("tree_birch_canopy", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_canopy_sprite("#4b692f", "#6abe30", "#99e550", "broad")),
        ("tree_palm_trunk", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_trunk_sprite("#663931", "#8f563b", "#d9a066", "palm")),
        ("tree_palm_canopy", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_canopy_sprite("#4b692f", "#6abe30", "#99e550", "palm")),
        ("tree_willow_trunk", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_trunk_sprite("#45283c", "#524b24", "#8a6f30", "broad")),
        ("tree_willow_canopy", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_canopy_sprite("#4b692f", "#37946e", "#6abe30", "willow")),
        ("tree_maple_trunk", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_trunk_sprite("#45283c", "#663931", "#8f563b", "broad")),
        ("tree_maple_canopy", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_canopy_sprite("#ac3232", "#df7126", "#fbf236", "broad")),
        ("tree_cedar_trunk", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_trunk_sprite("#45283c", "#663931", "#8f563b", "broad")),
        ("tree_cedar_canopy", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_canopy_sprite("#323c39", "#4b692f", "#37946e", "cedar")),
        ("tree_spruce_trunk", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_trunk_sprite("#222034", "#45283c", "#663931", "broad")),
        ("tree_spruce_canopy", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_canopy_sprite("#323c39", "#37946e", "#cbdbfc", "spruce")),
        ("tree_ironwood_trunk", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_trunk_sprite("#222034", "#323c39", "#595652", "broad")),
        ("tree_ironwood_canopy", "flora", SRC_PROC, LIC_PROC, lambda: make_tree_canopy_sprite("#323c39", "#524b24", "#847e87", "broad")),
    ])

    # Remaining 6 Workshops 3x3 (103..156)
    for i in range(9):
        specs.append((f"workshop_artisan_{i}", "workshop", SRC_PROC, LIC_PROC, lambda idx=i: make_artisan_tile(idx)))
    for i in range(9):
        specs.append((f"workshop_brewery_{i}", "workshop", SRC_PROC, LIC_PROC, lambda idx=i: make_brewery_tile(idx)))
    for i in range(9):
        specs.append((f"workshop_kitchen_{i}", "workshop", SRC_PROC, LIC_PROC, lambda idx=i: make_kitchen_tile(idx)))
    for i in range(9):
        specs.append((f"workshop_butcher_{i}", "workshop", SRC_PROC, LIC_PROC, lambda idx=i: make_butcher_tile(idx)))
    for i in range(9):
        specs.append((f"workshop_tannery_{i}", "workshop", SRC_PROC, LIC_PROC, lambda idx=i: make_tannery_tile(idx)))
    for i in range(9):
        specs.append((f"workshop_smithy_{i}", "workshop", SRC_PROC, LIC_PROC, lambda idx=i: make_smithy_tile(idx)))

    # Furniture (157..165)
    specs.extend([
        ("furniture_chair", "furniture", SRC_PROC, LIC_PROC, lambda: make_furniture_sprite("chair")),
        ("furniture_chest", "furniture", SRC_PROC, LIC_PROC, lambda: make_furniture_sprite("chest")),
        ("furniture_cabinet", "furniture", SRC_PROC, LIC_PROC, lambda: make_furniture_sprite("cabinet")),
        ("furniture_burial_stone", "furniture", SRC_PROC, LIC_PROC, lambda: make_furniture_sprite("burial_stone")),
        ("furniture_armor_stand", "furniture", SRC_PROC, LIC_PROC, lambda: make_furniture_sprite("armor_stand")),
        ("furniture_weapon_rack", "furniture", SRC_PROC, LIC_PROC, lambda: make_furniture_sprite("weapon_rack")),
        ("furniture_statue", "furniture", SRC_PROC, LIC_PROC, lambda: make_furniture_sprite("statue")),
        ("furniture_anvil", "furniture", SRC_PROC, LIC_PROC, lambda: make_furniture_sprite("anvil")),
        ("furniture_infirmary_table", "furniture", SRC_PROC, LIC_PROC, lambda: make_furniture_sprite("infirmary_table")),
    ])

    # Traps (166..168)
    specs.extend([
        ("trap_cage", "trap", SRC_PROC, LIC_PROC, lambda: make_trap_sprite("cage")),
        ("trap_spike", "trap", SRC_PROC, LIC_PROC, lambda: make_trap_sprite("spike")),
        ("trap_stonefall", "trap", SRC_PROC, LIC_PROC, lambda: make_trap_sprite("stonefall")),
    ])

    # 4-stage crops (169..176)
    for st in range(4):
        specs.append((f"crop_stage_{st}", "crop", SRC_PROC, LIC_PROC, lambda s=st: make_crop_sprite(s, False)))
    for st in range(4):
        specs.append((f"crop_fungal_{st}", "crop", SRC_PROC, LIC_PROC, lambda s=st: make_crop_sprite(s, True)))

    # --- v1.5 Cavern Flora, Crystals, Obsidian, Pools, Reliefs & Creatures (177..193) ---
    specs.extend([
        ("cavern_moss", "terrain", SRC_PROC, LIC_PROC, lambda: make_cavern_moss(0)),
        ("cavern_moss_1", "terrain", SRC_PROC, LIC_PROC, lambda: make_cavern_moss(1)),
        ("lantern_cap", "flora", SRC_PROC, LIC_PROC, make_lantern_cap),
        ("spore_stalk", "flora", SRC_PROC, LIC_PROC, make_spore_stalk),
        ("glow_crystal", "terrain", SRC_PROC, LIC_PROC, make_glow_crystal),
        ("obsidian_glass", "terrain", SRC_PROC, LIC_PROC, make_obsidian_glass),
        ("cavern_pool", "terrain", SRC_PROC, LIC_PROC, make_cavern_pool),
        ("cavern_stalagmite", "terrain", SRC_PROC, LIC_PROC, make_cavern_stalagmite),
        ("stone_relief", "structure", SRC_PROC, LIC_PROC, make_stone_relief),
        ("grass_surface_4", "terrain", SRC_PROC, LIC_PROC, lambda: make_grass_variant_4(base_grass)),
        ("stone_floor_cavern_1", "terrain", SRC_PROC, LIC_PROC, lambda: make_cavern_stone_floor(base_gran_floor, 1)),
        ("stone_floor_cavern_2", "terrain", SRC_PROC, LIC_PROC, lambda: make_cavern_stone_floor(base_gran_floor, 2)),
        ("creature_cave_crawler", "entity", SRC_PROC, LIC_PROC, make_creature_cave_crawler),
        ("creature_spore_bat", "entity", SRC_PROC, LIC_PROC, make_creature_spore_bat),
        ("creature_silkmoth", "entity", SRC_PROC, LIC_PROC, make_creature_silkmoth),
        ("creature_stone_stalker", "entity", SRC_PROC, LIC_PROC, make_creature_stone_stalker),
        ("creature_deepscale_wyrm", "entity", SRC_PROC, LIC_PROC, make_creature_deepscale_wyrm),
    ])

    return [(k, cat, src, lic, fn()) for k, cat, src, lic, fn in specs]


def main() -> None:
    sprites = build_sprites()
    assert len(sprites) == 194, f"Expected 194 sprites, got {len(sprites)}"

    cols = 16
    rows = 16  # 256x256
    atlas_w = cols * TILE_SIZE
    atlas_h = rows * TILE_SIZE
    assert atlas_w == 256 and atlas_h == 256
    assert len(sprites) <= cols * rows

    atlas_img = Image.new("RGBA", (atlas_w, atlas_h), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    manifest_sprites: dict[str, dict] = {}

    for idx, (key, category, source, license_name, tile_img) in enumerate(sprites):
        tile_img = tile_img.convert("RGBA")
        assert tile_img.size == (TILE_SIZE, TILE_SIZE), f"{key} bad size {tile_img.size}"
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
            "version": "2.0",
            "image": "atlas.png",
            "format": "RGBA8888",
            "size": {"w": atlas_w, "h": atlas_h},
            "scale": "1",
        },
    }
    OUT_ATLAS_JSON.write_text(json.dumps(atlas_json, indent=2) + "\n", encoding="utf-8")

    manifest = {
        "version": 2,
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
