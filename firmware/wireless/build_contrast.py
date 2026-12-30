# SPDX-License-Identifier: GPL-3.0-or-later
from build_steady import build, boot, sys, Path

if __name__ == "__main__":
    _, stock, runtime, steady, out = sys.argv
    stock = boot.load_stock_image(Path(stock))
    base = Path(runtime).read_bytes()
    old = Path(steady).read_bytes()
    assert boot.sha256(old) == "2f3041bdaec102202a4689d160349d83326bdd2993f930bff07bc8a75598d15a"
    assert build(stock, base) == old
    new = build(stock, base, contrast=True)
    changes = [i+0x5000 for i,(a,b) in enumerate(zip(new,old)) if a!=b]
    assert all(0xcc50 <= p < 0xce00 or 0xce50 <= p < 0xd000 or 0x1c000<=p<0x1ca68 for p in changes)
    print("Changed sectors",sorted({hex(p&~4095) for p in changes}))
    if Path(out).exists():
        assert Path(out).read_bytes() == new
    else:
        with open(out, "xb") as f:
            f.write(new)
