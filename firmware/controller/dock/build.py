"""Add dock PWM scaling and mouse indication to the pinned precision image."""

from pathlib import Path
import sys, re, struct, subprocess, tempfile

root = Path(__file__).resolve().parent
repo = root.parents[1]
sys.path.insert(0, str(repo / "wireless"))
from build_wireless import boot, call, target

if not __debug__:
    raise RuntimeError("Assertions required")
src = repo / "build/precision"
out = repo / "build/dock"
old = (src / "pad.bin").read_bytes()
prefix = (src / "pad.tail.bin").read_bytes()
assert (
    boot.sha256(old)
    == "4ef50406fdf4f869b94e426059e0a895f1a395dc9a17d9f94fc812408d9f6696"
)
assert (
    boot.sha256(prefix)
    == "8152087bfd96aababe9e6f324e46c822eb863a2b3f904f076c71d8793fff0818"
)
stock = boot.load_stock_image(repo / "inputs/u2w-stock-v1.10.image.bin")
base = boot.APP_START
start = boot.APP_END + len(prefix)


def branch(pc, dest):
    delta = dest - pc - 4
    assert delta % 2 == 0 and -2048 <= delta < 2048
    return struct.pack("<H", 0x8000 | ((delta // 2) & 2047))


def assemble():
    with tempfile.TemporaryDirectory() as tmp:

        def tc(tool, *a):
            return subprocess.check_output(["tc32-elf-" + tool, *a], cwd=tmp).decode(
                "ascii", "replace"
            )

        tc(
            "gcc",
            "-Os",
            "-std=gnu99",
            "-ffreestanding",
            "-fno-builtin",
            "-Wall",
            "-Werror",
            "-c",
            root / "lights.c",
            "-o",
            "lights.o",
        )
        tc("objcopy", "-O", "binary", "-j", ".text", "lights.o", "lights.bin")
        code = bytearray((Path(tmp) / "lights.bin").read_bytes())
        syms = {
            name: start + int(off, 16)
            for off, name in re.findall(
                r"^([a-f0-9]+) T (\w+)", tc("nm", "lights.o"), re.M
            )
        }
        sites = re.findall(
            r"^([a-f0-9]+)\s+(R_\w+)\s+(\w+)", tc("objdump", "-r", "lights.o"), re.M
        )
        assert len(sites) == 1 and sites[0][1:] == ("R_TC32_CALL", "apply_light")
        i = int(sites[0][0], 16)
        assert code[i : i + 4] == call(0, 0)
        code[i : i + 4] = call(start + i, 0xCD00)
        assert target(start + i, code[i : i + 4]) == 0xCD00
        return code, syms


def build():
    app = bytearray(old + prefix)

    def patch(pc, expected, new):
        i = pc - base
        assert app[i : i + len(new)] == bytes.fromhex(expected), hex(pc)
        app[i : i + len(new)] = new

    code, sym = assemble()
    app.extend(code)
    # Only when the first tag byte is R. If byte 1290 is L, migrate it
    # in RAM to 0x80 (off). Otherwise replay cmp r2,#73 for legacy RI/RT.
    pc = base + len(app)
    patch(0x28962, "49aa", branch(0x28962, pc))
    app.extend(
        bytes.fromhex("4caa 02c1 80a1 0140")
    )  # cmp r2,76 / bne +10 / mov r1,128 / strb [r0]
    app.extend(branch(pc + 8, 0x28988))
    app.extend(bytes.fromhex("49aa"))
    app.extend(branch(pc + 12, 0x28964))
    patch(0x28980, "4ca3", bytes.fromhex("80a3"))  # blank, RI or RT
    # Idle timeout still accepts L and now 0x80..0xe4. Preserve r2 and r3.
    pc = base + len(app)
    patch(0x28A50, "4ca911c1", branch(0x28A50, pc) + bytes(2))
    app.extend(bytes.fromhex("4ca9 02c0 80b9 64a9 00c8"))
    app.extend(branch(pc + 10, 0x28A54))
    app.extend(branch(pc + 12, 0x28A78))
    # Zero the adjacent window byte at the existing dark-state reset.
    patch(0x2899A, "1a40", bytes.fromhex("1a20"))
    patch(0xCE66, "ff974b9f", call(0xCE66, sym["display_feedback"]))
    # r3 holds the stock 0..100 ramp. push lr / mov r0,r3 / call / pop pc.
    patch(
        0xF836,
        "64a253031bf41bfc090a1303090a1350eb87",
        bytes.fromhex("0065 18ec")
        + call(0xF83A, sym["dock"])
        + bytes.fromhex("006d")
        + bytes(8),
    )
    assert len(app) <= boot.APP_END - base + boot.TAIL_SIZE
    image = boot.validate_and_fix_image(app[: len(old)], stock, fix_sums=True)
    assert boot.validate_and_fix_image(bytearray(image), stock, fix_sums=False) == image
    return bytes(image), bytes(app[len(old) :]), sym


if __name__ == "__main__":
    image, tail, sym = build()
    print({k: hex(v) for k, v in sym.items()})
    out.mkdir(exist_ok=True)
    for name, data in (("pad.bin", image), ("pad.tail.bin", tail)):
        boot.atomic_write_bytes(out / name, data)
        print(name, len(data), boot.sha256(data))
