"""A sheet of light is packed whatever is on it. Run by `.github/workflows/light.yml` before an install: python services/light/pack_test.py"""
import numpy as np
from pack import packed

ids = np.ones((256, 256), int)
ids[:, 200:] = 0
for name, much in (("lit", 0.3), ("dark", 0.0)):
    small, large, middle, most = packed(np.full((256, 256, 3), much, np.float32), ids)
    assert small[8:12] == large[8:12] == b"WEBP", name
    assert 0 <= middle <= most < 0.05, f"{name}: off by {middle}, {most}"
print("Lit and dark sheets are packed.")
