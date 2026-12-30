# SPDX-License-Identifier: GPL-3.0-or-later
"""Offline only. Build and test a Home PWM port against two pinned U2W releases.
Uses guillemdf/8bitdo-ultimate-2-home-led (GPLv3) and ClosetPie107's patcher.
No HID IO. Run through build.py with a local stock app backup.
"""

import json
import os
import struct
import sys
import unittest
from pathlib import Path

root = Path(__file__).resolve().parent
sys.path[:0] = [str(root / "vendor/homeled"), str(root / "vendor/u2w/tools")]
import directo as d
import flash
import led_offline as led
import u2w_boot as b
from test_espejo import COUNT, GATE, PB, direct, prepare
from test_tc32 import COMPARE, CPU, ENABLE, OEN, RETURN

if not __debug__:
    raise RuntimeError("verification requires assertions")
stock = b.load_stock_image(Path(os.environ["U2W_LOCAL_STOCK"]))


def elite(mode):
    return b.apply_patch_file(stock, flash.DIST_PATCHES[mode], {"xbox": "elite"})


current, tail = elite("switch2")
assert (
    b.sha256(current)
    == "eaace86f53c096f99cfc384b7988018b0ac065f264512e6f0ba762696734a004"
)
assert (
    b.sha256(tail) == "43b1359c14f9ecbc7f7884c91a89d1632dd3acebd5d5d838a51545b02a5ad1f7"
)
base, empty = elite("switch1")
assert (
    not empty
    and b.sha256(base)
    == "2fe561be7f12649f3b0faac0050aa2dc7b526e109571982548c546c1487af36c"
)
ref = d.candidato(stock)
assert (
    b.sha256(ref) == "4f6dba7b224906802b6cf1f4c0c1b5434244158b5cd59e42531803e5737e508b"
)
flash0 = 0x5000


def span(p, n):
    return slice(p - flash0, p - flash0 + n)


def word(buf, p):
    return struct.unpack_from("<H", buf, p - flash0)[0]


def jump(buf, p):
    a, c = word(buf, p), word(buf, p + 2)
    assert (a >> 11, c >> 11) == (18, 19)
    delta = ((a & 2047) << 11) | (c & 2047)
    return p + 4 + 2 * (delta - (1 << 22 if delta >> 21 else 0))


# Keep both routines at their original relative spacing and alignment.
new = 0xCC00
offset = new - 0x1C940


def move(p):
    return p + offset if 0x1C940 <= p < 0x1CA3C else p


assert offset % 4 == 0 and b.CAVE_FLASH_START <= new < new + 252 <= b.CAVE_FLASH_END
doc = json.loads(flash.DIST_PATCHES["switch1"].read_text())
sections = doc["sections"] + doc["options"]["xbox"]["choices"]["elite"]["sections"]
assert all(
    x["flash_addr"] + len(bytes.fromhex(x["data_hex"])) <= new
    or x["flash_addr"] >= new + 252
    for x in sections
)
assert not any(base[span(new, 252)])
regions = {
    0x1C940: 52,
    0x1C990: 172,
    0xF54A: 12,
    0xF566: 16,
    0xF5CA: 4,
    0xF5EA: 4,
    0xF71C: 10,
    0xF780: 4,
    0xF7CE: 4,
    0xFBAA: 4,
}
calls = {
    0x1C948: 0x1C990,
    0x1C956: 0x1C990,
    0x1C960: 0x1C990,
    0x1C9A0: 0x1C990,
    0x1C9B4: 0x1C990,
    0x1C9D0: 0x1C990,
    0x1C9F4: 0x129CC,
    0xF54E: 0x1C9A0,
    0xF56A: 0x1C9A0,
    0xF5CA: 0x1C9AC,
    0xF5EA: 0x1C9C8,
    0xF71C: 0x1C9E4,
    0xF780: 0x1C940,
    0xF7CE: 0x1C94E,
    0xFBAA: 0x1C95C,
}
buf = bytearray(base)
changed = set()
for p, n in regions.items():
    dst = span(move(p), n)
    assert base[dst] == stock[span(p, n)]
    buf[dst] = ref[span(p, n)]
    changed.update(range(dst.start, dst.stop))
for p, q in calls.items():
    assert jump(ref, p) == q
    buf[span(move(p), 4)] = led.call(move(p), move(q))
    assert jump(buf, move(p)) == move(q)
candidate = b.validate_and_fix_image(buf, stock, fix_sums=True)
assert (
    b.validate_and_fix_image(bytearray(candidate), stock, fix_sums=False) == candidate
)
changed.update(range(0x17A60, 0x17A68))
rev = bytearray(candidate)
for i in changed:
    rev[i] = base[i]
assert bytes(rev) == base
assert candidate[span(0x1C75C, 768)] == base[span(0x1C75C, 768)]
assert candidate[span(0xFAB0, 4)] == base[span(0xFAB0, 4)]
assert base[span(0x129CC, 80)] == stock[span(0x129CC, 80)]


class LedTests(unittest.TestCase):
    def test_all_gpio_states(self):
        for state in range(256):
            c = prepare(candidate, 0)
            c.stack = [RETURN]
            c.r[3], c.r[1] = ENABLE, state
            c.mem[ENABLE] = c.mem[OEN] = state
            self.assertEqual(c.run(0xF71C), RETURN)
            self.assertEqual(
                (c.mem[ENABLE], c.mem[OEN], c.mem[COMPARE]),
                (state | 0x30, state & ~32, 10000 << 16),
            )
            self.assertEqual(c.mux, [(0x120, 25)])
            self.assertFalse(c.stack)

    def test_other_pins(self):
        for pin in range(0x500):
            if pin == 0x120:
                continue
            for pc, k in [(0xF5CA, 1), (0xF5EA, 2)]:
                c = CPU(candidate)
                c.r[3] = pin
                self.assertEqual(c.run(pc), pc + 4)
                self.assertEqual((c.r[k], c.r[3]), (pin, pin << 16))
                self.assertNotIn(COMPARE, c.mem)

    def test_register_writes(self):
        for port in range(256):
            for start in (0xEE7C, 0xFC68, 0xF77A, 0xF7C4):
                r, c, same = (
                    prepare(ref, port),
                    prepare(candidate, port),
                    prepare(base, port),
                )
                for item in (r, c, same):
                    direct(item, start)
                self.assertEqual((c.mem, c.stack, c.r[:14]), (r.mem, r.stack, r.r[:14]))
                self.assertEqual(c.r[:14], same.r[:14])
                self.assertEqual(
                    c.mem[COMPARE], (10000 << 16) + (100 if same.mem[PB] & 32 else 0)
                )

    def test_modes(self):
        for gate in [0, 1]:
            for port in range(256):
                r, c = prepare(base, port), prepare(candidate, port)
                for mode in [1, 0] + [2] * 12 + [3] * 8 + [0, 1]:
                    c.mem[PB] = r.mem[PB] ^ 32
                    for cpu in (r, c):
                        cpu.mem[GATE] = gate
                        cpu.r[:3] = [mode, 0x120, COUNT]
                        cpu.r[14] = RETURN
                        self.assertEqual(cpu.run(0xF590, (RETURN,)), RETURN)
                        self.assertFalse(cpu.stack)
                    self.assertEqual(
                        c.mem[COMPARE], (10000 << 16) + (100 if r.mem[PB] & 32 else 0)
                    )

    def test_blink(self):
        for pc, on in [(0xF566, 1), (0xF54A, 0), (0xF5EA, 1), (0xF5CA, 0)]:
            c = CPU(candidate)
            c.r[3] = 0x120
            if pc >= 0xF5CA:
                c.stack.append(RETURN)
            self.assertEqual(c.run(pc), RETURN)
            self.assertEqual(c.mem[COMPARE], (10000 << 16) + 100 * on)
            self.assertFalse(c.stack)
            if pc < 0xF5CA:
                self.assertIn(0xF506, c.trace)


def build_home(out):
    assert (
        b.sha256(candidate)
        == "6db82d63f8d3652ec7479e15033ec884e0868f05d55c1d715925d05191ad6976"
    )
    if (
        not unittest.TextTestRunner()
        .run(unittest.defaultTestLoader.loadTestsFromTestCase(LedTests))
        .wasSuccessful()
    ):
        raise RuntimeError("Home LED simulation failed")
    out.mkdir(exist_ok=True)
    for name, data in [
        ("elite-home1.image.bin", candidate),
        ("previous.image.bin", current),
        ("previous.tail.bin", tail),
    ]:
        path = out / name
        save(path, data)
        print(name, len(data), b.sha256(data))
    assert not (out / "elite-home1.tail.bin").exists()
    print(
        "LED vs Switch1 Elite changed bytes",
        sum(a != z for a, z in zip(base, candidate)),
    )


def save(path, data):
    if not path.exists():
        with path.open("xb") as f:
            f.write(data)
    if path.read_bytes() != data:
        raise RuntimeError(
            f"Different file already exists at {path}. Use a clean output directory."
        )
