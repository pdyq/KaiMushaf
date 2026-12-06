"""
Generate pure flat-2D KaiOS launcher icons for KaiMushaf.

Renders a 1024x1024 master SVG with strict flat-2D vector geometry,
rasterizes via CairoSVG, and exports transparent-background PNGs at
56x56 and 112x112 using Pillow LANCZOS resampling.
"""

from io import BytesIO
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parent.parent
MASTER_SVG_FILENAME = "logo.svg"

# ---------------------------------------------------------------------------
# Master Canvas & Export Targets
# ---------------------------------------------------------------------------
MASTER_SIZE: int = 1024
EXPORT_TARGETS: dict[str, int] = {
    "icon-56.png": 56,
    "icon-112.png": 112,
    "icon-1024.png": 1024,
}

# ---------------------------------------------------------------------------
# Color Palette (100% Flat Solid Fills)
# ---------------------------------------------------------------------------
COLOR_COVER_PURPLE: str = "#6219d6"
COLOR_SPINE_PURPLE: str = "#4a10a8"
COLOR_ACCENT_GOLD: str = "#f59e0b"
COLOR_GLYPH_WHITE: str = "#ffffff"

# ---------------------------------------------------------------------------
# Closed Book Silhouette Geometry
# ---------------------------------------------------------------------------
BOOK_X: int = 192
BOOK_Y: int = 112
BOOK_W: int = 640
BOOK_H: int = 780
BOOK_RIGHT: int = BOOK_X + BOOK_W      # 832
BOOK_BOTTOM: int = BOOK_Y + BOOK_H    # 892

BOOK_LEFT_RX: int = 56
BOOK_RIGHT_RX: int = 22

# Right-side flat spine strip (x = 740..832)
SPINE_X: int = 740
SPINE_W: int = BOOK_RIGHT - SPINE_X   # 92

# Front cover horizontal center (x = 192..740 -> cx = 466)
COVER_CX: int = (BOOK_X + SPINE_X) // 2

# Flat bookmark ribbon tab (x = 310..366, y = 892..926)
RIBBON_X: int = 310
RIBBON_W: int = 56
RIBBON_DROP: int = 34
RIBBON_NOTCH_H: int = 14

# ---------------------------------------------------------------------------
# KaiOS-Style Arabic Qaaf (ق) Geometry
# ---------------------------------------------------------------------------
QAAF_STROKE_W: int = 84

# Upper-right loop (centerline R = 64 -> outer R = 106, inner counter R = 22)
QAAF_HEAD_CX: int = 518
QAAF_HEAD_CY: int = 474
QAAF_HEAD_R: int = 64

# Asymmetrical U-bowl (centerline R = 116 -> outer right = 624, outer left = 308)
QAAF_BOWL_CX: int = COVER_CX          # 466
QAAF_BOWL_CY: int = 562
QAAF_BOWL_R: int = 116
QAAF_RIGHT_WALL_X: int = QAAF_BOWL_CX + QAAF_BOWL_R  # 582
QAAF_LEFT_WALL_X: int = QAAF_BOWL_CX - QAAF_BOWL_R   # 350
QAAF_LEFT_STEM_TOP_Y: int = 506

# Two chunky dots centered over the loop (midpoint x = 518)
QAAF_DOT_R: int = 36
QAAF_DOT_LEFT_CX: int = 473
QAAF_DOT_RIGHT_CX: int = 563
QAAF_DOT_CY: int = 300


def build_rounded_book_path(
    x: int,
    y: int,
    w: int,
    h: int,
    r_left: int,
    r_right: int,
) -> str:
    """Build a closed SVG path for a rectangle with distinct left/right corner radii."""
    right = x + w
    bottom = y + h
    return (
        f"M {x + r_left} {y} "
        f"L {right - r_right} {y} "
        f"A {r_right} {r_right} 0 0 1 {right} {y + r_right} "
        f"L {right} {bottom - r_right} "
        f"A {r_right} {r_right} 0 0 1 {right - r_right} {bottom} "
        f"L {x + r_left} {bottom} "
        f"A {r_left} {r_left} 0 0 1 {x} {bottom - r_left} "
        f"L {x} {y + r_left} "
        f"A {r_left} {r_left} 0 0 1 {x + r_left} {y} Z"
    )


def build_ribbon_path(
    x: int,
    top_y: int,
    width: int,
    drop: int,
    notch_height: int,
) -> str:
    """Build a closed SVG path for the flat bookmark tab with an inverted V-notch."""
    right = x + width
    bottom = top_y + drop
    mid_x = x + width / 2
    notch_tip_y = bottom - notch_height
    return (
        f"M {x} {top_y} "
        f"L {right} {top_y} "
        f"L {right} {bottom} "
        f"L {mid_x:g} {notch_tip_y:g} "
        f"L {x} {bottom} Z"
    )


def build_master_svg() -> str:
    """Generate the complete 1024x1024 flat-2D SVG markup."""
    book_d = build_rounded_book_path(
        x=BOOK_X,
        y=BOOK_Y,
        w=BOOK_W,
        h=BOOK_H,
        r_left=BOOK_LEFT_RX,
        r_right=BOOK_RIGHT_RX,
    )
    ribbon_d = build_ribbon_path(
        x=RIBBON_X,
        top_y=BOOK_BOTTOM,
        width=RIBBON_W,
        drop=RIBBON_DROP,
        notch_height=RIBBON_NOTCH_H,
    )
    qaaf_bowl_d = (
        f"M {QAAF_RIGHT_WALL_X} {QAAF_HEAD_CY} "
        f"L {QAAF_RIGHT_WALL_X} {QAAF_BOWL_CY} "
        f"A {QAAF_BOWL_R} {QAAF_BOWL_R} 0 0 1 {QAAF_LEFT_WALL_X} {QAAF_BOWL_CY} "
        f"L {QAAF_LEFT_WALL_X} {QAAF_LEFT_STEM_TOP_Y}"
    )

    return f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg"
     width="{MASTER_SIZE}"
     height="{MASTER_SIZE}"
     viewBox="0 0 {MASTER_SIZE} {MASTER_SIZE}">
  <defs>
    <clipPath id="book-silhouette-clip">
      <path d="{book_d}" />
    </clipPath>
  </defs>

  <!-- Flat Bookmark Ribbon Tab -->
  <path d="{ribbon_d}" fill="{COLOR_ACCENT_GOLD}" />

  <!-- Flat Closed Book Cover -->
  <path d="{book_d}" fill="{COLOR_COVER_PURPLE}" />

  <!-- Flat Right-Side Spine Strip Clipped to Book Silhouette -->
  <g clip-path="url(#book-silhouette-clip)">
    <rect x="{SPINE_X}"
          y="{BOOK_Y}"
          width="{SPINE_W}"
          height="{BOOK_H}"
          fill="{COLOR_SPINE_PURPLE}" />
  </g>

  <!-- Ultra-Chunky Flat KaiOS-Style Arabic Qaaf (ق) -->
  <circle cx="{QAAF_HEAD_CX}"
          cy="{QAAF_HEAD_CY}"
          r="{QAAF_HEAD_R}"
          fill="none"
          stroke="{COLOR_GLYPH_WHITE}"
          stroke-width="{QAAF_STROKE_W}" />

  <path d="{qaaf_bowl_d}"
        fill="none"
        stroke="{COLOR_GLYPH_WHITE}"
        stroke-width="{QAAF_STROKE_W}"
        stroke-linecap="round"
        stroke-linejoin="round" />

  <!-- Two Chunky Dots Centered Over the Loop -->
  <circle cx="{QAAF_DOT_LEFT_CX}"
          cy="{QAAF_DOT_CY}"
          r="{QAAF_DOT_R}"
          fill="{COLOR_ACCENT_GOLD}" />
  <circle cx="{QAAF_DOT_RIGHT_CX}"
          cy="{QAAF_DOT_CY}"
          r="{QAAF_DOT_R}"
          fill="{COLOR_ACCENT_GOLD}" />
</svg>
"""


def generate_icons(output_dir: Path = ROOT_DIR / "icons") -> None:
    """Save the 1024x1024 master SVG and export the launcher/social PNGs."""
    import cairosvg
    from PIL import Image

    output_dir.mkdir(parents=True, exist_ok=True)
    svg_text = build_master_svg()
    (output_dir / MASTER_SVG_FILENAME).write_text(svg_text, encoding="utf-8")
    svg_bytes = svg_text.encode("utf-8")

    master_png_bytes = cairosvg.svg2png(
        bytestring=svg_bytes,
        output_width=MASTER_SIZE,
        output_height=MASTER_SIZE,
    )

    with Image.open(BytesIO(master_png_bytes)) as master_img:
        master_rgba = master_img.convert("RGBA")
        for filename, target_size in EXPORT_TARGETS.items():
            resized = master_rgba.resize(
                (target_size, target_size),
                resample=Image.Resampling.LANCZOS,
            )
            resized.save(output_dir / filename, format="PNG", optimize=True)


if __name__ == "__main__":
    generate_icons()