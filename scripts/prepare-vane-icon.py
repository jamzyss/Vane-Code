"""Prepare the supplied Vane Code artwork for desktop icons. Requires Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
image = Image.open(root / "assets/vane-icon-original.png").convert("RGBA")
# The artwork is a square with an outer photographic border.
w, h = image.size
image = image.crop((round(w * .096), round(h * .096), round(w * .904), round(h * .904)))
size = 2048
image = image.resize((size, size), Image.Resampling.LANCZOS)
mask = Image.new("L", (size, size))
ImageDraw.Draw(mask).rounded_rectangle((0, 0, size - 1, size - 1), radius=440, fill=255)
image.putalpha(mask)
image.resize((1024, 1024), Image.Resampling.LANCZOS).save(root / "src-tauri/icons/source.png")
