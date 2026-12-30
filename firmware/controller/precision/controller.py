from pathlib import Path
import argparse
import sys

root = Path(__file__).resolve().parent
repo = root.parents[1]
sys.path.insert(0, str(root.parent))
from guarded import transition, pair, boot, flash, full

before = pair(
    repo / "build/wired360",
    "3ec16607e417d96fef7cc892f8944c931a343a236458cf38ce7d38cc3caae814",
    "3f30d6a86590bdd04b3e307eee7449c4318f7af11d176ad79fdca2ee863230fb",
)
after = pair(
    repo / "build/precision",
    "4ef50406fdf4f869b94e426059e0a895f1a395dc9a17d9f94fc812408d9f6696",
    "8152087bfd96aababe9e6f324e46c822eb863a2b3f904f076c71d8793fff0818",
)
allowed = {0xA000, 0xB000, 0xD000, 0x1B000, 0x1C000, 0x28000}


def run(rollback, execute):
    return transition(before, after, allowed, rollback, execute)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--rollback", action="store_true")
    p.add_argument("--execute", action="store_true")
    args = p.parse_args()
    sys.exit(run(args.rollback, args.execute))
