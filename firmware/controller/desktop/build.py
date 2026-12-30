"""Patch only the existing tagged RF copy in the dock extension."""

from pathlib import Path
import sys, subprocess, tempfile, re

root = Path(__file__).resolve().parent
repo = root.parents[1]
sys.path.insert(0, str(repo / "wireless"))
from build_wireless import boot, call, target

out = repo / "build/desktop"


def build():
    assert __debug__
    old = repo / "build/dock"
    app = (old / "pad.bin").read_bytes()
    tail = bytearray((old / "pad.tail.bin").read_bytes())
    assert (
        boot.sha256(app)
        == "10269ea85a34dd54c8efcc25256851c4c9426a9f81b0ac87bb2ea1dc8e893607"
    )
    assert (
        boot.sha256(tail)
        == "85038ec3b4052a4526f49204d20723d6b3c5423c86f1316cb6532d3ec4c6185f"
    )
    assert boot.APP_END == 0x28800 and target(0xDC4, app[0xDC4:0xDC8]) == boot.APP_END
    assert target(0x28802, tail[2:6]) == 0x135F0
    start = boot.APP_END + len(tail)
    assert start % 4 == 0
    with tempfile.TemporaryDirectory() as tmp:

        def tc(tool, *args):
            return subprocess.check_output(["tc32-elf-" + tool, *args], cwd=tmp).decode(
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
            root / "physical.c",
            "-o",
            "rf.o",
        )
        tc("objcopy", "-O", "binary", "-j", ".text", "rf.o", "rf.bin")
        code = bytearray((Path(tmp) / "rf.bin").read_bytes())
        assert re.search(r"^0+ T physical\r?$", tc("nm", "rf.o"), re.M)
        sites = re.findall(
            r"^([a-f0-9]+)\s+(R_\w+)\s+(\w+)", tc("objdump", "-r", "rf.o"), re.M
        )
        assert len(sites) == 1 and sites[0][1:] == ("R_TC32_CALL", "copy")
        i = int(sites[0][0], 16)
        assert code[i : i + 4] == call(0, 0)
        code[i : i + 4] = call(start + i, 0x135F0)
        assert target(start + i, code[i : i + 4]) == 0x135F0
    tail[2:6] = call(0x28802, start)
    assert target(0x28802, tail[2:6]) == start
    tail.extend(code)
    assert len(tail) <= boot.TAIL_SIZE
    return app, bytes(tail), start


if __name__ == "__main__":
    app, tail, start = build()
    out.mkdir(exist_ok=True)
    for name, data in (("pad.bin", app), ("pad.tail.bin", tail)):
        boot.atomic_write_bytes(out / name, data)
        print(name, hex(start), len(data), boot.sha256(data))
