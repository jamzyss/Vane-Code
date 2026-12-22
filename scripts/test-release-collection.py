import subprocess
import sys
import tempfile
from pathlib import Path

script = Path("scripts/collect-release.py").resolve()
with tempfile.TemporaryDirectory() as temp:
    root = Path(temp)
    for family, target, paths in [
        ("windows", "x86_64-pc-windows-msvc", [
            "artifacts/SmartRouter_0.1.0_x86_64-pc-windows-msvc-setup.exe",
            "artifacts/SmartRouter_0.1.0_x86_64-pc-windows-msvc-portable.zip"]),
        ("macos", "aarch64-apple-darwin", [
            "src-tauri/target/aarch64-apple-darwin/release/bundle/dmg/app.dmg"]),
        ("linux", "x86_64-unknown-linux-gnu", [
            "src-tauri/target/x86_64-unknown-linux-gnu/release/bundle/appimage/app.AppImage",
            "src-tauri/target/x86_64-unknown-linux-gnu/release/bundle/deb/app.deb",
            "src-tauri/target/x86_64-unknown-linux-gnu/release/bundle/rpm/app.rpm"]),
    ]:
        for path in paths:
            p = root / path
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(b"test")
        subprocess.run([sys.executable, str(script), target, family], cwd=root, check=True)
    assert len(list((root / "release-artifacts").iterdir())) == 6
    print("Zbieranie sześciu przykładowych pakietów działa.")
