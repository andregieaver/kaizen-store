"""veins.py <white marble's picture> <picture> : eight slabs of black marble, how light the stone is and how white its veins, in one grey picture laid out as the white one is (MARBLES and VEINED in src/lib/showroom/glsl/floor.ts).

Black marble is not white marble turned round. It cracked, and the cracks filled with calcite: so its veins are few and thin, run on through a whole slab and most of them one way, branch at sharp
angles or part and meet again, swell and thin as they go and fade where they dive under the face; and some slabs have hardly any.
"""
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

# The same as in glsl/floor.ts: the light of the bare stone (its mean), and between which two values a vein goes from nothing to white.
STONE, FROM, TO = 0.04, 0.07, 0.95
SCALE = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0  # a smaller picture, to try things
WIDE, HIGH = int(1365 * SCALE), int(682 * SCALE)
FINE = 2  # each dot is drawn as so many by so many
rng = np.random.default_rng(23)


def clouds(high, wide, size, soft=1):
    """Chance numbers as smooth as `size` dots, of mean 0 and spread 1."""
    small = gaussian_filter(rng.normal(0, 1, (high // soft + 2, wide // soft + 2)), size / soft)
    whole = np.asarray(Image.fromarray(small.astype(np.float32)).resize((wide, high), Image.BICUBIC))
    return (whole - whole.mean()) / whole.std()


def along(count, step):
    """Chance numbers along a line, smooth over so many of its steps."""
    knots = rng.normal(0, 1, int(count / step) + 4)
    x = np.linspace(0, len(knots) - 3, count) + rng.random()
    i = np.floor(x).astype(int)
    t = x - i
    t = t * t * (3 - 2 * t)
    return knots[i] * (1 - t) + knots[i + 1] * t


def crack(a, b, rough):
    """The way from a to b as stone breaks: halved again and again, and each half thrown aside, by less and less, now and then sharply."""
    line = np.array([a, b], float)
    throw = rough * np.hypot(*(line[1] - line[0]))
    while np.hypot(*(line[1] - line[0])) > 5 * SCALE * FINE / 2 or len(line) < 5:
        way = line[1:] - line[:-1]
        side = np.stack([-way[:, 1], way[:, 0]], -1) / np.maximum(np.hypot(way[:, 0], way[:, 1]), 1e-6)[:, None]
        middle = line[:-1] + way * rng.uniform(0.35, 0.65, (len(way), 1)) + side * (np.clip(rng.standard_t(4, len(way)), -4, 4) * throw / 1.4)[:, None]
        whole = np.empty((len(line) + len(middle), 2))
        whole[0::2], whole[1::2] = line, middle
        line, throw = whole, 0.52 * throw
        if len(line) > 3000:
            break
    return line


def fill(face, line, wide, white):
    """Lays a vein on the face, so wide and so white at each of its points; where two meet the whiter one stays, and one thinner than a dot is paler for it."""
    high, long = face.shape
    for p, q, w, much in zip(line[:-1], line[1:], wide, white):
        if much < 0.02:
            continue
        r = 0.5 * w
        x0, x1 = int(max(min(p[0], q[0]) - r - 2, 0)), int(min(max(p[0], q[0]) + r + 3, long))
        y0, y1 = int(max(min(p[1], q[1]) - r - 2, 0)), int(min(max(p[1], q[1]) + r + 3, high))
        if x1 <= x0 or y1 <= y0:
            continue
        y, x = np.mgrid[y0:y1, x0:x1]
        d = q - p
        t = np.clip(((x - p[0]) * d[0] + (y - p[1]) * d[1]) / max(d @ d, 1e-9), 0, 1)
        off = np.hypot(x - p[0] - t * d[0], y - p[1] - t * d[1])
        np.maximum(face[y0:y1, x0:x1], np.clip(r + 0.5 - off, 0, min(1.0, w)) * much, out=face[y0:y1, x0:x1])


def vein(face, line, wide, white, rough, order=0, ends=False):
    """A vein, and all that branches off it."""
    n = len(line)
    step = np.hypot(*(line[1:] - line[:-1]).T).mean()
    slow = max(130 * SCALE, 16 * wide) / step  # a wide one changes only over many times its width, or it would be a string of beads
    swell = np.exp2(np.clip(0.95 * along(n, slow) + 0.35 * along(n, 0.3 * slow), -2.2, 1.1) + 0.07 * rng.normal(0, 1, n))
    dives = np.clip(0.8 + 0.55 * along(n, 1.3 * slow), 0, 1)
    if ends:
        t = np.linspace(0, 1, n)
        dives, swell = dives * np.clip(1.25 * (1 - t), 0, 1) ** 0.6, swell * (1 - 0.75 * t)
    # Its two sides are not each other's likeness.
    line = line + (0.14 * wide * swell * np.clip(along(n, max(3, 1.5 * wide / step)), -1.5, 1.5))[:, None] * np.array([0.6, 0.8])
    # Where it dives under the face it runs out to a point.
    fill(face, line, np.maximum(wide * swell * dives**0.8, 0.35), white * dives**0.4 * np.clip(6 * dives, 0, 1))
    if order > 2:
        return
    span = np.hypot(*(line[-1] - line[0]))
    for _ in range(rng.poisson((3.2, 1.6, 0.6)[order] * min(span / (0.8 * WIDE * FINE), 1.3))):
        k = rng.integers(int(0.05 * n), max(int(0.9 * n), int(0.05 * n) + 1))
        ahead = line[min(k + n // 12 + 1, n - 1)] - line[k]
        turn = rng.choice([-1, 1]) * rng.uniform(0.25, 0.95)
        way = np.array([np.cos(turn) * ahead[0] - np.sin(turn) * ahead[1], np.sin(turn) * ahead[0] + np.cos(turn) * ahead[1]])
        way *= (-1 if rng.random() < 0.3 else 1) * span * rng.uniform(0.1, 0.45) * 0.8**order / max(np.hypot(*way), 1e-6)
        vein(face, crack(line[k], line[k] + way, 1.1 * rough), wide * rng.uniform(0.3, 0.62), white * rng.uniform(0.55, 0.95), 1.1 * rough, order + 1, True)
    # Here and there it parts and meets itself again further on.
    for _ in range(rng.poisson((1.6, 0.5, 0.0)[order])):
        k = rng.integers(0, max(int(0.8 * n), 1))
        m = min(k + rng.integers(n // 20 + 2, n // 5 + 4), n - 1)
        if m > k + 2:
            vein(face, crack(line[k], line[m], 3 * rough), wide * rng.uniform(0.25, 0.5), white * rng.uniform(0.6, 0.95), rough, 3)


def slab(veins, wide, hairs):
    """One slab: so many veins from edge to edge, about how wide in dots, and so many hairs; what is white in it, and how light the stone is beside its mean."""
    w, h = WIDE * FINE, HIGH * FINE
    face = np.zeros((h, w), np.float32)
    lean = rng.uniform(0.35, 0.75) * rng.choice([-1, 1])
    for _ in range(veins):
        way = np.array([np.cos(a := lean + rng.normal(0, 0.16)), np.sin(a)]) * 0.75 * w
        middle = np.array([rng.uniform(0.12, 0.88) * w, rng.uniform(0.15, 0.85) * h])
        vein(face, crack(middle - way, middle + way, 0.045), wide * FINE * SCALE * np.exp2(rng.normal(-0.3, 0.8)), rng.uniform(0.75, 1.0), 0.045)
    for _ in range(hairs):
        way = np.array([np.cos(a := lean + rng.normal(0, 0.7)), np.sin(a)]) * rng.uniform(0.05, 0.3) * w
        middle = np.array([rng.uniform(0, 1) * w, rng.uniform(0, 1) * h])
        vein(face, crack(middle - way, middle + way, 0.06), 0.8 * FINE * SCALE * np.exp2(rng.normal(0, 0.5)), rng.uniform(0.18, 0.55), 0.06, 2, True)
    # The white is stone too: it is thinner here than there, and some light goes in and comes out beside it.
    face *= np.clip(0.86 + 0.13 * clouds(h, w, 3.2, 2) + 0.14 * clouds(h, w, 32, 8), 0.3, 1.0)
    face = face.reshape(HIGH, FINE, WIDE, FINE).mean((1, 3))
    face = 0.9 * face + 0.16 * gaussian_filter(face, 2.2 * SCALE)
    stone = np.exp2(0.24 * clouds(HIGH, WIDE, 56 * SCALE, 8) + 0.13 * clouds(HIGH, WIDE, 7 * SCALE, 2) + 0.1 * clouds(HIGH, WIDE, 0.9))
    return np.clip(face, 0, 1), stone / stone.mean()


# The slabs from the picture's lower left on: how many veins, how wide, how many hairs. The bold one is met once in eight.
KINDS = [(1, 2.4, 5), (0, 0.0, 4), (2, 3.6, 6), (0, 0.0, 9), (2, 1.6, 7), (1, 3.0, 4), (3, 1.2, 9), (1, 1.8, 6)]

white = Image.open(sys.argv[1]).convert("RGB")
if SCALE != 1:
    white = white.resize((3 * WIDE, 3 * HIGH))
sheet = np.asarray(white)[..., 1].astype(np.float32) / 255
sheet = np.where(sheet <= 0.04045, sheet / 12.92, ((sheet + 0.055) / 1.055) ** 2.4)  # its ninth field, a week's wear, is kept as it is
for which, kind in enumerate(KINDS):
    face, stone = slab(*kind)
    light = np.minimum(STONE * stone, 0.9 * FROM)
    t = np.clip(face / 0.06, 0, 1)
    light += (FROM + (TO - FROM) * face - light) * t * t * (3 - 2 * t)
    y, x = (2 - which // 3) * HIGH, which % 3 * WIDE
    sheet[y : y + HIGH, x : x + WIDE] = light
    print(f"slab {which}: {100 * face.mean():.2f} % white")
sheet = np.where(sheet <= 0.0031308, 12.92 * sheet, 1.055 * np.maximum(sheet, 1e-9) ** (1 / 2.4) - 0.055)
Image.fromarray((np.clip(sheet, 0, 1) * 255 + 0.5).astype(np.uint8)).save(sys.argv[2], **({"quality": 78, "method": 6} if sys.argv[2].endswith(".webp") else {}))
