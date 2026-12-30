"""Offline inventory of the pinned controller's shared 8BitDo / Elite ATT table."""

from pathlib import Path
from struct import Struct
from uuid import UUID

repo = Path(__file__).resolve().parents[2]
image = (repo / "build/idle/pad.bin").read_bytes()
tail = (repo / "build/idle/pad.tail.bin").read_bytes()
entry = Struct("<HBBIIIII")
base = 0x1B5C8


def read(addr, size):
    if not 0x5000 <= addr <= 0x5000 + len(image) - size:
        raise ValueError("Expected a flash-backed declaration")
    return image[addr - 0x5000 : addr - 0x5000 + size]


def row(handle):
    return entry.unpack(read(base + handle * entry.size, entry.size))


def uuid_at(addr, size):
    data = read(addr, size)[::-1]
    return data.hex() if size == 2 else str(UUID(bytes=data))


def inspect():
    assert int.from_bytes(read(0xD774, 4), "little") == base
    count = row(0)[0]
    assert count == 50 and entry.size == 24
    services = {}
    for handle in range(1, count + 1):
        span, _, width, size, key, value, _, _ = row(handle)
        if uuid_at(key, width) == "2800":
            services[handle] = uuid_at(value, size)
            print(f"{handle:02d}..{handle + span - 1:02d}", services[handle])
    assert services == {
        1: "1800",
        8: "1801",
        12: "180a",
        15: "1812",
        42: "180f",
        46: "00010203-0405-0607-0809-0a0b0c0d1912",
    }
    assert uuid_at(row(44)[4], 2) == "2a19" and row(44)[3] == 1
    assert uuid_at(row(50)[4], 2) == "2901" and read(row(50)[5], 3) == b"OTA"
    used = (count + 1) * entry.size
    spare = 0x800 - len(tail)
    assert read(base + used, 4) == bytes.fromhex("00200000")
    print(f"Shared table {used} bytes, extension remaining {spare} bytes")
    print(
        f"Copy plus three rows needs {used + 3 * entry.size} bytes before UUIDs and data"
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    inspect()
