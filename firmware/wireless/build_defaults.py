# SPDX-License-Identifier: GPL-3.0-or-later
from build_wireless import root, call, target, boot, subprocess, tempfile, Path, re, sys


def build(stock, old):
    assert boot.sha256(old) == "83390431428b26a9d3b40109e0a7692cd8ae87fa13a18228896fa1f16407a9a1"
    start, hook = 0xcb04, 0x12002
    app = bytearray(old)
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
            str(root / "defaults.c"),
            "-o",
            "a.o",
        )
        assert re.search(r"^00000000 T defaults\r?$", tc("nm","a.o"), re.M)
        tc("objcopy", "-O", "binary", "-j", ".text", "a.o", "a.bin")
        code = bytearray((Path(tmp) / "a.bin").read_bytes())
        assert 0 < len(code) <= 0xcc00-start
        dest = dict(original=0x115f0, assign_pc=0xfb10, fill=0x135dc, send_reply=0x10f68)
        sites = re.findall(r"^([0-9a-f]+)\s+(R_\w+)\s+(\w+)",tc("objdump","-r","a.o"),re.M)
        assert sorted(s[2] for s in sites)==sorted(dest)
        for off, kind, name in sites:
            k=int(off,16)
            assert kind=="R_TC32_CALL" and code[k:k+4]==call(0,0)
            code[k:k+4]=call(start+k,dest[name])
            assert target(start+k,code[k:k+4])==dest[name]
    off=start-0x5000
    assert not any(old[off:off+len(code)])
    app[off:off+len(code)]=code
    off=hook-0x5000
    assert target(hook,old[off:off+4])==dest["original"]
    app[off:off+4]=call(hook,start)
    assert target(hook,app[off:off+4])==start
    result = boot.validate_and_fix_image(app, stock, fix_sums=True)
    assert (
        boot.validate_and_fix_image(bytearray(result), stock, fix_sums=False) == result
    )
    assert result[0x17A68:] == old[0x17A68:]
    sectors = {0x5000+(i&~4095) for i,(a,b) in enumerate(zip(old,result)) if a!=b}
    assert sectors=={0xc000,0x12000,0x1c000}
    print(len(code),sorted(map(hex,sectors)),boot.sha256(result))
    return result


if __name__ == "__main__":
    _, stock, base, out = sys.argv
    image = build(boot.load_stock_image(Path(stock)), Path(base).read_bytes())
    if Path(out).exists():
        assert Path(out).read_bytes() == image
    else:
        with open(out, "xb") as f:
            f.write(image)
