"""Writes a sheet of light small enough for a page: a small picture of how bright each part is, in stops and without loss, and a full-size one of
how much every sample differs from that. The browser puts the two together (`photo-shaders.ts`, `lightOf`)."""
import io

import numpy as np
from PIL import Image

# The small picture has one dot for so many samples each way; what its 256 steps span, in stops from the darkest.
STEP = 8
DARKEST, STOPS = -14.0, 20.0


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
    Image.fromarray(picture[::-1]).save(held, "WEBP", method=6, **how)
    return held.getvalue()


def packed(light, ids, quality=92, step=STEP):
    """(the small picture's file, the full one's file, how far off the light is once read back: the middle and the 95th hundredth of samples)."""
    size = light.shape[0]
    stops = np.log2(np.clip(light, 2.0**DARKEST, 2.0 ** (DARKEST + STOPS)))
    whole = spread(stops, ids > 0)
    low = whole.reshape(size // step, step, size // step, step, 3).mean((1, 3))
    small = np.round((low - DARKEST) / STOPS * 255).astype(np.uint8)
    base = enlarged(small.astype(np.float32) / 255 * STOPS + DARKEST, step)
    x = whole - base
    full = np.round((0.5 + 0.5 * x / (1 + np.abs(x))) * 255).astype(np.uint8)
    files = webp(small, lossless=True, exact=True), webp(full, quality=quality)
    back = np.asarray(Image.open(io.BytesIO(files[1])).convert("RGB"), np.float32)[::-1] / 255
    y = back * 2 - 1
    read = 2.0 ** (base + y / np.maximum(1 - np.abs(y), 0.004))
    on = (ids > 0) & (light.max(2) > 0.004)
    off = np.abs(read - light)[on] / np.maximum(light[on], 0.004)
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
