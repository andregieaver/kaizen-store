// Test support for the photoreal look (D1080). Not imported by the app.

import type { Triple } from "./options";
import { BOX_DOTS, PIECE_DOTS, RAY_WIDTH } from "./rays";
import type { Rays } from "./rays";
import { cross, dot } from "./solid";

/** What the shader asks of the two pictures of numbers, asked without a graphics card: which piece a ray meets first, and how far off. */
export function firstMet(rays: Rays, from: Triple, way: Triple): { far: number; info: number; s: number; t: number } | null {
  const across = Math.floor(RAY_WIDTH / PIECE_DOTS);
  const stack = [0];
  let best: { far: number; info: number; s: number; t: number } | null = null;
  while (stack.length > 0) {
    const b = stack.pop()! * BOX_DOTS * 4;
    let [near, far] = [0, best?.far ?? Infinity];
    for (let i = 0; i < 3; i += 1) {
      const [p, q] = [(rays.boxes[b + i] - from[i]) / way[i], (rays.boxes[b + 4 + i] - from[i]) / way[i]];
      near = Math.max(near, Math.min(p, q));
      far = Math.min(far, Math.max(p, q));
    }
    if (near > far + 1e-5) continue;
    const [start, count] = [rays.boxes[b + 3], rays.boxes[b + 7]];
    if (count === 0) {
      stack.push(start, start + 1);
      continue;
    }
    for (let k = start; k < start + count; k += 1) {
      const at = (Math.floor(k / across) * RAY_WIDTH + (k % across) * PIECE_DOTS) * 4;
      const read = (dots: number): Triple => [rays.pieces[at + dots * 4], rays.pieces[at + dots * 4 + 1], rays.pieces[at + dots * 4 + 2]];
      const [o, u, v] = [read(0), read(1), read(2)];
      const n = cross(u, v);
      const down = dot(n, way);
      if (down === 0) continue;
      const away = dot([o[0] - from[0], o[1] - from[1], o[2] - from[2]], n) / down;
      if (!(away > 1e-5) || (best && away >= best.far)) continue;
      const q: Triple = [from[0] + way[0] * away - o[0], from[1] + way[1] * away - o[1], from[2] + way[2] * away - o[2]];
      const [s, t] = [dot(q, u), dot(q, v)];
      if (s < 0 || s > 1 || t < 0 || t > 1) continue;
      const hole = rays.pieces[at + 7];
      const r = Math.hypot(2 * s - 1, 2 * t - 1);
      if (hole >= 0 && (r > 1 || r < hole)) continue;
      best = { far: away, info: rays.pieces[at + 3], s, t };
    }
  }
  return best;
}
