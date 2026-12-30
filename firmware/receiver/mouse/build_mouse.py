"""Build from the exact working startup-mode adapter, leaving all descriptors intact."""

from pathlib import Path
import sys, subprocess, re

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent))
from build import imagefile, d, destination

out = imagefile.parent / "mouse"


def build_mouse(feedback=False):
    out.mkdir(exist_ok=True)

    def tc(name, *args):
        return subprocess.check_output(["tc32-elf-" + name, *args], cwd=out).decode(
            "ascii", "replace"
        )

    before = imagefile.read_bytes()
    assert (
        d.sha256(before)
        == "360c986f7e9bc66fbeab48bad2127f0125dd73e082356323f7496d1aa6baef4a"
    )
    assert before[0x8ED8 : 0x8ED8 + 106].count(bytes.fromhex("07058203100008")) == 1
    assert before[0x926F:0x92BA] == bytes.fromhex(
        "05010902a10185030901a10005091901290315002501750195038102750595018101"
        "05010930093116008026ff7f75109502810609381581257f750895018106050c0a380295018106c0c0"
    )
    tc(
        "gcc",
        "-Os",
        *(["-DFEEDBACK"] if feedback else []),
        "-std=gnu99",
        "-ffreestanding",
        "-fno-builtin",
        "-Wall",
        "-Werror",
        "-c",
        here / "mouse.c",
        "-o",
        "mouse.o",
    )
    tc("gcc", "-c", here / "hooks.s", "-o", "hooks.o")
    tc("ld", "-N", "-T", here / "mouse.ld", "hooks.o", "mouse.o", "-o", "mouse.elf")
    assert not tc("nm", "-u", "mouse.elf").strip()
    symbols = {
        s: int(a, 16)
        for a, s in re.findall(r"^(\w+) T (\w+)", tc("nm", "mouse.elf"), re.M)
    }
    (out / "listing.txt").write_text(tc("objdump", "-d", "mouse.elf"))

    def section(name):
        tc("objcopy", "-O", "binary", "-j", "." + name, "mouse.elf", name + ".bin")
        return (out / (name + ".bin")).read_bytes()

    result = bytearray(before)
    blob = section("mouse")
    assert 0 < len(blob) <= 0x5E0 and before[0xAA20:] == b"\xff" * 0x5E0
    result[0xAA20 : 0xAA20 + len(blob)] = blob
    for pc, index, name, old, sym in [
        (0x1B60, 0x1B60, "xinput", 0x18C4, "pad_tx"),
        (0xEF10, 0x9F10, "tick", 0x1B78, "mouse_poll"),
    ]:
        code = section(name)
        assert len(code) == 4 and destination(pc, before[index:]) == old
        assert destination(pc, code) == symbols[sym] and 0xFA20 <= symbols[
            sym
        ] < 0xFA20 + len(blob)
        result[index : index + 4] = code
    # Change only Usage Maximum, button count and padding bits.
    # The report still has ID 3 and length 8 including the ID.
    button_offsets = {0x926F + 17: 5, 0x926F + 25: 5, 0x926F + 29: 3}
    if feedback:
        for i, value in button_offsets.items():
            result[i] = value
    result[: d.IMAGE_SIZE] = d.fix_dongle_checksums(result[: d.IMAGE_SIZE])
    allowed = (
        set(range(0x1B60, 0x1B64))
        | set(range(0x9D70, 0x9D78))
        | set(range(0x9F10, 0x9F14))
        | set(range(0xAA20, 0xAA20 + len(blob)))
    )
    if feedback:
        allowed.update(button_offsets)
    changed = {i for i, (a, b) in enumerate(zip(before, result, strict=True)) if a != b}
    assert changed <= allowed and {i >> 12 for i in changed} == {1, 9, 10}
    print(len(blob), "code bytes,", len(changed), "changed bytes", d.sha256(result))
    name = "feedback.bin" if feedback else "receiver.bin"
    if not feedback:
        assert (
            d.sha256(result)
            == "4b1bb3025b41fe23ded1e216ec79da311911a187f91c0f3a1567c630ec384aff"
        )
    (out / name).write_bytes(result)


if __name__ == "__main__":
    build_mouse()
    build_mouse(True)
