#!/usr/bin/env python3
"""
Pocket Fortress — PWA & Apple Touch Icon Generator.

Generates 4 opaque (min(alpha) == 255) DB32-palette pixel-art PNG icons:
  - public/icons/apple-touch-icon-180-v1.png (180x180)
  - public/icons/icon-192.png (192x192)
  - public/icons/icon-512.png (512x512)
  - public/icons/icon-512-maskable.png (512x512, emblem inside central 80% safe zone)
"""

from __future__ import annotations

from pathlib import Path
from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = REPO_ROOT / "public" / "icons"

DB32: dict[str, tuple[int, int, int]] = {
    "void": (0, 0, 0),
    "bg": (34, 32, 52),         # #222034 Deep Slate Night
    "teal": (50, 60, 57),       # #323c39
    "indigo": (63, 63, 116),    # #3f3f74
    "stone_dark": (89, 86, 82), # #595652
    "stone_mid": (105, 106, 106), # #696a6a
    "stone_lit": (132, 126, 135), # #847e87
    "steel": (155, 173, 183),   # #9badb7
    "gold": (251, 242, 54),     # #fbf236
    "amber": (223, 113, 38),    # #df7126
    "sand": (217, 160, 102),    # #d9a066
    "crimson": (172, 50, 50),   # #ac3232
    "wood": (143, 86, 59),      # #8f563b
    "bark": (102, 57, 49),      # #663931
    "cyan": (95, 205, 228),     # #5fcde4
}


def draw_fortress_grid(grid_size: int = 32, inset_margin: int = 3) -> Image.Image:
    """
    Draws a crisp 32x32 pixel-art fortress keep emblem on #222034 background.
    When inset_margin >= 4, the entire emblem fits inside the central 75% (well
    within the 80% maskable safe zone).
    """
    img = Image.new("RGBA", (grid_size, grid_size), (*DB32["bg"], 255))
    d = ImageDraw.Draw(img)

    # Subtle indigo frame only on non-maskable icons (when margin <= 3)
    if inset_margin <= 3:
        d.rectangle([1, 1, grid_size - 2, grid_size - 2], outline=(*DB32["indigo"], 255))

    m = inset_margin
    x0, x1 = m + 1, grid_size - m - 2
    y_base = grid_size - m - 2
    y_wall_top = y_base - 11
    y_keep_top = y_base - 17

    # Mountain silhouette behind keep
    mid_x = grid_size // 2
    d.polygon(
        [(x0, y_base), (mid_x - 3, y_keep_top - 2), (mid_x + 3, y_keep_top - 2), (x1, y_base)],
        fill=(*DB32["teal"], 255),
    )

    # Central keep tower
    kw0, kw1 = mid_x - 5, mid_x + 5
    d.rectangle([kw0, y_keep_top, kw1, y_base], fill=(*DB32["stone_mid"], 255), outline=(*DB32["void"], 255))
    # Keep crenellations
    for cx in range(kw0, kw1 + 1, 3):
        d.rectangle([cx, y_keep_top - 2, min(cx + 1, kw1), y_keep_top], fill=(*DB32["stone_lit"], 255))

    # Outer fortress walls & corner bastions
    d.rectangle([x0 + 1, y_wall_top, x1 - 1, y_base], fill=(*DB32["stone_dark"], 255), outline=(*DB32["void"], 255))
    # Bastion towers
    d.rectangle([x0 + 1, y_wall_top - 3, x0 + 5, y_base], fill=(*DB32["stone_mid"], 255), outline=(*DB32["void"], 255))
    d.rectangle([x1 - 5, y_wall_top - 3, x1 - 1, y_base], fill=(*DB32["stone_mid"], 255), outline=(*DB32["void"], 255))

    # Battlement merlons across wall
    for bx in range(x0 + 2, x1 - 1, 3):
        d.point((bx, y_wall_top - 1), fill=(*DB32["steel"], 255))

    # Arched wooden gate with gold keystone & glowing amber braziers
    gx0, gx1 = mid_x - 2, mid_x + 2
    gy0 = y_base - 6
    d.rectangle([gx0, gy0, gx1, y_base], fill=(*DB32["bark"], 255), outline=(*DB32["void"], 255))
    d.line([mid_x, gy0 + 1, mid_x, y_base - 1], fill=(*DB32["wood"], 255))
    d.point((mid_x, gy0 - 1), fill=(*DB32["gold"], 255))

    # Torch / brazier highlights
    d.point((gx0 - 2, gy0 + 2), fill=(*DB32["amber"], 255))
    d.point((gx0 - 2, gy0 + 1), fill=(*DB32["gold"], 255))
    d.point((gx1 + 2, gy0 + 2), fill=(*DB32["amber"], 255))
    d.point((gx1 + 2, gy0 + 1), fill=(*DB32["gold"], 255))

    # Gold crown/banner pixel on top of keep
    d.rectangle([mid_x - 1, y_keep_top + 2, mid_x + 1, y_keep_top + 4], fill=(*DB32["gold"], 255))
    d.point((mid_x, y_keep_top + 3), fill=(*DB32["crimson"], 255))

    # Ground plinth
    d.line([x0, y_base, x1, y_base], fill=(*DB32["stone_lit"], 255))
    return img


def render_icon(target_size: int, maskable: bool = False) -> Image.Image:
    margin = 5 if maskable else 2
    base = draw_fortress_grid(32, inset_margin=margin)
    scaled = base.resize((target_size, target_size), Image.Resampling.NEAREST)
    # Ensure strict opaque alpha == 255
    r, g, b, _ = scaled.split()
    opaque_a = Image.new("L", (target_size, target_size), 255)
    return Image.merge("RGBA", (r, g, b, opaque_a))


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    specs = [
        ("apple-touch-icon-180-v1.png", 180, False),
        ("icon-192.png", 192, False),
        ("icon-512.png", 512, False),
        ("icon-512-maskable.png", 512, True),
    ]
    for filename, size, maskable in specs:
        img = render_icon(size, maskable=maskable)
        out_path = OUT_DIR / filename
        img.save(out_path, format="PNG", optimize=True)
        min_alpha = img.getchannel("A").getextrema()[0]
        assert img.size == (size, size) and min_alpha == 255, f"Validation failed for {filename}"
        print(f"Generated {out_path} ({size}x{size}, min_alpha={min_alpha})")


if __name__ == "__main__":
    main()
