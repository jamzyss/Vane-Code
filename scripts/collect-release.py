"""Collect platform packages after a Tauri build."""
import shutil
import sys
from pathlib import Path

target, family = sys.argv[1:3]
out = Path("release-artifacts")
out.mkdir(exist_ok=True)
if family == "windows":
    packages = list(Path("artifacts").glob(f"SmartRouter_*_{target}-*"))
    required = {".exe", ".zip"}
else:
    root = Path("src-tauri/target") / target / "release" / "bundle"
    required = {".dmg"} if family == "macos" else {".appimage", ".deb", ".rpm"}
    packages = [p for p in root.rglob("*") if p.is_file() and p.suffix.lower() in required]
missing = required - {p.suffix.lower() for p in packages if p.stat().st_size > 0}
if missing:
    raise SystemExit(f"Missing packages for {target}: {', '.join(sorted(missing))}")
for package in packages:
    if package.stat().st_size == 0:
        raise SystemExit(f"Empty package: {package}")
    name = package.name if family == "windows" else f"{target}-{package.name}"
    shutil.copy2(package, out / name)
