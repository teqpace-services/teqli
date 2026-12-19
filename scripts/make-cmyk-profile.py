#!/usr/bin/env python3
"""Make bindings/render/icc/cmyk.icc, the press Teqli prints for when it isn't given a print shop's own profile.

The source is CGATS001Compat-v2-micro.icc (CC0, github.com/saucecontrol/Compact-ICC-Profiles): what each mix of
inks looks like on coated paper. A press file also needs the way back, the inks for each colour. That is worked
out here: the closest match, with black doing part of the work in dark and grey colours, and at most 300% ink.

Needs numpy. Run it again only to change those rules.
"""
import struct
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
GRID, MOST_INK = 25, 3.0

src = (ROOT / "scripts/cmyk-source.icc").read_bytes()
tags = {src[o:o + 4].decode(): struct.unpack(">II", src[o + 4:o + 12]) for o in range(132, 132 + 12 * struct.unpack(">I", src[128:132])[0], 12)}
at, size = tags["A2B0"]
a2b = src[at:at + size]
cin, cout, grid = a2b[8], a2b[9], a2b[10]
n_in, n_out = struct.unpack(">HH", a2b[48:52])
table = np.frombuffer(a2b[52:], ">u2").astype(float)
curves = table[:cin * n_in].reshape(cin, n_in) / 65535
lut = table[cin * n_in:cin * n_in + grid ** cin * cout].reshape([grid] * cin + [cout])
out_curves = table[cin * n_in + grid ** cin * cout:][:cout * n_out].reshape(cout, n_out)


def lab(ink):
    """What inks (…, 4), 0 to 1, look like, as L, a, b."""
    ink = np.clip(ink, 0, 1)
    p = np.stack([np.interp(ink[:, i], np.linspace(0, 1, n_in), curves[i]) for i in range(4)], 1) * (grid - 1)
    low = np.minimum(p.astype(int), grid - 2)
    f = p - low
    out = np.zeros((len(ink), 3))
    for corner in range(16):
        bits = np.array([(corner >> i) & 1 for i in range(4)])
        w = np.prod(np.where(bits, f, 1 - f), 1)
        out += w[:, None] * lut[tuple((low + bits).T)]
    out = np.stack([np.interp(out[:, i] / 65535, np.linspace(0, 1, n_out), out_curves[i]) for i in range(3)], 1)
    return np.stack([out[:, 0] / 65280 * 100, out[:, 1] / 256 - 128, out[:, 2] / 256 - 128], 1)


def inks(target):
    """The inks for colours given as L, a, b."""
    L, chroma = target[:, 0], np.hypot(target[:, 1], target[:, 2])
    # Black starts where colours get darker than a mid grey, and stays out of clean, strong colours.
    black = np.clip((78 - L) / 78, 0, 1) ** 1.35 * np.clip(1.05 - chroma / 110, 0.15, 1)
    x = np.concatenate([np.repeat(np.clip((100 - L) / 130, 0, 1)[:, None], 3, 1), black[:, None]], 1)
    root = np.array([0, 0, 0, 2.5])  # how strongly black is held to that rule, in colour-difference units

    def miss(x):
        over = np.maximum(0, x.sum(1) - MOST_INK)[:, None] * 120
        return np.concatenate([(lab(x) - target) * [1.4, 1, 1], (x - np.stack([x[:, 0] * 0] * 3 + [black], 1)) * root * 2, over], 1)

    damp = np.full(len(x), 1.0)
    r = miss(x)
    for _ in range(80):
        J = np.stack([(miss(x + d * np.where(x[:, [i]] > 0.5, -1, 1)) - r) / (1e-3 * np.where(x[:, [i]] > 0.5, -1, 1))
                      for i, d in enumerate(np.eye(4) * 1e-3)], 2)
        A = np.einsum("nki,nkj->nij", J, J) + (damp[:, None] * 30)[:, :, None] * np.eye(4)
        # An ink already at its end that wants to go further is left there.
        g = np.einsum("nki,nk->ni", J, r)
        stuck = ((x <= 0) & (g > 0)) | ((x >= 1) & (g < 0))
        A = np.where(stuck[:, :, None] | stuck[:, None, :], 0, A) + stuck[:, :, None] * np.eye(4)
        new = np.clip(x - np.linalg.solve(A, np.where(stuck, 0, g)[:, :, None])[:, :, 0], 0, 1)
        r2 = miss(new)
        better = (r2 ** 2).sum(1) < (r ** 2).sum(1)
        x, r = np.where(better[:, None], new, x), np.where(better[:, None], r2, r)
        damp = np.where(better, damp * 0.5, damp * 4).clip(1e-4, 1e6)
    return x


# The table's corners are Lab numbers: L to 100, a and b from -128 to 128.
step = np.arange(GRID) / (GRID - 1)
lab_grid = np.stack(np.meshgrid(step * 65535 / 652.8, step * 65535 / 256 - 128, step * 65535 / 256 - 128, indexing="ij"), -1).reshape(-1, 3)
found = inks(lab_grid)
found[(lab_grid[:, 0] >= 99.5) & (np.hypot(lab_grid[:, 1], lab_grid[:, 2]) < 4)] = 0  # paper stays clean


def mft2(i, o, g, body, entries=2):
    ramp = np.linspace(0, 65535, entries).round().astype(">u2").tobytes()
    ident = b"".join(struct.pack(">i", v) for v in (65536, 0, 0, 0, 65536, 0, 0, 0, 65536))
    return b"mft2\0\0\0\0" + bytes([i, o, g, 0]) + ident + struct.pack(">HH", entries, entries) + ramp * i + body + ramp * o


def text(kind, s):
    s = s.encode() + b"\0"
    return b"text\0\0\0\0" + s if kind == "text" else b"desc\0\0\0\0" + struct.pack(">I", len(s)) + s + bytes(78)


back = mft2(3, 4, GRID, (found * 65535).round().astype(">u2").tobytes())
wo, ws = tags["wtpt"]
gamut = mft2(3, 1, 2, np.zeros(8, ">u2").tobytes())
parts = [("desc", text("desc", "Teqli coated CMYK")), ("cprt", text("text", "CC0, from CGATS001Compat-v2-micro")), ("wtpt", src[wo:wo + ws]), ("A2B0", a2b), ("B2A0", back), ("gamt", gamut)]
where, body, start = {}, b"", 132 + 12 * 10
for name, data in parts:
    where[name] = (start + len(body), len(data))
    body += data + bytes(-len(data) % 4)
for other, same in [("A2B1", "A2B0"), ("A2B2", "A2B0"), ("B2A1", "B2A0"), ("B2A2", "B2A0")]:
    where[other] = where[same]
head = bytearray(src[:128])
head[4:8], head[12:16] = b"\0\0\0\0", b"prtr"
directory = struct.pack(">I", len(where)) + b"".join(k.encode() + struct.pack(">II", *v) for k, v in where.items())
head[0:4] = struct.pack(">I", start + len(body))
head[84:100] = bytes(16)
assert len(directory) == start - 128
out = ROOT / "bindings/render/icc/cmyk.icc"
out.write_bytes(bytes(head) + directory + body)

rgb_like = lab(found)
inside = np.abs(rgb_like - lab_grid).max(1) < 60
print(f"{out.name}: {out.stat().st_size // 1024} KB, most ink {found.sum(1).max() * 100:.0f}%")
for name, t in {"white": (100, 0, 0), "black": (12, 0, 0), "grey": (54, 0, 0), "red": (45, 62, 40), "navy": (9, -2, -18), "yellow": (85, 5, 80)}.items():
    i = inks(np.array([t], float))
    print(f"{name:7}", (i[0] * 100).round().astype(int), "looks", lab(i)[0].round(1), "wanted", t)
