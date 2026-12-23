"""Writes a sheet of light small enough for a page: a small picture of how bright each part is, in stops and without loss, and a large one of how
much every sample differs from that, with the light's colour above it at half the size. All of it is grey: a picture format that keeps its
colours coarsely would smear one surface's into the next. The browser puts the parts together (`photo-shaders.ts`, `LIGHT_OF`)."""
import io

import numpy as np
from PIL import Image

# The small picture has one dot for so many samples each way; what its 256 steps span, in stops from the darkest. A little is added to all
# light before it is counted in stops and taken off again after: in what is all but black the stops would only follow the grain.
STEP = 4
DARKEST, STOPS = -8.0, 14.0
ADDED = 2.0**DARKEST


def spread(a, known):
    """Fills what no surface is on from what is beside it, coarse to fine, so nothing jumps at a surface's edge."""
    if known.all() or a.shape[0] <= 2:
        return np.where(known[..., None], a, a[known].mean(0) if known.any() else DARKEST)
    h = a.shape[0] // 2
    w = known.astype(np.float32)
    total = (a * w[..., None]).reshape(h, 2, h, 2, 3).sum((1, 3))
    count = w.reshape(h, 2, h, 2).sum((1, 3))
    coarse = spread(total / np.maximum(count, 1e-6)[..., None], count > 0)
    return np.where(known[..., None], a, np.repeat(np.repeat(coarse, 2, 0), 2, 1))


def enlarged(low, step):
    """As a graphics card reads a small picture smoothly."""
    s = low.shape[0]
    x = (np.arange(s * step) + 0.5) / step - 0.5
    i = np.floor(x).astype(int)
    f = (x - i).astype(np.float32)
    a, b = np.clip(i, 0, s - 1), np.clip(i + 1, 0, s - 1)
    rows = low[a] * (1 - f)[:, None, None] + low[b] * f[:, None, None]
    return rows[:, a] * (1 - f)[None, :, None] + rows[:, b] * f[None, :, None]


def webp(picture, **how):
    # A picture's first row is its top: the sheet's rows run from the bottom up.
    held = io.BytesIO()
    Image.fromarray(picture[::-1]).convert("RGB").save(held, "WEBP", method=6, **how)
    return held.getvalue()


def folded(x):
    """A difference in stops as a grey: fine near none, and never out of room."""
    return 0.5 + 0.5 * x / (1 + np.abs(x))


def unfolded(c):
    y = c * 2 - 1
    return y / np.maximum(1 - np.abs(y), 0.004)


def packed(light, ids, quality=90, step=STEP):
    """(the small picture's file, the large one's file, how far off the light is once read back: the middle and the 95th hundredth of samples)."""
    size = light.shape[0]
    stops = spread(np.log2(np.clip(light + ADDED, ADDED, 2.0 ** (DARKEST + STOPS))), ids > 0)
    grey = stops.mean(2)
    small = np.round((grey.reshape(size // step, step, size // step, step).mean((1, 3)) - DARKEST) / STOPS * 255).astype(np.uint8)
    base = enlarged(small[..., None].astype(np.float32) / 255 * STOPS + DARKEST, step)[..., 0]
    half = size // 2
    large = np.zeros((size + half, size), np.float32)
    large[:size] = folded(grey - base)
    # The colour: how many stops its red and its blue lie over its green.
    for k, one in enumerate((0, 2)):
        large[size:, k * half : (k + 1) * half] = folded((stops[..., one] - stops[..., 1]).reshape(half, 2, half, 2).mean((1, 3)))
    files = webp(small, lossless=True, exact=True), webp(np.round(large * 255).astype(np.uint8), quality=quality)
    back = np.asarray(Image.open(io.BytesIO(files[1])).convert("RGB"), np.float32)[::-1, :, 1] / 255
    red, blue = (enlarged(unfolded(back[size:, k * half : (k + 1) * half])[..., None], 2)[..., 0] for k in (0, 1))
    green = base + unfolded(back[:size]) - (red + blue) / 3
    read = 2.0 ** np.clip(np.dstack([green + red, green, green + blue]), -20, 8) - ADDED
    on = (ids > 0) & (light.max(2) > 0.004)
    if not on.any():  # a room without this kind of lamp: its sheet is black, and there is nothing to be off by
        return files[0], files[1], 0.0, 0.0
    off = np.abs(read - light).max(2)[on] / np.maximum(light.max(2)[on], 0.02)
    return files[0], files[1], float(np.median(off)), float(np.quantile(off, 0.95))


if __name__ == "__main__":
    import os
    import sys

    source, out = sys.argv[1:3]
    os.makedirs(out, exist_ok=True)
    ids = np.load(source + "/ids.npy")
    for name in ("sky", "sun", "spots", "strips", "halo"):
        a, b, middle, most = packed(np.load(f"{source}/{name}.npy").astype(np.float32), ids, *(int(v) for v in sys.argv[3:5]))
        open(f"{out}/{name}-low.webp", "wb").write(a)
        open(f"{out}/{name}.webp", "wb").write(b)
        print(f"{name}: {len(a) / 1000:.0f} + {len(b) / 1000:.0f} kB, off by {100 * middle:.2f} % (95 in 100 under {100 * most:.2f} %)")
