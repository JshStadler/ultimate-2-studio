from pathlib import Path
import argparse
import sys

root = Path(__file__).resolve().parent
repo = root.parents[1]
sys.path.insert(0, str(root.parent))
from guarded import transition, pair, boot, flash, full

before = pair(
    repo / "build/dock",
    "10269ea85a34dd54c8efcc25256851c4c9426a9f81b0ac87bb2ea1dc8e893607",
    "85038ec3b4052a4526f49204d20723d6b3c5423c86f1316cb6532d3ec4c6185f",
)
after = pair(
    repo / "build/desktop",
    "10269ea85a34dd54c8efcc25256851c4c9426a9f81b0ac87bb2ea1dc8e893607",
    "43940f03dc2281da0f6552148c649478695976205aa557d9d80c0f34656789e2",
)
allowed = {0x28000}


def run(rollback, execute):
    return transition(before, after, allowed, rollback, execute)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--rollback", action="store_true")
    p.add_argument("--execute", action="store_true")
    args = p.parse_args()
    sys.exit(run(args.rollback, args.execute))
