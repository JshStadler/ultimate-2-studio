"""Offline release builder. Never connects to either device."""

import argparse
import hashlib
import json
import os
from pathlib import Path
import shlex
import subprocess
import sys

ROOT = Path(__file__).resolve().parent
PINS = json.loads((ROOT / "release.json").read_text())
STOCK = "inputs/u2w-stock-v1.10.image.bin"


def verify(path):
    data = (ROOT / path).read_bytes()
    if {"size": len(data), "sha256": hashlib.sha256(data).hexdigest()} != PINS[path]:
        raise ValueError(f"Release mismatch for {path}")
    print("Verified", path, flush=True)


def run(*args):
    print("Running", *args, flush=True)
    subprocess.run(args, cwd=ROOT, check=True)


def py(*args):
    run(sys.executable, "-B", *args)


def select_tools(folder, version):
    if folder:
        os.environ["PATH"] = (
            str(Path(folder).resolve()) + os.pathsep + os.environ["PATH"]
        )
    line = subprocess.check_output(
        ["tc32-elf-gcc", "--version"], text=True
    ).splitlines()[0]
    if version not in line:
        raise RuntimeError(f"Expected TC32 {version}, found {line}")
    print(line, flush=True)


def build():
    select_tools(os.getenv("TC32_OLD"), "1.3")
    py("build.py", STOCK)
    py(
        "wireless/build_wireless.py",
        STOCK,
        "build/elite-home1-profile2s.image.bin",
        "wireless/mirror.json",
        "build/home20-bt.bin",
    )
    steps = [
        ("runtime", ["home20-bt"], "runtime"),
        ("steady", ["runtime"], "steady"),
        ("contrast", ["runtime", "steady"], "contrast"),
        ("unified", ["contrast"], "unified"),
        ("tune", ["unified"], "tune"),
        ("power", ["tune"], "saver"),
    ]
    for script, inputs, dest in steps:
        py(
            f"wireless/build_{script}.py",
            STOCK,
            *[f"build/{f}.bin" for f in inputs + [dest]],
        )
    select_tools(os.environ["TC32_NEW"], "1.5")
    py("controller/startup/pad.py")
    py("controller/startup/test_pad.py")
    for stage in ("bluetooth", "recovery", "idle"):
        py(f"controller/{stage}/build.py")
    py("receiver/build.py")


def host_tests():
    compiler = shlex.split(os.environ.get("CC", "cc"))
    vendor = "vendor/u2w/patches/u2w"
    tests = [
        ("wireless/test_power.c", []),
        ("wireless/test_unified.c", ["-DPOWER"]),
        ("wireless/test_tune.c", []),
        ("controller/recovery/test.c", []),
        ("controller/idle/test.c", []),
        ("receiver/test.c", []),
        (
            "controller/bluetooth/test_bt.c",
            [
                "-DHOST_TEST",
                "-DSW1_MODE",
                "-I" + vendor,
                *[vendor + "/" + f for f in ("sw1_proto.c", "sw1_gatt.c", "csa2.c")],
            ],
        ),
    ]
    for src, extra in tests:
        exe = ROOT / "build" / (src[:-2].replace("/", "-") + ".exe")
        run(*compiler, "-std=gnu11", "-UNDEBUG", src, *extra, "-o", exe)
        run(exe)


def main():
    if not __debug__:
        raise RuntimeError("Keep Python assertions enabled")
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--verify-only",
        action="store_true",
        help="Check existing images and run offline simulations",
    )
    args = parser.parse_args()
    for path in PINS:
        if path.startswith("inputs/"):
            verify(path)
    if not args.verify_only:
        build()
    for path in PINS:
        if path.startswith("build/"):
            verify(path)
    py("controller/bluetooth/inspect_gatt.py")
    py("controller/idle/test_install.py")
    py("receiver/receiver.py")
    if not args.verify_only:
        host_tests()
    print("PASS: offline release checks. No devices accessed.")


if __name__ == "__main__":
    main()
