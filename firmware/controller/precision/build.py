"""Restore the baseline GATT table and keep high stick bits in wide reports."""

from pathlib import Path
import sys, subprocess, tempfile

root = Path(__file__).resolve().parent
repo = root.parents[1]
sys.path.insert(0, str(root.parent / "wired360"))
from attach360 import attach, boot, base, call, target, stock

src = repo / "build/idle"
out = repo / "build/precision"
old = (src / "pad.bin").read_bytes()
prefix = (src / "pad.tail.bin").read_bytes()
assert (
    boot.sha256(old)
    == "840ec6853eadfe99d4a473d87b71438d5eb4ff73df20be01f53d16c82c189a2f"
)
assert (
    boot.sha256(prefix)
    == "441f20840fe3deed3bb2a8b12c87b935bb6988e012c29b937e91585d6fa17624"
)


def assemble():
    with tempfile.TemporaryDirectory() as d:

        def tc(tool, *args):
            return subprocess.check_output(["tc32-elf-" + tool, *args], cwd=d)

        tc("gcc", "-c", root / "sticks.s", "-o", "sticks.o")
        assert b"RELOCATION RECORDS" not in tc("objdump", "-r", "sticks.o")

        def section(name):
            tc("objcopy", "-O", "binary", "-j", "." + name, "sticks.o", name)
            return (Path(d) / name).read_bytes()

        return section("elite"), section("full"), section("simple")


def build():
    wired, tail, symbols = attach(old, prefix)
    app = bytearray(wired)
    elite, full, simple = assemble()
    addr = boot.APP_END + len(tail)
    assert (
        addr % 4 == 0 and len(elite) == 28 and len(tail) + len(elite) <= boot.TAIL_SIZE
    )
    assert len(full) == 24 and len(simple) == 36

    def patch(pc, expected, data):
        pos = pc - base
        original = bytes.fromhex(expected)
        assert app[pos : pos + len(original)] == original and len(data) <= len(original)
        app[pos : pos + len(original)] = data.ljust(len(original), b"\0")

    for pc, dest in [(0xAEDC, 0xAB64), (0xAEE6, 0xAB64), (0x1C8F8, 0x1C7DE)]:
        assert target(pc, app[pc - base : pc - base + 4]) == dest
    # Jump from 1c7e4 directly to the old trigger and button encoder at 1c7f2.
    patch(
        0x1C7E0,
        "02ec00a301b3cc1c5440144002b204abf8c1",
        call(0x1C7E0, addr) + bytes.fromhex("0580"),
    )
    patch(
        0xAB64,
        "0bfadb031bf609fec90309f61afd1bff1a030bfd09ff0b031bf4024012fa19fb0a0342401bfd83407007",
        full,
    )
    patch(
        0xB5B6,
        "31fac90309f609fe36fe2afad20312f612fe2dfed94019415e419e41da411a425d429d42",
        simple,
    )
    image = boot.validate_and_fix_image(app, stock, fix_sums=True)
    assert boot.validate_and_fix_image(bytearray(image), stock, fix_sums=False) == image
    assert (
        image[0x1B488 - base : 0x1BA90 - base] == old[0x1B488 - base : 0x1BA90 - base]
    )
    return bytes(image), tail + elite, symbols


if __name__ == "__main__":
    image, tail, _ = build()
    out.mkdir(exist_ok=True)
    for name, data in (("pad.bin", image), ("pad.tail.bin", tail)):
        boot.atomic_write_bytes(out / name, data)
        print(name, len(data), boot.sha256(data))
