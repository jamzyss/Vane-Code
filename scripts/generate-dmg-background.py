"""Generate the SmartRouter DMG background. Requires Pillow."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

image = Image.new("RGB", (660, 400), "#0b0d10")
draw = ImageDraw.Draw(image)
draw.rounded_rectangle((24, 24, 636, 376), radius=20, fill="#14171c", outline="#262b34", width=1)
draw.text((48, 42), "SMARTROUTER", font=ImageFont.load_default(size=14), fill="#a5b4c7")
draw.line((48, 70, 612, 70), fill="#292e36", width=1)
draw.line((255, 170, 403, 170), fill="#0a84ff", width=3)
draw.line((391, 159, 403, 170, 391, 181), fill="#0a84ff", width=3)
draw.line((48, 300, 612, 300), fill="#292e36", width=1)
draw.text((48, 321), "Przeciągnij SmartRouter do folderu Applications", font=ImageFont.load_default(size=17), fill="#e9edf4")
draw.text((48, 348), "SmartRouter · Desktop", font=ImageFont.load_default(size=12), fill="#8793a3")
output = Path(__file__).resolve().parents[1] / "src-tauri" / "installer" / "dmg-background.png"
output.parent.mkdir(parents=True, exist_ok=True)
image.save(output)
