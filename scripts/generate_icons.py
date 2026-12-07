"""
Generate Qaaf artwork from the SVG master.

Renders icons/Qaaf.svg (1024x1024, transparent background) with CairoSVG and
exports:

    icon-56.png     56x56    bundled launcher icon
    icon-112.png    112x112  bundled launcher icon
    icon-1024.png   1024x1024  README/release fallback, NOT bundled

local/build.sh excludes icon-1024.png and Qaaf.svg from the app ZIP.
"""

import io
import os
import sys
from pathlib import Path

from PIL import Image

ROOT_DIR = Path(__file__).resolve().parent.parent
SOURCE_LOGO = ROOT_DIR / "icons" / "Qaaf.svg"
MASTER_SIZE = 1024
EXPORT_TARGETS: dict[str, int] = {
    "icon-56.png": 56,
    "icon-112.png": 112,
    "icon-1024.png": 1024,
}


def import_cairosvg():
    """Import CairoSVG, retrying once with Homebrew cairo on the dyld path.

    dyld only reads DYLD_FALLBACK_LIBRARY_PATH when a process starts, so a
    plain env var set after import is too late; re-exec instead.
    """
    try:
        import cairosvg

        return cairosvg
    except OSError:
        homebrew_lib = Path("/opt/homebrew/lib")
        if (
            sys.platform == "darwin"
            and (homebrew_lib / "libcairo.2.dylib").exists()
            and not os.environ.get("QAAF_ICONS_REEXEC")
        ):
            env = dict(os.environ)
            env["DYLD_FALLBACK_LIBRARY_PATH"] = str(homebrew_lib)
            env["QAAF_ICONS_REEXEC"] = "1"
            os.execve(sys.executable, [sys.executable, *sys.argv], env)
        raise SystemExit(
            "CairoSVG needs libcairo. Install it (brew install cairo) or put "
            "libcairo on the library path, e.g. "
            "DYLD_FALLBACK_LIBRARY_PATH=/opt/homebrew/lib python3 "
            "scripts/generate_icons.py"
        )


def generate_icons(output_dir: Path = ROOT_DIR / "icons") -> None:
    """Render every export size from the SVG master."""
    cairosvg = import_cairosvg()
    output_dir.mkdir(parents=True, exist_ok=True)

    for filename, target_size in EXPORT_TARGETS.items():
        png = cairosvg.svg2png(
            url=str(SOURCE_LOGO),
            output_width=target_size,
            output_height=target_size,
        )
        with Image.open(io.BytesIO(png)) as rendered:
            icon = rendered.convert("RGBA")
            icon.save(output_dir / filename, format="PNG", optimize=True)
        print(f"{filename}: {target_size}x{target_size}")


if __name__ == "__main__":
    generate_icons()
