"""
Generate KaiOS launcher icons for Qaaf from the PNG master.

Reads icons/logo.png and exports transparent-background PNGs at
56x56 and 112x112 using Pillow LANCZOS resampling.
"""

from pathlib import Path

from PIL import Image

ROOT_DIR = Path(__file__).resolve().parent.parent
SOURCE_LOGO = ROOT_DIR / "icons" / "logo.png"
EXPORT_TARGETS: dict[str, int] = {
    "icon-56.png": 56,
    "icon-112.png": 112,
}


def generate_icons(output_dir: Path = ROOT_DIR / "icons") -> None:
    """Export the launcher PNGs from the master logo."""
    output_dir.mkdir(parents=True, exist_ok=True)

    with Image.open(SOURCE_LOGO) as source:
        master = source.convert("RGBA")
        for filename, target_size in EXPORT_TARGETS.items():
            resized = master.resize(
                (target_size, target_size),
                resample=Image.Resampling.LANCZOS,
            )
            resized.save(output_dir / filename, format="PNG", optimize=True)


if __name__ == "__main__":
    generate_icons()
