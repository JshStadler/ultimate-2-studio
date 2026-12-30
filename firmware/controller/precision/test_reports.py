"""Exercise the linked TC32 instructions and round-trip all input codes."""

import runpy
from build import base, build, old, root, target

image, tail, _ = build()
flash = image + tail


def read(pc, n):
    assert base <= pc and pc + n <= base + len(flash)
    return flash[pc - base : pc - base + n]


def run(pc, end, left, right):
    start = pc
    out = bytearray([0x55] * 19)
    r = [0, left, 0, 0, 0, right, left]
    lr = None
    for _ in range(24):
        if pc == end:
            break
        op = int.from_bytes(read(pc, 2), "little")
        a, b, k = op & 7, op >> 3 & 7, op >> 6 & 31
        advance = pc + 2
        if op >> 11 == 18:
            lr = pc + 4
            advance = target(pc, read(pc, 4))
        elif op == 0x770:
            advance = lr
        elif op >> 8 == 0x80:
            advance = pc + 4 + 2 * (op & 255)
        elif op >> 11 == 1:
            ptr = ((pc + 4) & ~3) + 4 * (op & 255)
            r[op >> 8 & 7] = int.from_bytes(read(ptr, 4), "little")
        elif op >> 11 == 11:
            r[a] = {0x846D48: left, 0x846D4C: right}[r[b] + 4 * k]
        elif op >> 11 == 10:
            index = r[b] + 4 * k
            assert index in (0, 4)
            out[index : index + 4] = r[a].to_bytes(4, "little")
        elif op >> 11 == 8:
            out[r[b] + k] = r[a] & 255
        elif op >> 11 == 30:
            r[a] = (r[b] << k) & 0xFFFFFFFF
        elif op >> 11 == 31:
            r[a] = r[b] >> k
        elif op >> 6 == 15:
            r[a] = ~r[b] & 0xFFFFFFFF
        elif op >> 6 == 12:
            r[a] |= r[b]
        elif op >> 6 == 1:
            r[a] ^= r[b]
        else:
            raise AssertionError((hex(pc), hex(op)))
        pc = advance
    assert pc == end and r[0] == 0
    if start == 0x1C7E0:
        assert r[1] == left and lr == 0x1C7E4
    return out


for i in range(65536):
    # Independent permutations exercise both axes and detect crossed fields.
    x, y, u, v = i, (i * 211 + 71) & 65535, i ^ 0xA5A5, (i + 0x8000) & 65535
    left, right = x | (y << 16), u | (v << 16)
    expected = b"".join(n.to_bytes(2, "little") for n in (65535 - x, y, 65535 - u, v))
    assert run(0x1C7E0, 0x1C7F2, left, right) == expected + b"U" * 11
    assert run(0xB5B6, 0xB5DA, left, right) == b"U" * 3 + expected + b"U" * 8
    packed = run(0xAB64, None, left, right)
    assert packed[3:] == b"U" * 16
    word = int.from_bytes(packed[:3], "little")
    assert word & 4095 == 4095 - (x >> 4) and word >> 12 == 4095 - (y >> 4)
print(
    "PASS: all 65536 codes per axis, Elite, Switch simple and full, bounds and polarity"
)

# Check every unchanged instruction and table against the no-Studio baseline.
ranges = [
    (0xA19A, 4),
    (0xA1A4, 4),
    (0xA3CA, 4),
    (0xA3DE, 28),
    (0xAB64, 42),
    (0xB5B6, 36),
    (0x1C7E0, 18),
    (0x1CA60, 8),
]
allowed = {pc for a, n in ranges for pc in range(a, a + n)}
assert all(
    a == b or pc in allowed
    for pc, (a, b) in enumerate(zip(old, image, strict=True), base)
)
print("PASS: native reports, original GATT and all unrelated code unchanged")
# Reuse the wired selector simulator with this directory's build module.
runpy.run_path(str(root.parent / "wired360/test_modes.py"))
