"""Parse the generated HID short items and compare them to the installed inputs."""

from pathlib import Path


def fields(report):
    g, stack, collections, usages, offsets = {}, [], [], [], {}
    records = []
    pos = 0
    i = 0
    while i < len(report):
        tag = report[i]
        size = (0, 1, 2, 4)[tag & 3]
        data = report[i + 1 : i + 1 + size]
        assert tag != 254 and len(data) == size
        i += 1 + size
        item = tag >> 4
        val = int.from_bytes(data, "little", signed=item in (1, 3) and tag & 12 == 4)
        if tag & 12 == 4:
            if item == 10:
                stack.append(g.copy())
            elif item == 11:
                g = stack.pop()
            else:
                g[item] = val
        elif tag & 12 == 8:
            if item == 0:
                usages.append((g[0], val))
        else:
            if item == 10:
                pos += 1
                collections.append((val, pos))
            elif item == 12:
                collections.pop()
            else:
                assert item in (8, 9, 11)
                key = (item, g[8])
                start = offsets.get(key, 0)
                offsets[key] = start + g[7] * g[9]
                records.append(
                    (
                        key,
                        start,
                        g[7],
                        g[9],
                        val,
                        tuple(usages),
                        g[1],
                        g[2],
                        g.get(3, 0),
                        g.get(4, 0),
                        collections[-1],
                    )
                )
            usages = []
    assert not collections and not stack
    return records, offsets


if __name__ == "__main__":
    folder = Path(__file__).resolve().parents[2] / "build/mouse"
    old = (folder / "feedback.bin").read_bytes()
    trial = (folder / "smooth.bin").read_bytes()
    before, sizes = fields(old[0x9214:0x92BA])
    after, lens = fields(trial[0xAF28 : 0xAF28 + trial[0x8F19]])
    assert trial[0x8F19:0x8F1B] == bytes([214, 0])
    assert lens == {**sizes, (11, 4): 8} and sizes[8, 3] == 56
    assert [r[:-1] for r in before] == [r[:-1] for r in after if r[0] != (11, 4)]
    for i, usage in enumerate([(1, 56), (12, 568)]):
        (axis,) = [r for r in after if r[5] == (usage,)]
        assert axis[1] == 40 + 8 * i and axis[-1][0] == 2
        (mult,) = [r for r in after if r[-1] == axis[-1] and r[5] == ((1, 72),)]
        assert mult[:-1] == ((11, 4), 2 * i, 2, 1, 2, ((1, 72),), 0, 1, 1, 120)
    print(
        "PASS: original input/output fields, 8-byte ID 3, two independent multipliers in ID 4"
    )
