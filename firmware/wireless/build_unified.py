# SPDX-License-Identifier: GPL-3.0-or-later
from build_wireless import root, call, target, boot, subprocess, tempfile, Path, re, sys


def build(stock, old):
    assert boot.sha256(old) == "83390431428b26a9d3b40109e0a7692cd8ae87fa13a18228896fa1f16407a9a1"
    start, hook = 0xcb04, 0x11dec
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
            str(root / "unified.c"),
            "-o",
            "a.o",
        )
        assert re.search(r"^00000000 T defaults\r?$", tc("nm","a.o"), re.M)
        dest = dict(original=0x11744, assign_pc=0xfb10, reply_header=0x11428,
                    send_usb=0x10f68, send_rf=0x143c, copy=0x135f0, answer=0xcf94)
        for section,pc,end,need in [
            (".text",start,0xcc00,["original","copy","assign_pc","answer"]),
            (".reply",0xcf94,0xd000,["reply_header","copy","send_rf","send_usb"])
        ]:
            tc("objcopy","-O","binary","-j",section,"a.o","a.bin")
            code=bytearray((Path(tmp)/"a.bin").read_bytes())
            assert len(code)>0 and pc+len(code)<=end
            sites=re.findall(r"^([0-9a-f]+)\s+(R_\w+)\s+(\w+)",tc("objdump","-r","-j",section,"a.o"),re.M)
            assert sorted(x[2] for x in sites)==sorted(need)
            for off,kind,name in sites:
                k=int(off,16)
                assert kind=="R_TC32_CALL" and code[k:k+4]==call(0,0)
                code[k:k+4]=call(pc+k,dest[name])
                assert target(pc+k,code[k:k+4])==dest[name]
            off=pc-0x5000
            assert not any(old[off:off+len(code)])
            app[off:off+len(code)]=code
    # Default only. r3 is the live stick record. Leave r2 zero for trigger fields.
    # Load/store enabled, then {0,128,0,128}, return via LR.
    sticks=bytes.fromhex('02081850020858507007c0061109202000800080')
    assert old[0x8c36:0x8c3e].hex()=='1e0b00a21a505a50'
    assert not any(old[0x7dc0:0x7dc0+len(sticks)])
    app[0x7dc0:0x7dc0+len(sticks)]=sticks
    app[0x8c3a:0x8c3e]=call(0xdc3a,0xcdc0)
    assert target(0xdc3a,app[0x8c3a:0x8c3e])==0xcdc0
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
    assert sectors=={0xc000,0xd000,0x11000,0x1c000}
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
