"""Opt-in one-attachment Xbox 360 USB identity for the Studio trial."""

from attach360 import attach, boot, repo

src = repo / "build/studio"
out = repo / "build/wired360"
old = (src / "pad.bin").read_bytes()
prefix = (src / "pad.tail.bin").read_bytes()
assert (
    boot.sha256(old)
    == "0ec8e229b22f28eb064613f281b72cf22a3a1fbf5797bfd9b1223853452a7649"
)
assert (
    boot.sha256(prefix)
    == "2556660868b093f5a17e5f29b499e8d0dccc24cbae9da3c6524a45dcb8a4dfba"
)
pool = boot.APP_END + len(prefix)
assert pool == 0x28DC8


def build():
    return attach(old, prefix)


if __name__ == "__main__":
    image, tail, syms = build()
    out.mkdir(exist_ok=True)
    print({k: hex(v) for k, v in syms.items()})
    for name, data in (("pad.bin", image), ("pad.tail.bin", tail)):
        boot.atomic_write_bytes(out / name, data)
        print(name, len(data), boot.sha256(data))
