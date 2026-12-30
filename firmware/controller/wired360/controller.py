from pathlib import Path
import argparse
import sys

root = Path(__file__).resolve().parent
repo = root.parents[1]
sys.path.insert(0, str(root.parent))
from guarded import transition, pair, boot, flash, full

before = pair(
    repo / "build/studio",
    "0ec8e229b22f28eb064613f281b72cf22a3a1fbf5797bfd9b1223853452a7649",
    "2556660868b093f5a17e5f29b499e8d0dccc24cbae9da3c6524a45dcb8a4dfba",
)
after = pair(
    repo / "build/wired360",
    "3ec16607e417d96fef7cc892f8944c931a343a236458cf38ce7d38cc3caae814",
    "3f30d6a86590bdd04b3e307eee7449c4318f7af11d176ad79fdca2ee863230fb",
)
allowed = {0xA000, 0x1C000, 0x28000}


def run(rollback, execute):
    return transition(before, after, allowed, rollback, execute)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--rollback", action="store_true")
    p.add_argument("--execute", action="store_true")
    args = p.parse_args()
    sys.exit(run(args.rollback, args.execute))
