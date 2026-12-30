# SPDX-License-Identifier: GPL-3.0-or-later
"""Build only. No USB access. Input is the previously verified dim + timeout image."""

import argparse, json, re, struct, subprocess, sys, tempfile
from pathlib import Path

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root.parent / "vendor/u2w/tools"))
import u2w_boot as boot

if not __debug__:
    raise RuntimeError("Run with assertions enabled")


def call(pc, dst):
    d = dst - pc - 4
    assert d % 2 == 0 and -(1 << 22) <= d < 1 << 22
    return struct.pack("<HH", 0x9000 | ((d >> 12) & 2047), 0x9800 | ((d >> 1) & 2047))


def target(at, code):
    a, b = struct.unpack("<HH", code)
    assert (a >> 11, b >> 11) == (18, 19)
    k = ((a & 2047) << 11) | (b & 2047)
    return at + 4 + 2 * (k - (1 << 22) if k >= 1 << 21 else k)


def build(stock, base, preset):
    assert (
        boot.sha256(base)
        == "853188c90156518972907d50e03a9a179c68cd40e84482234dd5277b15a9492c"
    )
    assert boot.validate_and_fix_image(bytearray(base), stock, fix_sums=False) == base
    assert set(preset) == {"format", "lowBatteryPercent", "bluetoothProfiles"}
    assert preset["format"] == "u2w-1.10-v1"
    warn = preset["lowBatteryPercent"]
    bt = preset["bluetoothProfiles"]
    assert type(warn) == int and warn in range(5, 41, 5) and type(bt) == bool
    with tempfile.TemporaryDirectory() as tmp:

        def tool(cmd, *args):
            return subprocess.check_output(["tc32-elf-" + cmd, *args], cwd=tmp).decode(
                "ascii", "replace"
            )

        tool(
            "gcc",
            "-Os",
            "-ffreestanding",
            "-fno-builtin",
            "-std=gnu99",
            "-Wall",
            "-Werror",
            "-DWARN=" + str(warn),
            *(["-DMIRROR"] if bt else []),
            "-c",
            str(root / "wireless.c"),
            "-o",
            "code.o",
        )
        tool("objcopy", "-O", "binary", "-j", ".text", "code.o", "code.bin")
        code = bytearray((Path(tmp) / "code.bin").read_bytes())
        # Resolve the chip's 16-bit direct calls explicitly. Absolute symbols
        # passed to GNU ld can introduce incompatible 32-bit veneers.
        sites = re.findall(
            r"^([0-9a-f]+)\s+(R_\w+)\s+(\w+)", tool("objdump", "-r", "code.o"), re.M
        )
        dest = {"slot_led": 0xCE00}
        if bt:
            dest.update(read_pc=0xE838, fill=0x135DC)
        assert len(sites) == len(dest) and {s[2] for s in sites} == set(dest)
        for off, kind, name in sites:
            k = int(off, 16)
            assert kind == "R_TC32_CALL" and code[k : k + 4] == call(0, 0)
            pc = 0xCD00 + k
            code[k : k + 4] = call(pc, dest[name])
            assert target(pc, code[k : k + 4]) == dest[name]
        sym = {
            n: int(a, 16)
            for a, n in re.findall(r"^([a-f0-9]+) T (\w+)", tool("nm", "code.o"), re.M)
        }
        assert sym["display"] == 0 and 0 < len(code) <= 256
        assert ("mirror" in sym) == bt
    app = bytearray(base)

    def patch(off, orig, data):
        assert len(orig) == len(data) and app[off : off + len(orig)] == orig
        app[off : off + len(data)] = data

    patch(0x7D00, bytes(len(code)), code)
    patch(0x7D4, call(0x7D4, 0xCE00), call(0x7D4, 0xCD00))
    if bt:
        # Only the stock Android load path. Skip both immediate and delayed
        # slot saves on BT. Leave the Windows save branch at dd1e intact.
        patch(
            0xDA64 - 0x5000, call(0xDA64, 0xE858), call(0xDA64, 0xCD00 + sym["mirror"])
        )
        assert app[0x8CF2:0x8CF6] == bytes.fromhex("00a813c1")
        assert app[0x8D2A:0x8D2E] == call(0xDD2A, 0xDAB4)
        patch(
            0x8CF6,
            call(0xDCF6, 0xD54C),
            struct.pack("<HH", 0x8000 + (0xDD2A - 0xDCFA) // 2, 0x06C0),
        )
    image = boot.validate_and_fix_image(app, stock, fix_sums=True)
    assert boot.validate_and_fix_image(bytearray(image), stock, fix_sums=False) == image
    assert image[0x17A68:] == base[0x17A68:]
    assert (
        image[0x7C00:0x7D00] == base[0x7C00:0x7D00]
        and image[0x7E00:0x7E44] == base[0x7E00:0x7E44]
    )
    assert target(0x7D4, image[0x7D4:0x7D8]) == 0xCD00
    if not bt:
        assert image[0x8000:0x17000] == base[0x8000:0x17000]
    return image


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("stock", type=Path)
    ap.add_argument("base", type=Path)
    ap.add_argument("preset", type=Path)
    ap.add_argument("out", type=Path)
    args = ap.parse_args()
    data = build(
        boot.load_stock_image(args.stock),
        args.base.read_bytes(),
        json.loads(args.preset.read_text(encoding="utf-8-sig")),
    )
    if args.out.exists():
        assert args.out.read_bytes() == data
    else:
        with args.out.open("xb") as f:
            f.write(data)
    print("Verified offline", boot.sha256(data))
