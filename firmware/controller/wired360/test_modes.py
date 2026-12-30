"""Run the linked instructions. Mock GPIO, saved configuration and stock USB helpers."""

from build import build, old, prefix
from attach360 import base, target

image, tail, symbols = build()
flash = image + tail
state = 0x847F58
length = 0x840010
scratch = 0x840020


def read(pc, n):
    assert base <= pc and pc + n <= base + len(flash)
    return flash[pc - base : pc - base + n]


def run(pc, m, keys=0, saved=0, mode=0):
    r = [0] * 8
    r[0] = length
    r[4] = state
    stack = []
    cmp = 0
    for _ in range(90):
        if pc in (0xA418, 0xA19E, 0xA1A8):
            assert not stack and r[4] == state
            return r[0]
        op = int.from_bytes(read(pc, 2), "little")
        hi, lo = divmod(op, 256)
        a, c = lo & 7, (lo >> 3) & 7
        nxt = pc + 2
        if op >> 11 == 18:
            dst = target(pc, read(pc, 4))
            nxt = pc + 4
            if dst == 0xA328:
                assert r[1:3] == [4, 2]
                cols = read(r[0], 4)
                assert cols == bytes([4, 2, 1, 3])
                r[0] = next(
                    (i for i, k in enumerate(cols) if keys & (1 << (k - 1))), 255
                )
            elif dst == 0xB974:
                assert r[0] == scratch
                m[scratch + 7] = saved
            elif dst in (0x10CC4, 0x10C28):
                assert r[0] == length
                if dst == 0x10CC4:
                    m[length] = 18
                    r[0] = 0x1BD2C if mode == 1 else 0x1BE80
                else:
                    m[length], r[0] = (41, 0x1BE1C) if mode == 1 else (106, 0x1BBBC)
            else:
                assert dst in [
                    symbols[k] for k in ("scan_four", "cfg_hook", "dev_hook")
                ]
                stack.append(nxt)
                nxt = dst
        elif op == 0x6510:
            stack.append(r[4])
        elif op == 0x6D10:
            r[4] = stack.pop()
            nxt = stack.pop()
        elif 8 <= hi <= 11:
            r[hi - 8] = int.from_bytes(read(((pc + 4) & ~3) + 4 * lo, 4), "little")
        elif hi == 0x48:
            r[a] = m[r[c]]
        elif hi == 0x40:
            m[r[c] + (lo >> 6)] = r[a] & 255
        elif hi == 0x20:
            m[r[c] + 2 * (lo >> 6)] = r[a] & 65535
        elif hi == 0x58:
            r[a] = m[r[c]]
        elif hi == 0xEC:
            r[a] = r[c] + (lo >> 6)
        elif op == 0xFA9B:
            r[3] >>= 10
        elif op in (0x0668, 0x066B):
            r[a] = scratch
        elif 0xA0 <= hi <= 0xA7:
            r[hi - 0xA0] = lo
        elif 0xA8 <= hi <= 0xAF:
            cmp = r[hi - 0xA8] - lo
        elif 0xB0 <= hi <= 0xB7:
            r[hi - 0xB0] += lo
        elif hi in (0xC0, 0xC1, 0xC8, 0x80):
            if {0xC0: cmp == 0, 0xC1: cmp != 0, 0xC8: cmp > 0, 0x80: True}[hi]:
                nxt = pc + 4 + lo * 2
        else:
            raise AssertionError((hex(pc), hex(op)))
        pc = nxt
    raise AssertionError("no exit")


for keys in range(16):
    for saved in range(256):
        mem = {0x800740: 123 << 10, state + 3: 0}
        mode = run(0xA3C4, mem, keys, saved)
        if keys & 11:
            want = 1 if keys & 8 else 2 if keys & 2 else 0
            expected = (want, 1, 128 + want)
        elif keys & 4:
            expected = (0, 4, 0)
        elif saved in (1, 2):
            expected = (saved, 1, 0)
        else:
            expected = (0, 2, 0)
        assert (mode, mem[state], mem[state + 3]) == expected
        assert [mem[state + i] for i in (1, 2, 4)] == [0, 0, 123]

for attach in range(5):
    for mode in [0] if attach == 4 else [0, 1]:
        mem = {state: attach}
        dev = run(0xA1A4, mem, mode=mode)
        assert mem[length] == 18
        cfg = run(0xA19A, mem, mode=mode)
        if attach != 4:
            assert (dev, cfg, mem[length]) == (
                (0x1BD2C, 0x1BE1C, 41) if mode else (0x1BE80, 0x1BBBC, 106)
            )
        else:
            assert read(dev, 18) == bytes.fromhex(
                "12010002ffffff085e048e02140101020301"
            )
            data = read(cfg, mem[length])
            assert len(data) == 49 and data[:9] == bytes.fromhex("0902310001010080fa")
            assert data[9:] == read(0x1BBBC + 9, 40)
            assert data[9:18] == bytes.fromhex("0904000002ff5d0100")
            assert (
                data[18:20] == b"\x11\x21"
                and data[24] == data[37] == 0x84
                and data[31] == data[44] == 5
            )
            assert data[35:] == bytes.fromhex("0705840320000107050503200001")
assert tail.startswith(prefix)
assert image[0xA394 - base : 0xA3C4 - base] == old[0xA394 - base : 0xA3C4 - base]
assert image[0xA18C - base : 0xA19A - base] == old[0xA18C - base : 0xA19A - base]
print(
    "PASS: 4096 wired selections, saved-mode behavior, descriptor dispatch, XUSB endpoints"
)
