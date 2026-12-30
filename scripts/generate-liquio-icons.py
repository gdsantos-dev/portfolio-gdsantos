"""Generate the portfolio icons from its approved transparent Orbita SVG."""
from io import BytesIO
from pathlib import Path

import cairosvg
from PIL import Image

root = Path(__file__).resolve().parent.parent / "public"
assets = root / "assets"
svg = (assets / "favicon.svg").read_bytes()
logo = Image.open(BytesIO(cairosvg.svg2png(bytestring=svg, output_width=512, output_height=512))).convert("RGBA")

for size, name in (
    (32, "favicon-32.png"),
    (180, "apple-touch-icon.png"),
    (192, "icon-192.png"),
    (512, "icon-512.png"),
):
    logo.resize((size, size), Image.Resampling.LANCZOS).save(assets / name, optimize=True)

logo.save(root / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
