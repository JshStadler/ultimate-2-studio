from pathlib import Path
import argparse
import sys

root = Path(__file__).resolve().parent
repo = root.parents[1]
sys.path.insert(0, str(root.parent))
from guarded import transition, pair, boot, flash, full

before = pair(
    repo / "build/precision",
    "4ef50406fdf4f869b94e426059e0a895f1a395dc9a17d9f94fc812408d9f6696",
    "8152087bfd96aababe9e6f324e46c822eb863a2b3f904f076c71d8793fff0818",
)
after = pair(
    repo / "build/dock",
    "10269ea85a34dd54c8efcc25256851c4c9426a9f81b0ac87bb2ea1dc8e893607",
    "85038ec3b4052a4526f49204d20723d6b3c5423c86f1316cb6532d3ec4c6185f",
)
allowed = {0xC000, 0xF000, 0x1C000, 0x28000}


def run(rollback, execute):
    return transition(before, after, allowed, rollback, execute)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--rollback", action="store_true")
    p.add_argument("--execute", action="store_true")
    args = p.parse_args()
    sys.exit(run(args.rollback, args.execute))
