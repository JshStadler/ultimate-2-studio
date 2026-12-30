"""Generate reversible U2 binary patches and a source-only archive. Run in source root."""

import hashlib, json, zipfile, sys, struct
from pathlib import Path

base = Path(__file__).resolve().parent


def sha(b):
    return hashlib.sha256(b).hexdigest()


def payload(name):
    b = (base / name).read_bytes()
    if name.endswith("/pad.bin"):
        b += (base / name.replace(".bin", ".tail.bin")).read_bytes()
    return b


def patch(a, b):
    assert len(a) == len(b)
    x = bytes(i ^ j for i, j in zip(a, b))
    out = bytearray(b"U2P1")
    i = 0
    while i < len(x):
        if not x[i]:
            i += 1
            continue
        j = i + 1
        while j < len(x) and j - i < 65535 and any(x[j : j + 5]):
            j += 1
        out += struct.pack("<IH", i, j - i) + x[i:j]
        i = j
    return bytes(out)


def main(out):
    out.mkdir(parents=True, exist_ok=True)
    release = {}
    for device, n, boot, files in [
        (
            "pad",
            0x24000,
            "faab5fff75e88556749d15980f84926592fc04329da2866e9af36919af529fa5",
            [
                (
                    "stock",
                    "inputs/u2w-stock-v1.10.image.bin",
                    "66c9d0e9a9c6f63124243ea1ae368a840ef177c7500b04eeb401b7218ea294d3",
                ),
                (
                    "desktop",
                    "build/desktop/pad.bin",
                    "5fb44f116dda73f56045d1426bb9b1df2dbf64242d3fae0c0ecbefc16c270a30",
                ),
                (
                    "trial",
                    "build/layout/pad.bin",
                    "21d6d1934a2fca8696cf6506f95a30ddacd21771468be61dc03158e5c6d08f0a",
                ),
            ],
        ),
        (
            "receiver",
            0xC000,
            "20b9904986708ffae77491630faa24a5fb98ef073cdb557488a82be05e9ce5e7",
            [
                (
                    "stock",
                    "inputs/u2w-dongle-v1.06-stock.bin",
                    "7504ed44a2775d3d300f058c4c27d431a21462b0cb8d9b65b2d2735565a476b5",
                ),
                (
                    "desktop",
                    "build/mouse/desktop.bin",
                    "36da7accabe291f26e6c298ef9bdea9237a06ba4a0c8ae187ccbc73ad834b0e9",
                ),
                (
                    "trial",
                    "build/mouse/fast.bin",
                    "675c333a5535ea893b1535dd964b74eb6a2eda7f7f3e6b2c3365639d409471e6",
                ),
            ],
        ),
    ]:
        item = release[device] = {"length": n, "boot": boot}
        for version, name, pin in files:
            data = payload(name).ljust(n, b"\xff")
            if sha(data) != pin:
                raise ValueError(name)
            if version == "stock":
                stock = data
                item["stock"] = pin
                continue
            delta = patch(stock, data)
            filename = f"{device}-{version}-{sha(delta)[:10]}.bin"
            (out / filename).write_bytes(delta)
            item[version] = {"hash": pin, "file": filename, "patch": sha(delta)}
    (out / "manifest.json").write_text(
        json.dumps(release, indent=2) + "\n", newline="\n"
    )
    with zipfile.ZipFile(out / "source.zip", "w", zipfile.ZIP_DEFLATED) as archive:
        for path in sorted(base.rglob("*")):
            rel = path.relative_to(base)
            if (
                rel.parts[0]
                not in ("vendor", "controller", "wireless", "receiver", "src")
                and len(rel.parts) > 1
            ):
                continue
            if (
                path.name in ("LICENSE", "CREDITS.md", "BUILD.md")
                or path.suffix in (".h", ".c", ".s", ".py", ".ld", ".json")
                and path.name != "manifest.json"
            ):
                archive.write(path, rel.as_posix())
    print("Exported", len(archive.namelist()), "source files")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
