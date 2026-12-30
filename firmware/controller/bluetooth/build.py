"""Offline only. Build from the installed startup pair. No device access."""

from pathlib import Path
import re, sys, tempfile, subprocess, struct

root = Path(__file__).resolve().parent
repo = root.parents[1]
work = repo / "build"
sys.path.insert(0, str(repo / "wireless"))
from build_wireless import boot, call, target

if not __debug__:
    raise RuntimeError("Assertions required")
src = work / "startup"
base = (src / "pad.bin").read_bytes()
tag = (src / "pad.tail.bin").read_bytes()
assert (
    boot.sha256(base)
    == "2f8d1afbf74b210c732d4c73a39c795e9eacc43548c8f6bdbdebcec4a240c064"
)
assert (
    boot.sha256(tag)
    == "7e8cb1095e3d6cb13f3409330353f486bd31598df53f24560be002cee3380c30"
)
assert len(tag) == 36
stock = boot.load_stock_image(repo / "inputs/u2w-stock-v1.10.image.bin")
app = bytearray(base)


def patch(pc, old, new):
    i = pc - 0x5000
    assert app[i : i + len(old)] == old and len(old) == len(new), hex(pc)
    app[i : i + len(old)] = new


def redirect(pc, old, new):
    patch(pc, call(pc, old), call(pc, new))
    assert target(pc, app[pc - 0x5000 : pc - 0x5000 + 4]) == new


# Keep the existing RF tag. Append a private four-column table, then code.
tail = tag + bytes((2, 4, 1, 3))
start = 0x28800 + len(tail)
with tempfile.TemporaryDirectory() as tmp:

    def tc(tool, *args):
        return subprocess.check_output(["tc32-elf-" + tool, *args], cwd=tmp).decode(
            "ascii", "replace"
        )

    tc(
        "gcc",
        "-std=gnu99",
        "-Os",
        "-Wall",
        "-Werror",
        "-ffreestanding",
        "-fno-builtin",
        "-c",
        str(root / "bt.c"),
        "-o",
        "bt.o",
    )
    tc("objcopy", "-O", "binary", "-j", ".text", "bt.o", "bt.bin")
    code = bytearray((Path(tmp) / "bt.bin").read_bytes())
    sym = {
        name: start + int(off, 16)
        for off, name in re.findall(r"^([0-9a-f]+) T (\w+)", tc("nm", "bt.o"), re.M)
    }
    dest = dict(
        scan=0xA328, mirror=0xCF64, s2_cfg_load_bt=0xB974, s2_cfg_save_bt=0xBA56
    )
    sites = re.findall(
        r"^([0-9a-f]+)\s+(R_\w+)\s+(\w+)", tc("objdump", "-r", "bt.o"), re.M
    )
    assert sorted(x[2] for x in sites) == sorted([*dest, "s2_cfg_load_bt"])
    for off, kind, name in sites:
        k = int(off, 16)
        assert kind == "R_TC32_CALL" and code[k : k + 4] == call(0, 0)
        code[k : k + 4] = call(start + k, dest[name])
        assert target(start + k, code[k : k + 4]) == dest[name]
    tail += code
assert len(tail) <= boot.TAIL_SIZE
assert base[0x5536:0x553C].hex() == "310803a102a2"
patch(0xA5FC, struct.pack("<I", 0xC24C), struct.pack("<I", 0x28824))
patch(0xA538, bytes.fromhex("03a1"), bytes.fromhex("04a1"))
redirect(0xA53C, 0xA328, sym["face_bt"])
redirect(0xDA64, 0xCF64, sym["restore_bt"])
# Set the native dirty flag instead of persisting the mirror. Both deferred
# writers now save only the two bits using the redundant v6 configuration.
assert base[0x8CFE:0x8D06].hex() == "01a2140b1a401180"
patch(0xDCF6, bytes.fromhex("1880c006"), bytes.fromhex("0280c006"))
for site in (0xEEBE, 0xFCBE):
    redirect(site, 0xE930, sym["remember_bt"])
app = boot.validate_and_fix_image(app, stock, fix_sums=True)
assert boot.validate_and_fix_image(bytearray(app), stock, fix_sums=False) == app
assert app[0x17A68:] == base[0x17A68:] and tail.startswith(tag)
old = (base + tag).ljust(len(base) + boot.TAIL_SIZE, b"\xff")
new = (app + tail).ljust(len(old), b"\xff")
for a, b in [(old, new), (new, old)]:
    sim = bytearray(a)
    plan = [k for k in range(0, len(a), 4096) if a[k : k + 4096] != b[k : k + 4096]]
    print("sectors", [hex(k + 0x5000) for k in plan])
    assert plan == [0x5000, 0x8000, 0x9000, 0xA000, 0x17000, 0x23000]
    for i in plan:
        sim[i : i + 4096] = boot.expected_sector_bytes(
            b[: len(base)], i + 0x5000, b[len(base) :]
        )
    assert sim == b
out = work / "bluetooth"
out.mkdir(exist_ok=True)
for name, data in [("pad", app), ("pad.tail", tail)]:
    print(name, len(data), boot.sha256(data))
    (out / (name + ".bin")).write_bytes(data)
print("PASS: linked calls and offline forward / reverse sector simulations")
