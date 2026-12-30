# SPDX-License-Identifier: GPL-3.0-or-later
from build_wireless import root, call, target, boot, subprocess, tempfile, Path, re, sys


def build(stock, old):
    assert (
        boot.sha256(old)
        == "c131d6eb387a715945aea9daa090f193ade214b13ee6273cf45c6e489b9da2f7"
    )
    start = 0x286B0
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
            str(root / "power.c"),
            "-o",
            "a.o",
        )
        tc("objcopy", "-O", "binary", "-j", ".text", "a.o", "a.bin")
        code = bytearray((Path(tmp) / "a.bin").read_bytes())
        assert start + len(code) <= 0x28800
        labels = {
            n: start + int(a, 16)
            for a, n in re.findall(r"^([a-f0-9]+) T (\w+)", tc("nm", "a.o"), re.M)
        }
        assert labels['load_power']==start
        dest=dict(read_pc=0xe838,motor=0x12114,copy=0x135f0,
                  rf=0x10414,bt=0xd54c,sleep_check=0xf298,low=labels['low'])
        sites = re.findall(
            r"^([0-9a-f]+)\s+(R_\w+)\s+(\w+)", tc("objdump", "-r", "a.o"), re.M
        )
        assert sorted(s[2] for s in sites)==sorted([*dest,'low'])
        for off, kind, name in sites:
            k = int(off, 16)
            assert kind == "R_TC32_CALL" and code[k : k + 4] == call(0, 0)
            code[k : k + 4] = call(start + k, dest[name])
            assert target(start + k, code[k : k + 4]) == dest[name]
    app = bytearray(old)
    # Unused in-payload padding past the CH32 peer image and sum.
    assert not any(app[start-0x5000:])
    app[start-0x5000:start-0x5000+len(code)] = code
    # Native assign_pc updates a separate shortcut bank and reloads
    # whichever profile is active. Accept slots 0..3 (BNE -> BHI).
    assert old[0x7be4:0x7bf0].hex()=='de668400dc66840040608400'
    assert old[0x7b7a:0x7b7e].hex()=='03ab25c1'
    app[0x7b7d]=0xc8
    for pc,was,name in [
        (0xce0c,0xe838,'load_power'),
        (0xd9da,0xf298,'activity'),
        (0x10492,0x135f0,'packet'),
        (0x122be,0x12114,'drive'),
        (0x122cc,0x12114,'drive'),
    ]:
        off=pc-0x5000
        assert target(pc,app[off:off+4])==was
        app[off:off+4]=call(pc,labels[name])
        assert target(pc,app[off:off+4])==labels[name]
    result = boot.validate_and_fix_image(app, stock, fix_sums=True)
    assert (
        boot.validate_and_fix_image(bytearray(result), stock, fix_sums=False) == result
    )
    assert result[0x17a68:0x236b0]==old[0x17a68:0x236b0]
    sectors={0x5000+(i&~4095) for i,(a,b) in enumerate(zip(old,result)) if a!=b}
    assert sectors=={0xc000,0xd000,0x10000,0x12000,0x1c000,0x28000}
    for source,dest_image in [(old,result),(result,old)]:
        simulated=bytearray(source)
        for a in sorted(sectors):
            off=a-0x5000
            simulated[off:off+4096]=boot.expected_sector_bytes(dest_image,a)
        assert simulated[:len(old)]==dest_image
        assert simulated[len(old):]==b'\xff'*boot.TAIL_SIZE
    print(len(code),sorted(map(hex,sectors)),labels,boot.sha256(result))
    return result


if __name__ == "__main__":
    _, stock, base, out = sys.argv
    image = build(boot.load_stock_image(Path(stock)), Path(base).read_bytes())
    if Path(out).exists():
        assert Path(out).read_bytes() == image
    else:
        with open(out, "xb") as f:
            f.write(image)
