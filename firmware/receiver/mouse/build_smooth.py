"""Add negotiated high-resolution scrolling to the five-button mouse build."""

import re
import subprocess
from build_mouse import d, destination, here, out


def report(before):
    # Preserve keyboard, consumer, mouse buttons, X and Y input fields.
    original = before[0x9214:0x92BA]
    tail = bytes.fromhex("09381581257f750895018106050c0a380295018106c0c0")
    assert original.endswith(tail)
    # ID 4: one two-bit Resolution Multiplier in each logical collection.
    # Push the first multiplier's globals and restore them for pan.
    # Return to ID 3 and clear physical units for each relative axis.
    result = original[: -len(tail)] + bytes.fromhex(
        "a102 8504 0948 1500 2501 3501 4578 7502 9501 b102 a4 "
        "8503 0938 1581 257f 3500 4500 7508 8106 b4 c0 "
        "a102 0948 b102 7504 b103 "
        "8503 050c 0a3802 1581 257f 3500 4500 7508 8106 c0 c0 c0"
    )
    assert len(result) <= 216
    return result


def build():
    before = (out / "feedback.bin").read_bytes()
    assert (
        d.sha256(before)
        == "dd9ff322a4403c4ba57266d920f5a59eb1ee319f2f08105da1ddb379c6a0e07b"
    )
    hid = report(before)

    def tc(name, *args):
        return subprocess.check_output(["tc32-elf-" + name, *args], cwd=out).decode(
            "ascii", "replace"
        )

    for name in ("mouse", "wheel"):
        tc(
            "gcc",
            "-Os",
            "-DFEEDBACK",
            "-DSMOOTH",
            f"-DREPORT_LENGTH={len(hid)}",
            "-std=gnu99",
            "-ffreestanding",
            "-fno-builtin",
            "-Wall",
            "-Werror",
            "-c",
            here / (name + ".c"),
            "-o",
            name + "-sm.o",
        )
    tc("gcc", "-c", here / "wheel.s", "-o", "gate.o")
    tc(
        "ld",
        "-N",
        "-T",
        here / "wheel.ld",
        "gate.o",
        "mouse-sm.o",
        "wheel-sm.o",
        "-o",
        "wheel.elf",
    )
    assert not tc("nm", "-u", "wheel.elf").strip()
    symbols = {
        s: int(a, 16)
        for a, s in re.findall(r"^(\w+) T (\w+)", tc("nm", "wheel.elf"), re.M)
    }
    (out / "wheel.txt").write_text(tc("objdump", "-d", "wheel.elf"))
    assert destination(0x1B60, before[0x1B60:]) == symbols["pad_tx"]
    assert destination(0xEF10, before[0x9F10:]) == symbols["mouse_poll"]
    assert destination(0xEF26, before[0x9F26:]) == 0x80D0
    assert before[0x8F12:0x8F1B] == bytes.fromhex("09211101000122a600")
    result = bytearray(before)
    result[0x8F19] = len(hid)
    assert before[0xAF28:] == b"\xff" * 216
    result[0xAF28 : 0xAF28 + len(hid)] = hid
    bounds = {
        "hook": (0xEF26, 4),
        "ctrl": (0xEF60, 160),
        "extra": (0xFA20, 120),
        "mouse": (0xFA98, 1096),
        "desc": (0xFEE0, 72),
    }
    sections = {
        name: (int(a), int(n))
        for name, n, a in re.findall(
            r"^\.(\w+)\s+(\d+)\s+(\d+)", tc("size", "-A", "wheel.elf"), re.M
        )
    }
    assert sections.keys() == bounds.keys()
    for name, (pc, size) in sections.items():
        addr, limit = bounds[name]
        assert pc == addr and 0 < size <= limit
        tc("objcopy", "-O", "binary", "-j", "." + name, "wheel.elf", name + ".part")
        code = (out / (name + ".part")).read_bytes()
        assert len(code) == size
        off = addr - 0x5000
        if name == "hook":
            assert size == 4 and destination(addr, code) == symbols["wheel_control"]
        elif name == "extra":
            assert before[off : off + size] == bytes(size)
        elif name != "mouse":
            assert before[off : off + size] == b"\xff" * size
        result[off : off + size] = code
    result[: d.IMAGE_SIZE] = d.fix_dongle_checksums(result[: d.IMAGE_SIZE])
    changed = {i for i, (a, b) in enumerate(zip(before, result, strict=True)) if a != b}
    assert {i >> 12 for i in changed} == {8, 9, 10}
    # Only the relocated neutral packet address changes before step().
    assert {i for i in changed if 0xAA98 <= i < 0xAE30} == {0xAACC}
    assert before[0xAEB0:0xAEC3] == result[0xAECC:0xAEDF] == bytes([20]) + bytes(18)
    print("descriptor", len(hid), "changed", len(changed), "SHA-256", d.sha256(result))
    (out / "smooth.bin").write_bytes(result)
    (out / "smooth.hid").write_bytes(hid)


if __name__ == "__main__":
    build()
