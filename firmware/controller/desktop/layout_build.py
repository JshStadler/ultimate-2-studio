from build import boot, repo, root, call, target
from pathlib import Path
import subprocess, tempfile, re

out = repo / "build/layout"


def build():
    app = (repo / "build/desktop/pad.bin").read_bytes()
    before = (repo / "build/desktop/pad.tail.bin").read_bytes()
    assert (
        boot.sha256(app)
        == "10269ea85a34dd54c8efcc25256851c4c9426a9f81b0ac87bb2ea1dc8e893607"
    )
    assert (
        boot.sha256(before)
        == "43940f03dc2281da0f6552148c649478695976205aa557d9d80c0f34656789e2"
    )
    start = target(0x28802, before[2:6])
    assert start == 0x28D6C
    tail = bytearray(before[: start - boot.APP_END])
    with tempfile.TemporaryDirectory() as tmp:

        def tc(tool, *args):
            return (
                subprocess.check_output(["tc32-elf-" + tool, *args], cwd=tmp)
                .decode("ascii", "replace")
                .replace("\r", "")
            )

        script = Path(tmp) / "layout.ld"
        script.write_text(
            "activity = 0x28788; apply_light = 0xcd00; copy = 0x135f0; load = 0xcef8; SECTIONS { .signal 0x28c80 : { *(.signal) } .layout 0x28d6c : { *(.text .text.*) . = ALIGN(4); *(.rodata .rodata.*) } /DISCARD/ : { *(.comment) *(.TC32.attributes) } }"
        )
        tc(
            "gcc",
            "-Os",
            "-std=gnu99",
            "-ffreestanding",
            "-fno-builtin",
            "-Wall",
            "-Werror",
            "-c",
            root / "layout.c",
            "-o",
            "rf.o",
        )
        tc("ld", "-N", "-T", script, "rf.o", "-o", "rf.elf")
        assert not tc("nm", "-u", "rf.elf").strip()
        sym = {
            s: int(a, 16)
            for a, s in re.findall(r"^(\w+) T (\w+)", tc("nm", "rf.elf"), re.M)
        }
        tc("objcopy", "-O", "binary", "-j", ".layout", "rf.elf", "rf.bin")
        code = (Path(tmp) / "rf.bin").read_bytes()
        tc("objcopy", "-O", "binary", "-j", ".signal", "rf.elf", "cue.bin")
        cue = (Path(tmp) / "cue.bin").read_bytes()
        print("cue",len(cue),"tail",len(tail)+len(code))
        assert sym["feedback"]==0x28c80 and len(cue)<=208
        tail[0x480:0x550]=cue.ljust(208,b"\x00")
        assert tail[0x196:0x198]==bytes.fromhex("1a20")
        tail[0x196:0x198]=bytes.fromhex("1a50") # clear QUIET and BLOCK together
        tail.extend(code)
    for pc, original, name in [
        (0x28802, start, "physical"),
        (0x28A3A, 0x28788, "mouse_activity"),
        (0x2892E, 0xCEF8, "seed_layout"),
    ]:
        i = pc - boot.APP_END
        assert target(pc, tail[i : i + 4]) == original and start <= sym[
            name
        ] < start + len(code)
        tail[i : i + 4] = call(pc, sym[name])
        assert target(pc, tail[i : i + 4]) == sym[name]
    assert len(tail) <= boot.TAIL_SIZE, len(tail)
    return app, bytes(tail)


if __name__ == "__main__":
    out.mkdir(exist_ok=True)
    for name, data in zip(("pad.bin", "pad.tail.bin"), build()):
        boot.atomic_write_bytes(out / name, data)
        print(name, len(data), boot.sha256(data))
