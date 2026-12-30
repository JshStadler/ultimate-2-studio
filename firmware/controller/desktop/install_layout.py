from controller import after, pair, repo, transition, allowed
import argparse

trial = pair(
    repo / "build/layout",
    "10269ea85a34dd54c8efcc25256851c4c9426a9f81b0ac87bb2ea1dc8e893607",
    "bed96e4e9a53e16ed0213a88d2babe9403653e991140063f520a164bd8a394e0",
)

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--rollback", action="store_true")
    p.add_argument("--execute", action="store_true")
    args = p.parse_args()
    raise SystemExit(transition(after, trial, allowed, args.rollback, args.execute))
