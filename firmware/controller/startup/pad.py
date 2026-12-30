"""Build controller startup support using the known saved settings build."""

from pathlib import Path
import sys, subprocess

root = Path(__file__).resolve().parent
repo = root.parents[1]
work = repo / "build"
sys.path.insert(0, str(repo / "wireless"))
from build_wireless import target, call, boot

if not __debug__:
    raise RuntimeError("Assertions required")
old = (work / "saver.bin").read_bytes()
assert (
    boot.sha256(old)
    == "ba009e55172117e1209bcac6c393fef7e2a6a96921e3dd7949f82f65cf7516f4"
)
stock = boot.load_stock_image(repo / "inputs/u2w-stock-v1.10.image.bin")
out = work / "startup"
out.mkdir(exist_ok=True)


def build():
    def tc(name, *argv):
        subprocess.run(["tc32-elf-" + name, *argv], cwd=work, check=True)

    tc("gcc", "-c", root / "startup.s", "-o", "startup.o")
    tc("ld", "-N", "-T", root / "pad.ld", "startup.o", "-o", "startup.elf")
    for sec in ["startup", "tag"]:
        tc("objcopy", "-O", "binary", "-j", "." + sec, "startup.elf", sec + ".bin")
    startup = (work / "startup.bin").read_bytes()
    tail = (work / "tag.bin").read_bytes()
    app = bytearray(old)
    assert target(0xDC4, old[0xDC4:0xDC8]) == 0x135F0
    assert old[0x6DF8:0x6DFC] == bytes.fromhex("387f8400")
    assert old[0x587C:0x5884] == bytes.fromhex("a4c200005d618400")
    assert target(0xA86E, old[0x586E:0x5872]) == 0xBC5A
    assert startup[-4:] == bytes([1, 4, 2, 3]) and len(startup) <= 116
    app[0x5810:0x5884] = startup.ljust(116, b"\x00")
    app[0xDC4:0xDC8] = call(0xDC4, 0x28800)
    assert target(0xDC4, app[0xDC4:0xDC8]) == 0x28800
    assert target(0x28802, tail[2:6]) == 0x135F0
    app = boot.validate_and_fix_image(app, stock, fix_sums=True)
    assert boot.validate_and_fix_image(bytearray(app), stock, fix_sums=False) == app
    assert old[0x17A68:] == app[0x17A68:]
    prev = old + b"\xff" * boot.TAIL_SIZE
    nxt = app + tail.ljust(boot.TAIL_SIZE, b"\xff")
    for a, b in [(prev, nxt), (nxt, prev)]:
        plan = [i for i in range(0, len(a), 4096) if a[i : i + 4096] != b[i : i + 4096]]
        assert plan == [0, 0x5000, 0x17000, 0x23000]
        sim = bytearray(a)
        for i in plan[1:] + [0]:
            sim[i : i + 4096] = boot.expected_sector_bytes(
                b[: len(old)], i + 0x5000, b[len(old) :]
            )
        assert sim == b
    for name, data in [("pad", app), ("pad.tail", tail)]:
        print(name, len(data), boot.sha256(data))
        (out / (name + ".bin")).write_bytes(data)
    print("PASS: four controller sectors, forward and reverse simulation")


if __name__ == "__main__":
    build()
