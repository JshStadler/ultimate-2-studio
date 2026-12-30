# SPDX-License-Identifier: GPL-3.0-or-later
from build_wireless import root, call, target, boot, subprocess, tempfile, Path, re, sys


def build(stock, old):
    assert boot.sha256(old) == "e24aaa4109171018af45cefa0c73a95fc7544e9a6e846ef564e56a85048e2871"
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
            str(root / "tune.c"),
            "-o",
            "a.o",
        )
        dest = dict(read_pc=0xe838)
        for section,pc,end,need,name in [
            (".text",0xce08,0xce30,["read_pc"],"seed"),
            (".buttons",0xcdc4,0xce08,[],"keys"),
            (".sticks",0xcfcc,0xd000,[],"sticks"),
        ]:
            assert re.search(r"^00000000 T "+name+r"\r?$",tc("nm","a.o"),re.M)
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
            if section==".sticks": assert not any(old[off:off+len(code)])
            app[off:off+len(code)]=code
    # The original 0xce00 display helper was retired by build_runtime.
    assert target(0x7d4,old[0x7d4:0x7d8])==0xce50
    assert target(0xdc3a,old[0x8c3a:0x8c3e])==0xcdc0
    assert target(0xcefc,old[0x7efc:0x7f00])==0xe838
    app[0x7efc:0x7f00]=call(0xcefc,0xce08)
    # Default only. Save r0-r3 and LR, pass r3 and config+1257 to sticks,
    # then if tagged, pass r4+4 (first map word) to keys. Restore r2/r3
    # for the native trigger setup. Keep the existing DC3A entry.
    app[0x7dc0:0x7dc4]=bytes.fromhex("3887c006")
    wrapper=(bytes.fromhex("0f6518ec0409")+call(0xcc3a,0xcfcc)
             +bytes.fromhex("d5a803c120ec04b0")+call(0xcc46,0xcdc4)
             +bytes.fromhex("0f6db56b8400"))
    assert len(wrapper)==28 and not any(old[0x7c34:0x7c50])
    app[0x7c34:0x7c50]=wrapper
    result = boot.validate_and_fix_image(app, stock, fix_sums=True)
    assert (
        boot.validate_and_fix_image(bytearray(result), stock, fix_sums=False) == result
    )
    assert result[0x17A68:] == old[0x17A68:]
    sectors = {0x5000+(i&~4095) for i,(a,b) in enumerate(zip(old,result)) if a!=b}
    assert sectors=={0xc000,0x1c000}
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
