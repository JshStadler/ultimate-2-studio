"""Offline receiver build. Uses the pinned 1.06 stock backup and upstream patch."""

from pathlib import Path
import sys, struct, json, subprocess as sp, re

root = Path(__file__).resolve().parent
repo = root.parent
work = repo / "vendor"
sys.path.insert(0, str(work / "u2w/tools"))
import u2w_dongle_flash as d
import u2w_boot as u

if not __debug__:
    raise RuntimeError("Run with assertions enabled")
out = repo / "build/receiver-objects"
base = repo / "inputs/u2w-dongle-v1.06-stock.bin"
stock = d.load_stock_from_file(base)
app, tail = d.build_rf_image(
    stock,
    json.loads((work / "u2w/dist/u2w-dongle-v1.06-combined-rf.patch.json").read_text()),
)
current = (app + tail).ljust(0xB000, b"\xff")
assert (
    d.sha256(current[:0xA000])
    == "f547a96c59d12b075d137a5a9efa6714fdf5be01b2bf8a268c519a6113549df5"
)
assert len(tail) == 244 and len(current) == 0xB000
imagefile = repo / "build/receiver.bin"


def tc(cmd, *args):
    return (
        sp.check_output(["tc32-elf-" + cmd, *map(str, args)], cwd=out)
        .decode("ascii", "replace")
        .replace("\r", "")
    )


def destination(at, blob):
    a, b = struct.unpack_from("<HH", blob)
    assert a >> 11 == 18 and b >> 11 == 19
    n = (a & 2047) * 2048 + (b & 2047)
    return at + 4 + 2 * (n - (1 << 22 if n >= 1 << 21 else 0))


def build(legacy=False):
    src = root / "legacy" if legacy else root
    out.mkdir(exist_ok=True)
    tc(
        "gcc",
        "-Os",
        "-ffreestanding",
        "-fno-builtin",
        "-fno-jump-tables",
        "-std=gnu99",
        "-Wall",
        "-Werror",
        "-c",
        src / "elite.c",
        "-o",
        "core.o",
    )
    tc("gcc", "-c", src / "gates.s", "-o", "gates.o")
    tc("ld", "-N", "-T", src / "layout.ld", "gates.o", "core.o", "-o", "test.elf")
    assert not tc("nm", "-u", "test.elf").strip()
    listing = tc("objdump", "-d", "test.elf")
    (out / "listing.txt").write_text(listing)
    symbols = {
        name: int(addr, 16)
        for addr, name in re.findall(r"^(\w+) \w (\w+)$", tc("nm", "test.elf"), re.M)
    }
    sections = {
        k: (int(s), int(a))
        for k, s, a in re.findall(
            r"^\.(\w+)\s+(\d+)\s+(\d+)", tc("size", "-A", "test.elf"), re.M
        )
    }
    hooks = {
        "mode_call": (0x1252, None, "mode_gate"),
        "poll_call": (0x1CC2, 0x1B78, "tick_gate"),
        "control_call": (0x8264, 0x80D0, "ctrl_gate"),
        "data_call": (0x829E, 0x80D0, "ctrl_gate"),
        "out_call": (0xB636, 0xC518, "out_gate"),
    }
    if legacy:
        del hooks["mode_call"]
    assert set(sections) == set(hooks) | {"elite", "gate"}
    img = bytearray(current)
    for key, (size, pc) in sections.items():
        tc("objcopy", "-O", "binary", "-j", "." + key, "test.elf", key + ".bin")
        blob = (out / (key + ".bin")).read_bytes()
        off = pc if pc < 0x2700 else pc - 0x5000
        assert len(blob) == size and 0x1000 <= off and off + size <= 0xB000
        if key in hooks:
            expected, target, sym = hooks[key]
            assert size == 4 and pc == expected
            if key == "mode_call":
                assert current[off : off + 4] == bytes.fromhex("235859ed")
            else:
                assert destination(pc, current[off:]) == target
            assert destination(pc, blob) == symbols[sym]
        else:
            assert pc == {"elite": 0xF000, "gate": 0xEF00}[key]
            assert img[off : off + size] == b"\xff" * size
        img[off : off + size] = blob
    assert img[0x6C12:0x6C16] == stock[0x6C12:0x6C16]
    assert img.count(bytes.fromhex("07 05 84 03 40 00 02 07 05 05 03 40 00 04")) == 1
    assert img[:4096] == current[:4096]
    assert img[0x9E00:0x9EF4] == tail
    assert img[0x526A:0x526E] == bytes.fromhex("28b19102")
    img[0x526A] = 8  # retain both 125 Hz paths
    img[: d.IMAGE_SIZE] = d.fix_dongle_checksums(img[: d.IMAGE_SIZE])
    assert len(img) == len(current)
    if legacy:
        assert (
            d.sha256(img)
            == "83eb65504b1ffee6eaa979c6bebd812e9a37af2c3142c2ede7c9f261d188a57a"
        )
        (repo / "build/switch125.bin").write_bytes(img)
        return
    live = (repo / "build/switch125.bin").read_bytes()
    assert (
        d.sha256(live)
        == "83eb65504b1ffee6eaa979c6bebd812e9a37af2c3142c2ede7c9f261d188a57a"
    )
    assert img[:0x1252] == live[:0x1252] and img[0x1256:0x9D70] == live[0x1256:0x9D70]
    assert img[0x9D78:0x9F00] == live[0x9D78:0x9F00]
    print("changed", sum(x != y for x, y in zip(img, live)))
    print(sections)
    print("SHA-256", d.sha256(img))
    imagefile.parent.mkdir(exist_ok=True)
    assert (
        d.sha256(img)
        == "360c986f7e9bc66fbeab48bad2127f0125dd73e082356323f7496d1aa6baef4a"
    )
    imagefile.write_bytes(img)


if __name__ == "__main__":
    build(legacy=True)
    build()
