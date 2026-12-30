"""Add the link-loss handler to the Bluetooth profile build."""

from pathlib import Path
import re, sys, tempfile, subprocess, struct

root = Path(__file__).resolve().parent
repo = root.parents[1]
work = repo / "build"
sys.path.insert(0, str(repo / "wireless"))
from build_wireless import boot, call, target

if not __debug__:
    raise RuntimeError("Assertions required")
clean = work / "bluetooth"
pre = (clean / "pad.bin").read_bytes()
prefix = (clean / "pad.tail.bin").read_bytes()
assert (
    boot.sha256(pre)
    == "1a343d7d89f74a2424a99a981874d0afece9dca917f6338a6a8a695fba2de1d1"
)
assert (
    boot.sha256(prefix)
    == "bbd84c0ad15644a1abe8150c12cf1405a979bc84ea75b12864929279365eec60"
)
base, tag = pre, prefix
stock = boot.load_stock_image(repo / "inputs/u2w-stock-v1.10.image.bin")
app = bytearray(pre)


def patch(pc, old, new):
    i = pc - 0x5000
    assert app[i : i + len(old)] == old and len(old) == len(new), hex(pc)
    app[i : i + len(old)] = new


def redirect(pc, old, new):
    patch(pc, call(pc, old), call(pc, new))
    assert target(pc, app[pc - 0x5000 : pc - 0x5000 + 4]) == new


tail = prefix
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
        str(root / "recovery.c"),
        "-o",
        "recovery.o",
    )
    tc("objcopy", "-O", "binary", "-j", ".text", "recovery.o", "recovery.bin")
    code = bytearray((Path(tmp) / "recovery.bin").read_bytes())
    sym = {
        name: start + int(off, 16)
        for off, name in re.findall(
            r"^([0-9a-f]+) T (\w+)", tc("nm", "recovery.o"), re.M
        )
    }
    dest = dict(disconnect_hook=0xA754)
    sites = re.findall(
        r"^([0-9a-f]+)\s+(R_\w+)\s+(\w+)", tc("objdump", "-r", "recovery.o"), re.M
    )
    assert sorted(x[2] for x in sites) == sorted(dest)
    for off, kind, name in sites:
        k = int(off, 16)
        assert kind == "R_TC32_CALL" and code[k : k + 4] == call(0, 0)
        code[k : k + 4] = call(start + k, dest[name])
        assert target(start + k, code[k : k + 4]) == dest[name]
    tail += code
assert len(tail) <= boot.TAIL_SIZE
assert (
    base[0x84E0:0x84EA].hex() == "70650eec110d00a36b50"
)  # r1 is still the event pointer
assert sym == {"lost": start}
redirect(0xD4EA, 0xA754, sym["lost"])
# Return to the original entry points. No extra work on any radio iteration.
for pc, addr in [
    (0xD952, 0xDA3C),
    (0xD9AE, 0xD73C),
    (0xD9BA, 0x2BC),
    (0xDA4E, 0xCEF8),
    (0xD9DA, 0x28788),
]:
    assert app[pc - 0x5000 : pc - 0x5000 + 4] == call(pc, addr)
assert app[0x898A:0x89EC] == pre[0x898A:0x89EC]
assert app[0x8A1C:0x8A20] == struct.pack("<I", 1600000)
assert [
    pc
    for pc in range(0x5000, 0x287FC, 2)
    if app[pc - 0x5000 : pc - 0x5000 + 4] == call(pc, 0x28788)
] == [0xD9DA]
app = boot.validate_and_fix_image(app, stock, fix_sums=True)
assert boot.validate_and_fix_image(bytearray(app), stock, fix_sums=False) == app
assert app[0x17A68:] == base[0x17A68:] and tail.startswith(prefix)
assert all(
    i in range(0x84EA, 0x84EE) or i in range(0x17A60, 0x17A68)
    for i, (a, b) in enumerate(zip(app, pre))
    if a != b
)
print(
    "Pre-rest application restored apart from disconnect handler call and image checksums."
)
old = (base + tag).ljust(len(base) + boot.TAIL_SIZE, b"\xff")
new = (app + tail).ljust(len(old), b"\xff")
for a, b in [(old, new), (new, old)]:
    sim = bytearray(a)
    plan = [k for k in range(0, len(a), 4096) if a[k : k + 4096] != b[k : k + 4096]]
    print("sectors", [hex(k + 0x5000) for k in plan])
    assert plan == [0x8000, 0x17000, 0x23000]
    for i in plan:
        sim[i : i + 4096] = boot.expected_sector_bytes(
            b[: len(base)], i + 0x5000, b[len(base) :]
        )
    assert sim == b
out = work / "recovery"
out.mkdir(exist_ok=True)
for name, data in [("pad", app), ("pad.tail", tail)]:
    print(name, len(data), boot.sha256(data))
    (out / (name + ".bin")).write_bytes(data)
print("PASS: linked calls and offline forward / reverse sector simulations")
