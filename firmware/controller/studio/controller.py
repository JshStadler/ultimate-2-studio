from pathlib import Path
import argparse
import sys

root = Path(__file__).resolve().parent
repo = root.parents[1]
sys.path.insert(0, str(root.parent))
from guarded import transition, pair, boot, flash, full

before = pair(
    repo / "build/idle",
    "840ec6853eadfe99d4a473d87b71438d5eb4ff73df20be01f53d16c82c189a2f",
    "441f20840fe3deed3bb2a8b12c87b935bb6988e012c29b937e91585d6fa17624",
)
after = pair(
    repo / "build/studio",
    "0ec8e229b22f28eb064613f281b72cf22a3a1fbf5797bfd9b1223853452a7649",
    "2556660868b093f5a17e5f29b499e8d0dccc24cbae9da3c6524a45dcb8a4dfba",
)
allowed = {0xD000, 0x1B000, 0x1C000, 0x28000}


def run(rollback, execute):
    return transition(before, after, allowed, rollback, execute)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--rollback", action="store_true")
    p.add_argument("--execute", action="store_true")
    args = p.parse_args()
    sys.exit(run(args.rollback, args.execute))
