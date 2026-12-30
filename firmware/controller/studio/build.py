"""Construct the Bluetooth read-only trial on the exact paired-v1.0.0 controller."""

from pathlib import Path
import sys
import struct
from uuid import UUID

repo = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(repo / "vendor/u2w/tools"))
import u2w_boot as boot

if not __debug__:
    raise RuntimeError("Keep assertions enabled")
src = repo / "build/idle"
out = repo / "build/studio"
old = (src / "pad.bin").read_bytes()
prefix = (src / "pad.tail.bin").read_bytes()
assert (
    boot.sha256(old)
    == "840ec6853eadfe99d4a473d87b71438d5eb4ff73df20be01f53d16c82c189a2f"
)
assert (
    boot.sha256(prefix)
    == "441f20840fe3deed3bb2a8b12c87b935bb6988e012c29b937e91585d6fa17624"
)
stock = boot.load_stock_image(repo / "inputs/u2w-stock-v1.10.image.bin")
start = boot.APP_START
entry = struct.Struct("<HBBIIIII")
constant, original, end = 0x1B488, 0x1B5C8, 0x1BA90
new = original - 13 * entry.size
pool = boot.APP_END + len(prefix)
cfg = 0x8466CC


def uuid(i):
    return UUID(f"97b53e69-64e6-4b15-b160-eafe5090{0xA82A + i:04x}").bytes[::-1]


def read(data, addr, size):
    off = addr - start
    assert 0 <= off and off + size <= len(data)
    return data[off : off + size]


def row(data, table, h):
    return entry.unpack(read(data, table + h * entry.size, entry.size))


def relocate(addr):
    return pool + addr - constant if constant <= addr < original else addr


def references(data):
    # Scan unaligned words too. Inside the table, only UUID and value pointers may move.
    found = {}
    for i in range(len(data) - 3):
        value = struct.unpack_from("<I", data, i)[0]
        at = start + i
        if constant <= value < end:
            if original <= at < end:
                assert (at - original) % entry.size in (8, 12) and value < original
            else:
                found[at] = value
    return found


def build():
    assert new == 0x1B490 and end - original == 51 * entry.size
    refs = references(old + prefix)
    assert refs == {0xD774: original, 0x1C8D4: 0x1B4D8, 0x1C8DC: 0x1B54C}, refs
    assert read(old, 0xD766, 2) == bytes.fromhex("0308")
    assert row(old, original, 0) == (50, 0, 0, 0, 0, 0, 0, 0)
    image = bytearray(old)
    tail = bytearray(prefix + read(old, constant, original - constant))
    for at, value in refs.items():
        struct.pack_into(
            "<I", image, at - start, new if value == original else relocate(value)
        )
    table = bytearray(entry.pack(63, 0, 0, 0, 0, 0, 0, 0))
    for h in range(1, 51):
        span, perm, width, length, key, value, w, r = row(old, original, h)
        table.extend(
            entry.pack(span, perm, width, length, relocate(key), relocate(value), w, r)
        )

    def append(data):
        tail.extend(bytes((-len(tail)) % 4))
        ptr = boot.APP_END + len(tail)
        tail.extend(data)
        return ptr

    # All new rows are read-only with no callbacks. The fixed pointers expose
    # only the listed bytes. Never expose a profile bank or arbitrary memory.
    service = append(bytes.fromhex("00280328"))
    table.extend(entry.pack(13, 1, 2, 16, service, append(uuid(0)), 0, 0))
    fields = [
        (append(b"U2S\x01"), 4),
        (0x845F77, 1),
        (cfg + 18, 1),
        (cfg + 505, 3),
        (cfg + 1274, 2),
        (cfg + 1289, 3),
    ]
    for i, (value, size) in enumerate(fields, 1):
        key = append(uuid(i))
        declaration = append(struct.pack("<BH", 2, 51 + i * 2) + uuid(i))
        table.extend(entry.pack(0, 1, 2, 19, service + 2, declaration, 0, 0))
        table.extend(entry.pack(0, 1, 16, size, key, value, 0, 0))
    tail.extend(bytes((-len(tail)) % 4))
    assert len(table) == end - new and len(tail) <= boot.TAIL_SIZE
    image[new - start : end - start] = table
    image = boot.validate_and_fix_image(image, stock, fix_sums=True)
    verify(image, bytes(tail))
    return image, bytes(tail)


def verify(image, tail):
    assert boot.validate_and_fix_image(bytearray(image), stock, fix_sums=False) == image
    assert tail.startswith(prefix) and len(tail) <= boot.TAIL_SIZE
    data = image + tail
    assert read(data, pool, 320) == read(old, constant, 320)
    assert read(data, 0xD774, 4) == struct.pack("<I", new)
    # Resolve the Elite init literals and compare the full stock map, name and PnP ID.
    for ptr, n in [(0x1C8D4, 113), (0x1C8D8, 26), (0x1C8DC, 7)]:

        def deref(b):
            return read(b, struct.unpack("<I", read(b, ptr, 4))[0], n)

        assert deref(data) == deref(old)
    assert row(data, new, 0) == (63, 0, 0, 0, 0, 0, 0, 0)
    for h in range(1, 51):
        a = row(old, original, h)
        b = row(data, new, h)
        assert a[:4] == b[:4] and a[6:] == b[6:]
        for field, length in [(4, a[2]), (5, a[3])]:
            if a[field] >= 0x800000:
                assert b[field] == a[field]
            else:
                assert read(old, a[field], length) == read(data, b[field], length)
    # Verify service/characteristic discovery as a client would, including LE UUID order.
    assert [h for h in range(1, 64) if row(data, new, h)[0]] == [
        1,
        8,
        12,
        15,
        42,
        46,
        51,
    ]
    for h in range(51, 64):
        span, perm, width, n, key, value, w, r = row(data, new, h)
        assert perm == 1 and w == r == 0
        if h == 51:
            assert span == 13 and width == 2 and n == 16
            assert read(data, key, width) == b"\x00\x28" and read(
                data, value, n
            ) == uuid(0)
        elif h % 2 == 0:
            assert width == 2 and n == 19 and read(data, key, width) == b"\x03\x28"
            assert read(data, value, n) == bytes([2, h + 1, 0]) + uuid((h - 50) // 2)
        else:
            assert width == 16 and read(data, key, width) == uuid((h - 51) // 2)
            if h == 53:
                assert n == 4 and read(data, value, n) == b"U2S\x01"
            else:
                assert (value, n) == {
                    55: (0x845F77, 1),
                    57: (0x8466DE, 1),
                    59: (0x8468C5, 3),
                    61: (0x846BC6, 2),
                    63: (0x846BD5, 3),
                }[h]
    assert image[0x17A68:] == old[0x17A68:]
    changes = {
        i + start for i, (x, y) in enumerate(zip(old, image, strict=True)) if x != y
    }
    allowed = set(range(new, end))
    for p, n in [(0xD774, 4), (0x1C8D4, 4), (0x1C8DC, 4), (0x1CA60, 8)]:
        allowed.update(range(p, p + n))
    assert changes <= allowed and {x & ~4095 for x in changes} == {
        0xD000,
        0x1B000,
        0x1C000,
    }
    print(
        "PASS: original 50 handles and HID sources preserved, handles 51..63 read-only"
    )
    print("Tail remaining", boot.TAIL_SIZE - len(tail))


if __name__ == "__main__":
    image, tail = build()
    out.mkdir(exist_ok=True)
    for filename, content in [("pad.bin", image), ("pad.tail.bin", tail)]:
        print(filename, len(content), boot.sha256(content))
        boot.atomic_write_bytes(out / filename, content)
