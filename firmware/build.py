# SPDX-License-Identifier: GPL-3.0-or-later
"""Rebuild and simulate the two locally tested U2W LED images without USB access."""

import argparse
import os
from pathlib import Path


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "stock",
        type=Path,
        help="Untouched Ultimate 2 Wireless v1.10 application backup or stock DAT",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=Path(__file__).parent / "build",
        help="Local output folder",
    )
    args = parser.parse_args()
    if not __debug__:
        parser.error(
            "Run without -O so the firmware checks and simulation assertions are enabled."
        )
    if not args.stock.is_file():
        parser.error("Provide a local v1.10 stock application or DAT file.")
    os.environ["U2W_LOCAL_STOCK"] = str(args.stock.resolve())
    import dim_elite
    import profile_timeout

    args.out.mkdir(parents=True, exist_ok=True)
    dim_elite.build_home(args.out)
    profile_timeout.build_timeout(args.out)
    print(f"Verified all images in {args.out.resolve()}. No device was accessed.")


if __name__ == "__main__":
    main()
