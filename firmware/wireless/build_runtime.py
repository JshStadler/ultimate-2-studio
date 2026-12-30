# SPDX-License-Identifier: GPL-3.0-or-later
from build_wireless import root, call, target, boot, subprocess, tempfile, Path, re, sys


def build(stock, old):
    assert (
        boot.sha256(old)
        == "ca1c3b2722a9da766daadd9a512bd94149de437cf935ff4463cf3e7fb6215dc1"
    )
    start = 0xCE50
    with tempfile.TemporaryDirectory() as tmp:

        def tc(name, *args):
            return subprocess.check_output(["tc32-elf-" + name, *args], cwd=tmp).decode(
                "ascii", "replace"
            )

        tc(
            "gcc",
            "-Os",
            "-ffreestanding",
            "-fno-builtin",
            "-std=gnu99",
            "-Wall",
            "-Werror",
            "-c",
            str(root / "runtime.c"),
            "-o",
            "a.o",
        )
        tc("objcopy", "-O", "binary", "-j", ".text", "a.o", "a.bin")
        code = bytearray((Path(tmp) / "a.bin").read_bytes())
        assert start + len(code) <= 0xD000
        labels = {
            n: start + int(a, 16)
            for a, n in re.findall(r"^([a-f0-9]+) T (\w+)", tc("nm", "a.o"), re.M)
        }
        assert labels["display"] == start
        dest = dict(slot=0xDA74, read_pc=0xE838, fill=0x135DC, load=labels["load"])
        sites = re.findall(
            r"^([0-9a-f]+)\s+(R_\w+)\s+(\w+)", tc("objdump", "-r", "a.o"), re.M
        )
        assert sorted(s[2] for s in sites) == [
            "fill",
            "fill",
            "load",
            "read_pc",
            "slot",
        ]
        for off, kind, name in sites:
            k = int(off, 16)
            assert kind == "R_TC32_CALL" and code[k : k + 4] == call(0, 0)
            code[k : k + 4] = call(start + k, dest[name])
            assert target(start + k, code[k : k + 4]) == dest[name]
    app = bytearray(old)
    assert not any(app[start - 0x5000 : 0x8000])
    app[start - 0x5000 : start - 0x5000 + len(code)] = code
    for pc, was, name in [
        (0x7D4, 0xCD00, "display"),
        (0xDA4E, 0xE838, "load"),
        (0xDA64, 0xCD84, "mirror"),
    ]:
        off = pc if pc < 0x5000 else pc - 0x5000
        assert target(pc, app[off : off + 4]) == was
        app[off : off + 4] = call(pc, labels[name])
    result = boot.validate_and_fix_image(app, stock, fix_sums=True)
    assert (
        boot.validate_and_fix_image(bytearray(result), stock, fix_sums=False) == result
    )
    assert result[0x17A68:] == old[0x17A68:]
    print(len(code), labels, boot.sha256(result))
    return result


if __name__ == "__main__":
    _, stock, base, out = sys.argv
    image = build(boot.load_stock_image(Path(stock)), Path(base).read_bytes())
    if Path(out).exists():
        assert Path(out).read_bytes() == image
    else:
        with open(out, "xb") as f:
            f.write(image)
