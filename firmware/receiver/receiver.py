"""Paired install and rollback for exactly one measured receiver layout.
Default is simulation. Never accesses hardware without explicit --execute.
"""

from build import d, u, stock, imagefile, root
import argparse, struct, time


def check(ok, why):
    if not ok:
        raise RuntimeError(why)


ap = argparse.ArgumentParser()
mode = ap.add_mutually_exclusive_group()
mode.add_argument("--fast", action="store_true", help="Desktop to 500 Hz trial")
mode.add_argument(
    "--desktop",
    action="store_true",
    help="transition between verified feedback and desktop with smooth scrolling",
)
mode.add_argument(
    "--smooth",
    action="store_true",
    help="transition between feedback and negotiated high-resolution scrolling",
)
mode.add_argument(
    "--feedback",
    action="store_true",
    help="transition between the mouse trial and the five-button feedback build",
)
mode.add_argument(
    "--mouse",
    action="store_true",
    help="transition between startup and mouse receiver images",
)
ap.add_argument("--execute", choices=["install", "rollback"])
args = ap.parse_args() if __name__ == "__main__" else ap.parse_args([])
if args.fast:
    args.desktop = True
startup = imagefile.read_bytes()
check(
    d.sha256(startup)
    == "360c986f7e9bc66fbeab48bad2127f0125dd73e082356323f7496d1aa6baef4a",
    "unexpected startup image",
)
if args.smooth or args.desktop:
    current = (imagefile.parent / "mouse/feedback.bin").read_bytes()
    candidate = (imagefile.parent / "mouse/smooth.bin").read_bytes()
    check(
        d.sha256(current)
        == "dd9ff322a4403c4ba57266d920f5a59eb1ee319f2f08105da1ddb379c6a0e07b",
        "unexpected feedback image",
    )
    check(
        d.sha256(candidate)
        == "f81b726cba47def01763cca2d5053a3c506ffd85d5fac4285689817fdbfb65ff",
        "unexpected smooth image",
    )
    if args.desktop:
        current += b"\xff" * 4096
        candidate = (imagefile.parent / "mouse/desktop.bin").read_bytes()
        check(
            d.sha256(candidate)
            == "36da7accabe291f26e6c298ef9bdea9237a06ba4a0c8ae187ccbc73ad834b0e9",
            "unexpected desktop image",
        )
        if args.fast:
            current = candidate
            candidate = (imagefile.parent / "mouse/fast.bin").read_bytes()
            check(
                d.sha256(candidate)
                == "675c333a5535ea893b1535dd964b74eb6a2eda7f7f3e6b2c3365639d409471e6",
                "unexpected 500 Hz image",
            )
elif args.mouse or args.feedback:
    current = startup
    candidate = (imagefile.parent / "mouse/receiver.bin").read_bytes()
    check(
        d.sha256(candidate)
        == "4b1bb3025b41fe23ded1e216ec79da311911a187f91c0f3a1567c630ec384aff",
        "unexpected mouse image",
    )
    if args.feedback:
        current = candidate
        candidate = (imagefile.parent / "mouse/feedback.bin").read_bytes()
        check(
            d.sha256(candidate)
            == "dd9ff322a4403c4ba57266d920f5a59eb1ee319f2f08105da1ddb379c6a0e07b",
            "unexpected feedback image",
        )
else:
    current = (root.parent / "build/switch125.bin").read_bytes()
    candidate = startup
    check(
        d.sha256(current)
        == "83eb65504b1ffee6eaa979c6bebd812e9a37af2c3142c2ede7c9f261d188a57a",
        "unexpected legacy image",
    )
check(candidate[:4096] == current[:4096] and len(current) == len(candidate), "layout")
check(
    d.fix_dongle_checksums(bytearray(candidate[: d.IMAGE_SIZE]))
    == candidate[: d.IMAGE_SIZE],
    "integrity",
)
blank = b"\xff" * 4096
end = 0x5000 + len(current)
check(end == (0x11000 if args.desktop else 0x10000), "unexpected image end")
neighbor = b"\xff" * (0x12000 - end)
sectors = (
    [0x10000, 0xF000, 0xD000, 0xE000]
    if args.desktop
    else [0xF000, 0xD000, 0xE000]
    if args.smooth
    else [0xF000, 0xE000]
    if args.feedback
    else [0xF000, 0x6000, 0xE000]
)


def block(img, a):
    return img[a - 0x5000 : a - 0x4000]


assert [
    x for x in range(0x5000, end, 4096) if block(current, x) != block(candidate, x)
] == sorted(sectors)
assert sum(x != y for x, y in zip(current, candidate)) == (
    1262
    if args.fast
    else 3306
    if args.desktop
    else 660
    if args.smooth
    else 1090
    if args.feedback
    else 809
    if args.mouse
    else 2394
)


def program(pad, restore):
    check(pad.identify() == d.LOGICAL_PID, "wrong receiver")
    check(
        d.sha256(pad.read_range(0, 0x5000)) == d.STOCK_BOOTLOADER_SHA256,
        "unexpected bootloader",
    )
    u.validate_update_metadata(pad.read_range(0x12000, u.METADATA_LEN), 0x12000)
    check(
        pad.read_range(0x13000, len(stock)) == stock,
        "factory recovery copy missing or different",
    )
    src, dst = (candidate, current) if restore else (current, candidate)
    check(
        pad.read_range(0x5000, len(src)) == src,
        "active image differs, stopping before erase",
    )
    check(pad.read_range(end, len(neighbor)) == neighbor, "unexpected neighboring data")
    # Remove the checksum-bearing sector before changing the unchecked extension,
    # so the factory recovery image is available until the final commit.
    pad.erase_sector(0xE000)
    check(pad.read_range(0xE000, 4096) == blank, "guard erase did not verify")
    for addr in sectors:
        data = block(dst, addr)
        check(addr in sectors and len(data) == 4096, "sector not allowed")
        print(f"Sector {addr:#06x}", flush=True)
        if addr != 0xE000:
            pad.erase_sector(addr)
        check(pad.read_range(addr, 4096) == blank, "erase verify failed")
        offsets = range(0, 4096, u.WRITE_CHUNK)
        for off in sorted(
            offsets,
            key=lambda k: addr + k <= d.CHECKSUM_ADDR < addr + k + u.WRITE_CHUNK,
        ):
            chunk = data[off : off + u.WRITE_CHUNK]
            if chunk != b"\xff" * len(chunk):
                pad.write_chunk(addr + off, chunk)
        check(pad.read_range(addr, 4096) == data, "sector readback failed")
    check(pad.read_range(0x5000, len(dst)) == dst, "full readback failed")
    check(pad.read_range(end, len(neighbor)) == neighbor, "neighbor readback failed")
    print("Full readback matched", d.sha256(dst))


def connect():
    import hid

    devices = hid.enumerate(d.VID)
    check(len(devices) == 1, "only the idle U2W receiver should be attached")
    dev = devices[0]
    if dev["product_id"] == d.APP_PID:
        h = hid.device()
        h.open_path(dev["path"])
        try:
            pkt = bytes([d.APP_REPORT_OUT]) + struct.pack(
                "<BHHHHII", u.CLASS, u.CMD_IDENTIFY, 0, 0, 0, 0, 0
            ).ljust(63, b"\0")
            check(h.write(pkt) == 64, "identify failed")
            r = bytes(h.read(64, 1500))
            check(
                len(r) >= 20
                and r[:2] == bytes([d.APP_REPORT_IN, u.CLASS])
                and struct.unpack_from("<H", r, 18)[0] == d.LOGICAL_PID,
                "wrong logical receiver",
            )
            h.write(d.JUMP_BOOT_PKT)
        finally:
            h.close()
        for _ in range(50):
            time.sleep(0.2)
            if d.try_find_boot_device():
                break
        time.sleep(0.35)
    info = d.try_find_boot_device()
    check(info is not None, "receiver boot mode absent")
    return u.BootPad(info)


class Simulation:
    def __init__(self, src):

        self.flash = bytearray(b"\xff" * 0x20000)
        # Use an erased mock boot region. Only simulate() substitutes its digest.
        self.flash[0x5000:end] = src
        self.flash[0x13000 : 0x13000 + len(stock)] = stock
        self.cuts = self.recovery = 0

    def identify(self):
        return d.LOGICAL_PID

    def read_range(self, a, n):
        return bytes(self.flash[a : a + n])

    def erase_sector(self, a):
        assert a in sectors
        self.flash[a : a + 4096] = blank
        self.verify()

    def write_chunk(self, a, v):
        assert (a & ~4095) in sectors and a % 32 == 0 and len(v) == 32
        assert self.flash[a : a + 32] == b"\xff" * 32
        self.flash[a : a + 32] = v
        self.verify()

    def verify(self):
        # Check each transaction boundary against the observed boot decision.
        from boot_model import bootloader_accepts

        self.cuts += 1
        assert self.flash[0x5000:0x6000] == current[:4096]
        if bootloader_accepts(self.flash, 0x5000):
            actual = self.read_range(0x5000, len(current))
            assert actual in (current, candidate)
        else:
            assert bootloader_accepts(self.flash, 0x13000)
            self.recovery += 1


def simulate():
    from unittest.mock import patch

    with patch.object(d, "STOCK_BOOTLOADER_SHA256", d.sha256(bytes([255]) * 0x5000)):
        simulate_transactions()


def simulate_transactions():
    for restore in [False, True]:
        p = Simulation(candidate if restore else current)
        program(p, restore)
        print("Simulated transaction boundaries", p.cuts, "using staging", p.recovery)
    for off in [
        0,
        0x5018,
        0x6B60,
        0x6CC2,
        0xEF10,
        0xFA20,
        0x10000,
        0x11000,
        0x12000,
        0x13000,
    ]:
        p = Simulation(current)
        p.flash[off] ^= 1
        try:
            program(p, False)
        except (RuntimeError, ValueError):
            assert not p.cuts
        else:
            raise AssertionError("unexpected image accepted")
    print("Simulation passed, including ten preflight rejection cases")


if __name__ == "__main__":
    if args.execute is None:
        simulate()
    else:
        pad = connect()
        try:
            program(pad, args.execute == "rollback")
        finally:
            pad.close()
