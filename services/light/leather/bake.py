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
# The crown of a common square is where the bench's height is told. It is drawn a fifth less deep than it settled.
y = 0.8 * gaussian_filter(y - np.percentile(y, 97), 0.8, mode="nearest")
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
Image.fromarray((np.clip(grey, 0, 1) * 255 + 0.5).astype(np.uint8)).save(sys.argv[2], "WEBP", quality=75, method=6)
