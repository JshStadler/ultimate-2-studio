"""Combined high resolution wheel and desktop shortcuts. Build smooth first."""

import re, subprocess
from build_mouse import d, destination, here, out
from check_report import fields


def build(fast=False):
    old = (out / "feedback.bin").read_bytes()
    smooth = (out / "smooth.bin").read_bytes()
    assert (
        d.sha256(old)
        == "dd9ff322a4403c4ba57266d920f5a59eb1ee319f2f08105da1ddb379c6a0e07b"
    )
    assert (
        d.sha256(smooth)
        == "f81b726cba47def01763cca2d5053a3c506ffd85d5fac4285689817fdbfb65ff"
    )
    _, lens = fields(smooth[0xAF28 : 0xAF28 + 214])
    assert [lens[8, i] for i in (1, 2, 3)] == [64, 16, 56]
    assert smooth.count(bytes.fromhex("07058203100008")) >= 1

    def tc(name, *args):
        return subprocess.check_output(["tc32-elf-" + name, *args], cwd=out).decode(
            "ascii", "replace"
        )

    tc(
        "gcc",
        "-Os",
        "-DFEEDBACK",
        "-DSMOOTH",
        "-DDESKTOP",
        *(["-DFAST_MOUSE"] if fast else []),
        "-std=gnu99",
        "-ffreestanding",
        "-fno-builtin",
        "-Wall",
        "-Werror",
        "-c",
        here / "mouse.c",
        "-o",
        "desktop.o",
    )
    elf = "desktop.elf"
    tc("ld", "-N", "-T", here / "desktop.ld", "desktop.o", "-o", elf)
    assert not tc("nm", "-u", elf).strip()
    symbols = {
        s: int(a, 16) for a, s in re.findall(r"^(\w+) \w (\w+)", tc("nm", elf), re.M)
    }
    assert destination(0x1B60, old[0x1B60:]) == symbols["pad_tx"] == 0xFA98
    assert destination(0xEF10, old[0x9F10:]) == symbols["mouse_poll"] == 0xFAD0
    assert 0x10000 <= symbols["update"] < 0x11000
    listing = tc("objdump", "-d", elf)
    (out / "desktop.txt").write_text(listing)
    result = bytearray(smooth + b"\xff" * 4096)
    result[0xAA98:0xAEE0] = b"\xff" * 1096
    bounds = {"tx": (0xFA98, 56), "poll": (0xFAD0, 1040), "desktop": (0x10000, 4096)}
    sections = {
        name: (int(a), int(n))
        for name, n, a in re.findall(
            r"^\.(\w+)\s+(\d+)\s+(\d+)", tc("size", "-A", elf), re.M
        )
    }
    assert sections.keys() == bounds.keys()
    for name, (pc, length) in sections.items():
        address, limit = bounds[name]
        assert pc == address and 0 < length <= limit
        tc("objcopy", "-O", "binary", "-j", "." + name, elf, name + ".part")
        code = (out / (name + ".part")).read_bytes()
        assert len(code) == length
        result[pc - 0x5000 : pc - 0x5000 + length] = code
    assert len(result) == 0xC000 and result[0xAEE0:0xB000] == smooth[0xAEE0:]
    assert result[:0xAA98] == smooth[:0xAA98]
    if fast:
        # XInput interface 1 IN2 only. Leave the 1ms gamepad endpoint alone.
        endpoint = bytes.fromhex("07058203100008")
        at = result.index(endpoint, 0x8ED8, 0x8ED8 + 106)
        result[at + 6] = 2
        result[: d.IMAGE_SIZE] = d.fix_dongle_checksums(result[: d.IMAGE_SIZE])
    diff = [
        i
        for i, (a, b) in enumerate(zip(old + b"\xff" * 4096, result, strict=True))
        if a != b
    ]
    assert {i >> 12 for i in diff} == {8, 9, 10, 11}
    print(sections, len(diff), d.sha256(result))
    (out / ("fast.bin" if fast else "desktop.bin")).write_bytes(result)


if __name__ == "__main__":
    build()
    build(True)
