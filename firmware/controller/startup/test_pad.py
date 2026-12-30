"""Exercise the linked TC32 code with mocked scan, config and radio calls."""

from pad import out, old, target

b = (out / "pad.bin").read_bytes()
t = (out / "pad.tail.bin").read_bytes()


def execute(pc, flags=0, key=0, wired=False, packet=None, mode=0):
    m = {0x800598: 2 if wired else 0, 0x847F4F: mode}
    r = [0] * 8
    r[4] = 0x846FDD
    eq = neg = ls = False
    writes = []
    for _ in range(70):
        buf, i = (b, pc - 0x5000) if pc < 0x28800 else (t, pc - 0x28800)
        inst = int.from_bytes(buf[i : i + 2], "little")
        hi, lo = inst >> 8, inst & 255
        a, c = lo & 7, (lo >> 3) & 7
        jump = False
        if inst in (0x6510, 0x6500):
            pass
        elif inst in (0x6D10, 0x6D00):
            return m, writes
        elif inst >> 11 == 18:
            f = target(pc, buf[i : i + 4])
            if f in [0xBDE0, 0xFF94]:
                pass
            elif f == 0xA328:
                assert r[1:3] == [4, 2]
                p = r[0] - 0x5000
                cols = b[p : p + 4]
                r[0] = cols.index(key) if key in cols else 255
            elif f == 0xBA44:
                r[0] = flags
            elif f == 0xBC5A:
                writes.append(r[0])
            elif f == 0x135F0:
                m[r[4]] = packet
            else:
                raise AssertionError(hex(f))
            pc += 2
        elif 8 <= hi <= 11:
            off = ((pc + 4) & ~3) + lo * 4 - base(pc)
            r[hi - 8] = int.from_bytes(buf[off : off + 4], "little")
        elif hi == 0x48:
            r[a] = m[r[c]]
        elif hi == 0x40:
            m[r[c]] = r[a]
        elif hi in (0xA1, 0xA2, 0xA4):
            r[hi - 0xA0] = lo
        elif hi in (0xAC, 0xAB):
            eq = r[hi - 0xA8] == lo
            ls = r[hi - 0xA8] <= lo
        elif inst == 0x0290:
            eq = r[0] == r[2]
        elif inst == 0x0388:
            r[0] &= ~r[1]
        elif inst == 0x0308:
            r[0] |= r[1]
        elif hi == 0xEC:
            r[a] = r[c]
        elif inst in (0xF79B, 0xF744, 0xF061):
            r[a] = (r[c] << ((inst >> 6) & 31)) & 0xFFFFFFFF
            neg = r[a] >= 0x80000000
        elif inst == 0xFFA4:
            r[4] >>= 30
        elif inst == 0xBB20:
            r[3] -= 32
        elif hi in (0x80, 0xC0, 0xC1, 0xC4, 0xC9):
            jump = {0x80: True, 0xC0: eq, 0xC1: not eq, 0xC4: neg, 0xC9: ls}[hi]
        else:
            raise AssertionError((hex(pc), hex(inst)))
        pc += 4 + 2 * lo if jump else 2
    raise AssertionError("no return")


def base(pc):
    return 0x5000 if pc < 0x28800 else 0x28800


for flags in range(256):
    for key, k in [(1, 0), (4, 1), (2, 2), (3, 3), (0, None)]:
        for wired in [False, True]:
            mode = (flags >> 1) & 3 if wired or k is None else k
            mem, writes = execute(0xA810, flags, key, wired)
            new = (flags & ~6) | (mode << 1)
            assert writes == ([] if flags == new else [new])
            assert mem[0x847F4F] == mode and mem[0x84615D] == (1 if mode == 3 else mode)
for mode in range(4):
    for kind in range(256):
        mem, _ = execute(0x28800, mode=mode, packet=kind)
        assert mem[0x846FDD] == (
            kind - 32 if mode == 3 and kind in (115, 119) else kind
        )
print("PASS: 2560 startup cases and 1024 radio type cases")
