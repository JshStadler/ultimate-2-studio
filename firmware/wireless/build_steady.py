# SPDX-License-Identifier: GPL-3.0-or-later
from build_wireless import root, call, target, boot, subprocess, tempfile, Path, re, sys


def build(stock, old, contrast=False):
    assert (
        boot.sha256(old)
        == "7e74d383e2aca9b2d0a165215f9aa7fca3eeb6bebc22264dfc9ef3def935d131"
    )
    starts = {".text": 0xCD00, ".extra": 0xCE50}
    app = bytearray(old)
    with tempfile.TemporaryDirectory() as tmp:

        def tc(name, *args):
            return subprocess.check_output(["tc32-elf-" + name, *args], cwd=tmp).decode(
                "ascii", "replace"
            )

        tc(
            "gcc",
            "-Os",
            *(["-DCONTRAST"] if contrast else []),
            "-ffreestanding",
            "-fno-builtin",
            "-std=gnu99",
            "-Wall",
            "-Werror",
            "-c",
            str(root / "steady.c"),
            "-o",
            "a.o",
        )
        labels = {
            n: starts[sec] + int(a, 16)
            for a, sec, n in re.findall(r"^([a-f0-9]+)\s+g\s+F (\.\w+)\s+[a-f0-9]+ (\w+)", tc("objdump", "-t", "a.o"), re.M)
        }
        dest = dict(slot=0xDA74, read_pc=0xE838, fill=0x135DC, **labels)
        assert labels["display"] == 0xCE50 and labels["apply_light"] == 0xCD00
        for sec, start in starts.items():
            tc("objcopy", "-O", "binary", "-j", sec, "a.o", "a.bin")
            code = bytearray((Path(tmp) / "a.bin").read_bytes())
            limit = 0xCE00 if sec == ".text" else 0xD000
            assert start + len(code) <= limit
            sites = re.findall(
                r"^([0-9a-f]+)\s+(R_\w+)\s+(\w+)", tc("objdump", "-r", "-j", sec, "a.o"), re.M
            )
            assert sorted(s[2] for s in sites) == (["apply_light"] if sec==".text" else
                ["apply_light","fill","fill","load","read_pc","slot"])
            for off, kind, name in sites:
                k = int(off, 16)
                assert kind == "R_TC32_CALL" and code[k:k+4] == call(0, 0)
                code[k:k+4] = call(start + k, dest[name])
                assert target(start + k, code[k:k+4]) == dest[name]
            app[start-0x5000:limit-0x5000] = code.ljust(limit-start,b"\0")
    # Preserve volatile registers for stock callers of the legacy Home helper.
    assert app[0x7c50:0x7c60].hex()=="00a801c0230800802308210b18507007"
    app[0x7c50:0x7c58] = b"\x0f\x65" + call(0xcc52,labels["home"]) + b"\x0f\x6d"
    assert target(0xcc52,app[0x7c52:0x7c56]) == labels["home"]
    assert target(0x7D4,app[0x7D4:0x7D8]) == labels["display"]
    for pc, name in [(0xDA4E,"load"),(0xDA64,"mirror")]:
        off = pc - 0x5000
        assert 0xce50 < target(pc,app[off:off+4]) < 0xd000
        app[off:off+4] = call(pc,labels[name])
        assert target(pc,app[off:off+4]) == labels[name]
    result = boot.validate_and_fix_image(app, stock, fix_sums=True)
    assert (
        boot.validate_and_fix_image(bytearray(result), stock, fix_sums=False) == result
    )
    assert result[0x17A68:] == old[0x17A68:]
    sectors = {0x5000 + (i & ~4095) for i,(a,b) in enumerate(zip(old,result)) if a != b}
    print(sorted(map(hex,sectors)), labels, boot.sha256(result))
    assert sectors == {0xc000,0xd000,0x1c000}
    return result


if __name__ == "__main__":
    _, stock, base, out = sys.argv
    image = build(boot.load_stock_image(Path(stock)), Path(base).read_bytes())
    if Path(out).exists():
        assert Path(out).read_bytes() == image
    else:
        with open(out, "xb") as f:
            f.write(image)
