"""Regenerate Vane Code desktop icons from the supplied artwork."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
subprocess.run([sys.executable, str(root / "scripts/prepare-vane-icon.py")], cwd=root, check=True)
pnpm = shutil.which("pnpm")
if not pnpm:
    raise SystemExit("Install pnpm first.")
with tempfile.TemporaryDirectory() as temp:
    subprocess.run([pnpm, "tauri", "icon", "src-tauri/icons/source.png", "--output", temp], cwd=root, check=True)
    for source, target in [
        ("32x32.png", "32x32.png"), ("128x128.png", "128x128.png"),
        ("128x128@2x.png", "256x256.png"), ("icon.ico", "icon.ico"), ("icon.icns", "icon.icns"),
    ]:
        shutil.copy2(Path(temp) / source, root / "src-tauri/icons" / target)
shutil.copy2(root / "src-tauri/icons/128x128.png", root / "src/assets/vane-icon.png")
