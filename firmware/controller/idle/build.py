"""Add only the idle ring timer to the verified recovery pair."""

from pathlib import Path
import re, sys, tempfile, subprocess, struct

root = Path(__file__).resolve().parent
repo = root.parents[1]
work = repo / "build"
sys.path.insert(0, str(repo / "wireless"))
from build_wireless import boot, call, target

if not __debug__:
    raise RuntimeError("Assertions required")
src = work / "recovery"
clean = (src / "pad.bin").read_bytes()
prefix = (src / "pad.tail.bin").read_bytes()
assert (
    boot.sha256(clean)
    == "21d8275eea58eaf4ef651cf25c4b9fdb3a42452feb8086c1dcef34328a560762"
)
assert (
    boot.sha256(prefix)
    == "b2252ab6eb516fcb7d449334cb2375bdb75ff2cb07772d4c9cb57346af977549"
)
assert len(prefix) == 296
base, tag = clean, prefix
assert struct.unpack_from("<I", base, 0x1B61C - 0x5000)[0] + 26 <= 0x847FF8
assert all(
    not 0x847FF8 <= x < 0x848000 for (x,) in struct.iter_unpack("<I", clean + prefix)
)
stock = boot.load_stock_image(repo / "inputs/u2w-stock-v1.10.image.bin")
app = bytearray(clean)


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
        str(root / "lights.c"),
        "-o",
        "lights.o",
    )
    tc("objcopy", "-O", "binary", "-j", ".text", "lights.o", "lights.bin")
    code = bytearray((Path(tmp) / "lights.bin").read_bytes())
    sym = {
        name: start + int(off, 16)
        for off, name in re.findall(r"^([0-9a-f]+) T (\w+)", tc("nm", "lights.o"), re.M)
    }
    dest = dict(
        original_load=0xCEF8, load_mode=0xDA3C, status_copy=0x28764, activity=0x28788
    )
    sites = re.findall(
        r"^([0-9a-f]+)\s+(R_\w+)\s+(\w+)", tc("objdump", "-r", "lights.o"), re.M
    )
    assert {x[2] for x in sites} == set(dest), sites
    for off, kind, name in sites:
        k = int(off, 16)
        assert kind == "R_TC32_CALL" and code[k : k + 4] == call(0, 0)
        code[k : k + 4] = call(start + k, dest[name])
        assert target(start + k, code[k : k + 4]) == dest[name]
    tail += code
assert len(tail) <= boot.TAIL_SIZE
for pc, old, fn in [
    (0xD952, 0xDA3C, "init_quiet"),
    (0xD9DA, 0x28788, "maintenance"),
    (0xDA4E, 0xCEF8, "options"),
    (0x10492, 0x28764, "lights"),
]:
    redirect(pc, old, sym[fn])
assert app[0x898A:0x89DA] == clean[0x898A:0x89DA]
assert app[0x89DE:0x89EC] == clean[0x89DE:0x89EC]
assert app[0x9000:0xA000] == clean[0x9000:0xA000]
for pc, addr in [
    (0xD9AE, 0xD73C),
    (0xD9BA, 0x2BC),
    (0xD9CA, 0xEDE8),
    (0xEEBE, 0x2889E),
    (0xFCBE, 0x2889E),
]:
    assert app[pc - 0x5000 : pc - 0x5000 + 4] == call(pc, addr)
allowed = {
    i
    for a in (0xD952, 0xD9DA, 0xDA4E, 0x10492)
    for i in range(a - 0x5000, a - 0x5000 + 4)
}
assert all(i in allowed for i, (a, b) in enumerate(zip(app, clean)) if a != b)
print("PASS: original radio, mode, mapping and slot save calls restored")
print("Hooks", {k: hex(v) for k, v in sym.items()})
app = boot.validate_and_fix_image(app, stock, fix_sums=True)
assert boot.validate_and_fix_image(bytearray(app), stock, fix_sums=False) == app
assert app[0x17A68:] == base[0x17A68:] and tail.startswith(prefix)
old = (base + tag).ljust(len(base) + boot.TAIL_SIZE, b"\xff")
new = (app + tail).ljust(len(old), b"\xff")
for a, b in [(old, new), (new, old)]:
    sim = bytearray(a)
    plan = [k for k in range(0, len(a), 4096) if a[k : k + 4096] != b[k : k + 4096]]
    print("sectors", [hex(k + 0x5000) for k in plan])
    assert plan == [0x8000, 0xB000, 0x17000, 0x23000]
    for i in plan:
        sim[i : i + 4096] = boot.expected_sector_bytes(
            b[: len(base)], i + 0x5000, b[len(base) :]
        )
    assert sim == b
out = work / "idle"
out.mkdir(exist_ok=True)
for name, data in [("pad", app), ("pad.tail", tail)]:
    print(name, len(data), boot.sha256(data))
    (out / (name + ".bin")).write_bytes(data)
print("PASS: linked calls and offline forward / reverse sector simulations")
