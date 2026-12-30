from build import build, base, old, prefix, target

image, tail, sym = build()
b = image + tail


def op(pc):
    return int.from_bytes(b[pc - base : pc - base + 2], "little")


def jump(pc):
    n = op(pc)
    assert n >> 11 == 16
    return pc + 4 + 2 * ((n & 2047) - 2048 if n & 1024 else n & 2047)


for i in range(256):
    for entry in (0x28962, 0x28A50):
        pc = jump(entry)
        v = i
        for _ in range(8):
            n = op(pc)
            if n >> 11 == 16:
                dest = jump(pc)
                break
            if n in [0xAA4C, 0xAA49, 0xA94C, 0xA964]:
                cmp = v - (n & 255)
            elif n == 0xB980:
                v = (v - 128) & 0xFFFFFFFF
            elif n in (0xC102, 0xC002, 0xC800):
                if {0xC102: cmp != 0, 0xC002: cmp == 0, 0xC800: cmp > 0}[n]:
                    pc += 4 + 2 * (n & 255)
                    continue
            elif n == 0xA180:
                v = 128
            else:
                assert n == 0x4001 and i == 76 and v == 128
            pc += 2
        else:
            raise AssertionError
        if entry == 0x28962:
            assert dest == (0x28988 if i == 76 else 0x28964)
            if i != 76:
                assert cmp == i - 73
        else:
            assert dest == (0x28A54 if i == 76 or 128 <= i <= 228 else 0x28A78)
for pc, name in [(0xF83A, "dock"), (0xCE66, "display_feedback")]:
    assert target(pc, b[pc - base : pc - base + 4]) == sym[name]
allowed = {
    i
    for a, n in [
        (0xF836, 18),
        (0xCE66, 4),
        (0x1CA60, 8),
        (0x28962, 2),
        (0x28980, 2),
        (0x2899A, 2),
        (0x28A50, 4),
    ]
    for i in range(a, a + n)
}
assert all(
    x == y or i in allowed for i, (x, y) in enumerate(zip(old + prefix, b), base)
)
print("PASS linked timer, migration, calls and unchanged ranges")
