"""Test the actual installation code entirely in memory. No HID device is opened."""

import sys, contextlib, io
from unittest.mock import patch
import controller as c
from build import build, verify


class Sim:
    def __init__(self, data):
        self.data = bytearray(data)
        self.erased = []

    def identify(self):
        return 0x6012

    def read_range(self, a, n, **kw):
        if a < c.boot.APP_START or a >= c.boot.ERASE_END:
            return bytes([255]) * n
        i = a - c.boot.APP_START
        return bytes(self.data[i : i + n])

    def erase_sector(self, a):
        assert a in c.allowed and a not in self.erased
        self.erased.append(a)
        self.write_chunk(a, bytes([255]) * 4096)

    def write_chunk(self, a, b):
        assert (a & ~4095) in self.erased and (a + len(b) - 1) & ~4095 == a & ~4095
        i = a - c.boot.APP_START
        self.data[i : i + len(b)] = b

    def close(self):
        pass


def simulate(rollback, offset):
    invalid = offset is not None
    src, dst = (c.after, c.before) if rollback else (c.before, c.after)
    sim = Sim(c.full(src))
    if invalid:
        sim.data[offset] ^= 1
    stream = io.StringIO()
    with (
        patch.object(c.boot, "BootPad", Sim),
        patch.object(c.flash, "BootPad", lambda info: sim),
        patch.object(c.flash, "find_boot_device", lambda p: {"path": "SIMULATION"}),
        patch.object(
            c.flash, "BOOTLOADER_SHA256", c.boot.sha256(bytes([255]) * c.boot.APP_START)
        ),
        patch.object(Sim, "read_range", Sim.read_range),
        patch.object(Sim, "erase_sector", Sim.erase_sector),
        patch.object(sys, "argv", []),
        contextlib.redirect_stdout(stream),
        contextlib.redirect_stderr(stream),
    ):
        try:
            assert c.run(rollback, True) == 0 and not invalid
        except RuntimeError as e:
            assert invalid and "unexpected installed" in str(e)
    if invalid:
        assert not sim.erased
    else:
        assert sim.data == c.full(dst) and set(sim.erased) == c.allowed
    print(
        "PASS: simulated",
        "rollback" if rollback else "install",
        "wrong source rejected" if invalid else "full readback",
        [hex(a) for a in sim.erased],
    )


if __name__ == "__main__":
    if not __debug__:
        raise RuntimeError("Assertions required")
    image, tail = build()
    assert (image, tail) == tuple(f.read_bytes() for f in c.after)
    for index in (
        0xD774,
        0x1B490 + 53 * 24 + 2,
        0x1C8DC,
        0x28800 + 920,
        0x28800 + 1244,
    ):
        broken = bytearray(image + tail)
        broken[index - 0x5000] ^= 1
        main = c.boot.validate_and_fix_image(
            broken[: len(image)],
            c.boot.load_stock_image(c.repo / "inputs/u2w-stock-v1.10.image.bin"),
            fix_sums=True,
        )
        try:
            verify(main, bytes(broken[len(image) :]))
        except AssertionError:
            pass
        else:
            raise AssertionError("damaged table passed")
    print("PASS: rejected corrupt references, permissions and constants")
    for rollback in (False, True):
        for invalid in (None, 0x8774, 0x16490, 0x178D4, 0x23801, 0x23800 + 922, -1):
            simulate(rollback, invalid)
