"""Opt-in one-attachment Xbox 360 USB identity for pinned input images."""

from pathlib import Path
import sys, tempfile, subprocess

root = Path(__file__).resolve().parent
repo = root.parents[1]
sys.path.insert(0, str(repo / "wireless"))
from build_wireless import boot, call, target

if not __debug__:
    raise RuntimeError("Keep assertions enabled")
stock = boot.load_stock_image(repo / "inputs/u2w-stock-v1.10.image.bin")
base = boot.APP_START
hooks = {
    0xA3CA: (0xA328, "scan_four"),
    0xA19A: (0x10C28, "cfg_hook"),
    0xA1A4: (0x10CC4, "dev_hook"),
}


def assemble(old, pool):
    dev = bytearray(old[0x1BE80 - base : 0x1BE92 - base])
    assert dev == bytes.fromhex("1201000200000008c82d0b31140101020301")
    dev[4:7] = bytes.fromhex("ffffff")
    dev[8:12] = bytes.fromhex("5e048e02")
    # Keep the controller's own endpoint numbers, capability block and timing.
    cfg = bytearray(old[0x1BBBC - base : 0x1BBBC - base + 49])
    assert cfg[:18] == bytes.fromhex("09026a0003010080fa0904000002ff5d0100")
    cfg[2:5] = bytes([len(cfg), 0, 1])
    with tempfile.TemporaryDirectory() as temp:
        d = Path(temp)

        def tc(name, *args):
            return subprocess.check_output(["tc32-elf-" + name, *args], cwd=d)

        (d / "device.bin").write_bytes(dev)
        (d / "config.bin").write_bytes(cfg)
        tc("gcc", "-c", root / "wired.s", "-o", "wired.o")
        tc(
            "ld",
            "-N",
            "--defsym",
            f"wired_pool={pool}",
            "-T",
            root / "pad.ld",
            "wired.o",
            "-o",
            "wired.elf",
        )
        syms = {
            name: int(addr, 16)
            for addr, kind, name in (
                x.split() for x in tc("nm", "wired.elf").decode().splitlines()
            )
            if kind == "T"
        }

        def section(name):
            tc("objcopy", "-O", "binary", "-j", "." + name, "wired.elf", name + ".bin")
            return (d / (name + ".bin")).read_bytes()

        return section("select"), section("hooks"), syms


def attach(old, prefix):
    pool = boot.APP_END + len(prefix)
    assert pool % 4 == 0
    selector, body, syms = assemble(old, pool)
    assert len(selector) == 28 and len(prefix) + len(body) <= boot.TAIL_SIZE
    app = bytearray(old)
    app[0xA3DE - base : 0xA3FA - base] = selector
    for pc, (original, name) in hooks.items():
        pos = pc - base
        assert target(pc, old[pos : pos + 4]) == original
        assert pool <= syms[name] < syms["cols"]
        app[pos : pos + 4] = call(pc, syms[name])
        assert target(pc, app[pos : pos + 4]) == syms[name]
    image = boot.validate_and_fix_image(app, stock, fix_sums=True)
    assert boot.validate_and_fix_image(bytearray(image), stock, fix_sums=False) == image
    allowed = set(range(0xA3DE, 0xA3FA)) | set(range(0x1CA60, 0x1CA68))
    for pc in hooks:
        allowed.update(range(pc, pc + 4))
    assert all(
        a == b or pc in allowed
        for pc, (a, b) in enumerate(zip(old, image, strict=True), base)
    )
    return bytes(image), prefix + body, syms
