"""Common guarded controller installer for a pinned source, target and sector set."""

from pathlib import Path
import sys
from unittest.mock import patch

root = Path(__file__).resolve().parent
repo = root.parent
sys.path.insert(0, str(repo / "vendor/u2w/tools"))
import flash, u2w_boot as boot


def check(v, why):
    if not v:
        raise RuntimeError(why)


def pair(folder, sha, tail_sha):
    app = folder / "pad.bin"
    tail = folder / "pad.tail.bin"
    check(boot.sha256(app.read_bytes()) == sha, "unexpected image")
    check(boot.sha256(tail.read_bytes()) == tail_sha, "unexpected extension")
    return app, tail


def full(pair):
    return b"".join(f.read_bytes() for f in pair).ljust(
        boot.ERASE_END - boot.APP_START, b"\xff"
    )


def transition(before, after, allowed, rollback, execute):
    check(__debug__, "Assertions required")
    src, dst = (after, before) if rollback else (before, after)
    expected = full(src)
    target = full(dst)
    check(
        {
            boot.APP_START + i
            for i in range(0, len(expected), 4096)
            if expected[i : i + 4096] != target[i : i + 4096]
        }
        == allowed,
        "unexpected sector plan",
    )
    read, erase = boot.BootPad.read_range, boot.BootPad.erase_sector

    def guarded(self, addr, n, *args, **kwargs):
        data = read(self, addr, n, *args, **kwargs)
        if kwargs.get("label") == "preflight app+tail":
            check(
                addr == boot.APP_START and data == expected,
                "unexpected installed firmware or extension",
            )
            self.source_ok = True
        return data

    def guarded_erase(self, addr):
        check(
            getattr(self, "source_ok", False) and addr in allowed,
            "unexpected sector or no preflight",
        )
        return erase(self, addr)

    base = repo / "inputs/u2w-stock-v1.10.image.bin"
    argv = [
        "flash.py",
        "--base",
        str(base),
        "--image",
        str(dst[0]),
        "--tail",
        str(dst[1]),
    ]
    if execute:
        argv += ["--execute"]
    with (
        patch.object(boot.BootPad, "read_range", guarded),
        patch.object(boot.BootPad, "erase_sector", guarded_erase),
        patch.object(sys, "argv", argv),
    ):
        return flash.main()
