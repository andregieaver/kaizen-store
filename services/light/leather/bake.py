"""bake.py <settled leather> <picture> : how the leather leans each way, how high it lies and how much light gets into its folds, as four grey pictures beside one another, seen straight from above (leather.c, src/lib/showroom/bench.ts)."""
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates

# The same as in bench.ts (WRITTEN): the steepest it leans, and how high it reaches over its crown and how far under it, in millimetres.
LEAN, OVER, UNDER = 1.7, 6.0, 36.0
# One square, as in leather.c, and into how many dots it is divided.
TX, TZ, DOTS = 121.0, 121.5, 48

with open(sys.argv[1], "rb") as f:
    W, H = np.fromfile(f, np.int32, 2)
    P = np.fromfile(f, np.float32, W * H * 3).reshape(H, W, 3)
gx, gz = TX / DOTS, TZ / DOTS
jj, ii = np.mgrid[0:H, 0:W].astype(np.float32)
X, Z = ii * gx, jj * gz


def at(plane, j, i):
    return map_coordinates(plane, [j, i], order=1, mode="nearest")


# Where on the sheet of leather lies what is seen at each place: its threads have moved aside, found by going back a few times.
a, b = ii.copy(), jj.copy()
for _ in range(12):
    x, z = at(P[..., 0], b, a), at(P[..., 2], b, a)
    a = np.clip(a + 0.8 * (X - x) / gx, 0, W - 1)
    b = np.clip(b + 0.8 * (Z - z) / gz, 0, H - 1)
y = at(P[..., 1], b, a)
# The crown of a common square is where the bench's height is told.
y = gaussian_filter(y - np.percentile(y, 97), 0.8, mode="nearest")


def wave(v, size, seed):
    """Soft chance along a line, from 0 to 1."""
    lots, k = np.random.default_rng(seed).random(4000), np.floor(v / size).astype(int)
    s = v / size - k
    s = s * s * (3 - 2 * s)
    return lots[(k + 2000) % 4000] * (1 - s) + lots[(k + 2001) % 4000] * s


# What so coarse a net does not find. The thread of a seam gathers the leather on both its sides alike: small folds straight across it, each running out a finger's breadth into either
# square. off: how far from the seam, down: how far down it, end: how far to the next button, all in millimetres.
def folds(off, down, end, seed):
    way = 2 * np.pi * (down / 14 + 1.1 * (wave(down, 37, seed) - 0.5)) + 0.05 * off * (wave(down, 19, seed + 1) - 0.5)
    reach, much = 7 + 11 * wave(down, 47, seed + 2) ** 2, 0.15 + 0.85 * wave(down, 53, seed + 3)
    return much * (np.abs(np.sin(way / 2)) ** 0.7 - 0.7) * np.exp(-np.abs(off) / reach) * (1 - 0.7 * np.exp(-((off / 2) ** 2))) * (1 - np.exp(-((end / 13) ** 2)))


u, v = a / DOTS, b / DOTS
eu, ev = np.abs(u - np.round(u)) * TX, np.abs(v - np.round(v)) * TZ
for k in range(1, 4):
    y += 0.9 * np.where(np.abs(u - k) < 0.5, folds((u - k) * TX, v * TZ, ev, 100 + k), 0)
for k in range(1, 13):
    y += 0.9 * np.where(np.abs(v - k) < 0.5, folds((v - k) * TZ, u * TX, eu, 200 + 7 * k), 0)
# Where people sit long creases have grown, mostly across the bench, and no seam stops them. Each place: its middle and how far it reaches, in squares, and how many there are.
dice = np.random.default_rng(21)
for x0, z0, wide, far, many in ((1.95, 8.6, 1.1, 1.3, 13), (1.7, 4.0, 1.0, 1.3, 9), (0.8, 11.2, 0.6, 0.7, 3), (3.1, 1.6, 0.6, 0.8, 3), (2.9, 6.3, 0.7, 0.9, 3)):
    for _ in range(many):
        cx, cz = (x0 + wide * dice.normal() * 0.6) * TX, (z0 + far * dice.normal() * 0.6) * TZ
        turn, long, deep, bow = np.radians(dice.normal() * 26), dice.uniform(55, 135), dice.uniform(0.35, 1.0), dice.normal() * 0.0022
        s, t = (X - cx) * np.cos(turn) + (Z - cz) * np.sin(turn), (Z - cz) * np.cos(turn) - (X - cx) * np.sin(turn)
        t = t - bow * s * s - 2.6 * (wave(s, 37, int(dice.integers(1 << 30))) - 0.5)
        y += 1.1 * deep * np.clip(1 - (s / long) ** 2, 0, 1) ** 1.2 * (0.45 * np.exp(-(((np.abs(t) - 5.5) / 3.5) ** 2)) - np.exp(-np.abs(t) / 2.4))
y = gaussian_filter(y, 0.45, mode="nearest")
low = y.copy()
# The foam is rounded along the edge, down to the cord that is sewn in there (TOP.under): more softly here than there, as it was cut and has been leaned on.
DOWN = 14.0
rng = np.random.default_rng(8)
ROUND = 37.0 * (1 + 0.42 * np.clip(gaussian_filter(rng.standard_normal((H, W)), 34, mode="nearest") * 34 * 3.2, -1, 1))
near = np.clip(1 - np.minimum(np.minimum(X, X[0, -1] - X), np.minimum(Z, Z[-1, 0] - Z)) / ROUND, 0, 1)
y = y - DOWN * (1 - np.sqrt(1 - 0.94 * near**2)) / (1 - np.sqrt(0.06))
dx, dz = np.gradient(y, axis=1) / gx, np.gradient(y, axis=0) / gz
# How much of what is overhead is seen from each place. In a seam itself, thinner than a dot of this picture, no light is left.
WAYS = 24
sky = np.zeros_like(y)
for k in range(WAYS):
    t = 2 * np.pi * (k + 0.5) / WAYS
    up = np.zeros_like(y)
    for r in (1, 1.6, 2.4, 3.4, 4.8, 6.6, 9, 12, 16, 21, 27, 34):
        up = np.maximum(up, (at(low, jj + np.sin(t) * r, ii + np.cos(t) * r) - low) / (r * 0.5 * (gx + gz)))
    sky += 1 - up**2 / (1 + up**2)
sky /= WAYS
seam = np.minimum(np.abs((a / DOTS + 0.5) % 1 - 0.5) * TX, np.abs((b / DOTS + 0.5) % 1 - 0.5) * TZ)
sky *= 1 - 0.75 * np.exp(-((seam / 3.2) ** 2))

grey = np.concatenate([0.5 + 0.5 * dx / LEAN, 0.5 + 0.5 * dz / LEAN, (y + UNDER) / (OVER + UNDER), sky], 1)
Image.fromarray((np.clip(grey, 0, 1) * 255 + 0.5).astype(np.uint8)).save(sys.argv[2], "WEBP", quality=86, method=6)
