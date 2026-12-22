"""Generate the SmartRouter application icons using only Python's standard library."""
import math
import struct
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "src-tauri" / "icons"
ROOT.mkdir(parents=True, exist_ok=True)


def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)


def segment_distance(x, y, a, b):
    dx, dy = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy)))
    return math.hypot(x - a[0] - t * dx, y - a[1] - t * dy)


def png(size):
    lines = [((.25, .51), (.43, .51)), ((.43, .51), (.66, .29)),
             ((.43, .51), (.66, .72)), ((.59, .29), (.66, .29)),
             ((.66, .29), (.66, .36)), ((.59, .72), (.66, .72)), ((.66, .72), (.66, .65))]
    rows = bytearray()
    for py in range(size):
        rows.append(0)
        for px in range(size):
            x, y = (px + .5) / size, (py + .5) / size
            corner = math.hypot(max(abs(x - .5) - .31, 0), max(abs(y - .5) - .31, 0))
            alpha = max(0, min(1, (.17 - corner) * size + .5))
            border = corner > .17 - 1.7 / size
            distance = min(segment_distance(x, y, a, b) for a, b in lines)
            ink = max(0, min(1, (.027 - distance) * size + .5))
            base = (43, 51, 79) if border else (19, 23, 33)
            color = tuple(round(base[i] * (1 - ink) + (157, 172, 255)[i] * ink) for i in range(3))
            rows.extend((*color, round(alpha * 255)))
    header = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(bytes(rows), 9)) + chunk(b"IEND", b"")


images = [(size, png(size)) for size in (32, 128, 256)]
for size, data in images:
    (ROOT / f"{size}x{size}.png").write_bytes(data)
offset = 6 + 16 * len(images)
directory = bytearray(struct.pack("<HHH", 0, 1, len(images)))
for size, data in images:
    directory.extend(struct.pack("<BBBBHHII", size % 256, size % 256, 0, 0, 1, 32, len(data), offset))
    offset += len(data)
(ROOT / "icon.ico").write_bytes(bytes(directory) + b"".join(data for _, data in images))
