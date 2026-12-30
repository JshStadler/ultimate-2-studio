# SPDX-License-Identifier: GPL-3.0-or-later
"""Offline U2W edition 1 display-only timeout. Built on the verified Home build."""

import struct
import unittest

import dim_elite as dm
from dim_elite import b, led

if not __debug__:
    raise RuntimeError("Checks required")
orig = dm.candidate
assert (
    b.sha256(orig)
    == "6db82d63f8d3652ec7479e15033ec884e0868f05d55c1d715925d05191ad6976"
)
buf = bytearray(orig)
SLOT, INIT, STATE = 0xCE00, 0xCE30, 0x847E58


def put(off, old, repl):
    assert len(repl) == len(old) and buf[off : off + len(old)] == old
    buf[off : off + len(old)] = repl


def h(*ops):
    return struct.pack("<" + "H" * len(ops), *ops)


def u(i):
    return struct.pack("<I", i)


# Reserve 4 bytes immediately above the initial descending stack. The previously
# installed Switch 2 Elite stack was 24 bytes lower than the Switch 1 Elite stack.
assert struct.unpack_from("<I", dm.current, 0xD4)[0] <= STATE
put(0xD4, u(STATE + 4), u(STATE))
# UART cmd 4 sends 9 bytes every 480000 x 16 MHz ticks. Its LED index at
# position 4 is independent of the active mapping. 0/1/2 light LEDs, 6 blanks.
assert orig[0x878:0x87C] == u(480000)
assert orig[0x7D8:0x7DA] == h(0x4120)
assert orig[0x806:0x80C] == h(0xA004, 0x0669, 0xA209)
assert orig[0x8A74:0x8AB0] == dm.stock[0x8A74:0x8AB0]
# Call at 07d4 executes from RAM, before the UART cmd 4 payload is sent.
put(0x7D4, led.call(0x7D4, 0xDA74), led.call(0x7D4, SLOT))
# Initialise at boot, and preserve the original call to the Elite UART init.
put(0xD8EE - 0x5000, led.call(0xD8EE, 0xC06C), led.call(0xD8EE, INIT))
display = (
    h(0x6500)
    + led.call(SLOT + 2, 0xDA74)  # save LR and ask stock for selected slot
    + h(
        0x0B08,
        0x4819,
        0x0288,
        0xC003,  # 06 load state ptr, previous byte, cmp, beq 16
        0x4018,
        0xA242,
        0x405A,
        0x6D00,  # 0e store new slot + 66 remaining frames, return
        0x485A,
        0xAA00,
        0xC002,  # 16 count == 0? branch to 22
        0xBA01,
        0x405A,
        0x6D00,  # 1c count-- and return actual LED index
        0xA006,
        0x6D00,
        0x06C0,
    )
    + u(STATE)
)  # 22 off, return, pad, literal at 28
init = (
    h(0x6500, 0x0B03, 0xA206, 0x501A)
    + led.call(INIT + 8, 0xC06C)
    + h(0x6D00, 0x06C0)
    + u(STATE)
)
assert len(display) == 44 and len(init) == 20
assert 0xCCFC < SLOT < INIT < INIT + len(init) <= b.CAVE_FLASH_END
for pc, data in ((SLOT, display), (INIT, init)):
    put(pc - 0x5000, bytes(len(data)), data)
image = b.validate_and_fix_image(buf, dm.stock, fix_sums=True)
assert b.validate_and_fix_image(bytearray(image), dm.stock, fix_sums=False) == image
assert image[0x17A68:] == orig[0x17A68:]
assert image[dm.span(0xCC00, 252)] == orig[dm.span(0xCC00, 252)]
assert image[dm.span(0xF500, 0x700)] == orig[dm.span(0xF500, 0x700)]


# Execute the emitted TC32 instructions. The original slot getter and the
# original UART init are modeled as calls that can clobber scratch registers.
def run(mem, slot=None):
    pc = 0xD8EE if slot is None else 0x7D4
    stop = pc + 4
    regs = [0x55] * 16
    stack = []
    eq = False
    targets = []

    def read(p, n):
        i = p if p < 0x1000 else p - 0x5000
        return int.from_bytes(image[i : i + n], "little")

    for _ in range(32):
        if pc == stop:
            assert not stack and regs[4:14] == [0x55] * 10
            assert targets == ([0xC06C] if slot is None else [0xDA74])
            return regs[0]
        if pc in (0xDA74, 0xC06C):
            targets.append(pc)
            regs[:4] = [slot, 777, 888, 999]
            pc = regs[14]
            continue
        op = read(pc, 2)
        nxt = pc + 2
        reg = (op >> 8) & 7
        if op == 0x6500:
            stack.append(regs[14])
        elif op == 0x6D00:
            nxt = stack.pop()
        elif op >> 11 == 18:
            lo = read(pc + 2, 2)
            assert lo >> 11 == 19
            delta = ((op & 2047) << 11) + (lo & 2047)
            regs[14] = pc + 4
            nxt = pc + 4 + 2 * (delta - (1 << 22 if delta >= 1 << 21 else 0))
        elif op >> 11 == 1:
            regs[reg] = read(((pc + 4) & ~3) + 4 * (op & 255), 4)
        elif op >> 11 in (8, 9, 10):
            n = 4 if op >> 11 == 10 else 1
            addr = regs[(op >> 3) & 7] + n * ((op >> 6) & 31) - STATE
            assert 0 <= addr <= 4 - n
            if op >> 11 == 9:
                regs[op & 7] = mem[addr]
            else:
                mem[addr : addr + n] = regs[op & 7].to_bytes(n, "little")
        elif op >> 11 == 20:
            regs[reg] = op & 255
        elif op >> 11 == 23:
            regs[reg] -= op & 255
        elif op >> 11 == 21:
            eq = regs[reg] == (op & 255)
        elif op & 0xFFC0 == 0x0280:
            eq = regs[op & 7] == regs[(op >> 3) & 7]
        elif op >> 8 == 0xC0:
            if eq:
                nxt = pc + 4 + 2 * (op & 255)
        else:
            raise ValueError(hex(op))
        pc = nxt
    raise RuntimeError("hook did not return")


def build_timeout(out):
    assert (
        b.sha256(image)
        == "853188c90156518972907d50e03a9a179c68cd40e84482234dd5277b15a9492c"
    )
    for fill in range(256):
        m = bytearray([fill] * 4)
        run(m)
        assert m == u(6)
    for start in (0, 1, 2, 6):
        for dst in (0, 1, 2, 6):
            for delay in (1, 2, 33, 66, 67, 68, 512):
                run(m)
                last, count = 6, 0
                for val in [start] * delay + [dst] * 160 + [6, 0, 2, 1, 6, 1, 2] * 3:
                    if last != val:
                        last, count = val, 67
                    assert run(m, val) == (val if count else 6)
                    count = max(0, count - 1)
                    assert m == bytes([last, count, 0, 0])
    for before, after in [(orig, image), (image, orig)]:
        device = bytearray(before.ljust(b.ERASE_END - b.APP_START, b"\xff"))
        sectors = []
        for addr in [*range(0x6000, b.ERASE_END, 4096), 0x5000]:
            part = dm.span(addr, 4096)
            expect = b.expected_sector_bytes(after, addr)
            if device[part] == expect:
                continue
            sectors.append(addr)
            device[part] = b"\xff" * 4096
            for off in range(0, 4096, b.WRITE_CHUNK):
                d = expect[off : off + b.WRITE_CHUNK]
                device[dm.span(addr + off, len(d))] = d
        assert device == after.ljust(len(device), b"\xff")
        assert sectors == [0xC000, 0xD000, 0x1C000, 0x5000]
    from unittest.mock import patch

    with patch.object(dm, "candidate", image):
        assert (
            unittest.TextTestRunner()
            .run(unittest.defaultTestLoader.loadTestsFromTestCase(dm.LedTests))
            .wasSuccessful()
        )
    print("Init, 112 transition scenarios, Home PWM, rollback and sector checks passed")
    print("Target", b.sha256(image))
    path = out / "elite-home1-profile2s.image.bin"
    dm.save(path, image)
