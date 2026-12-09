/**
 * Marbled ink (the `marble` gradient style): rings of ink dropped on water, then stirred with a wavy stylus, as in
 * suminagashi and ebru. Drawn with the mathematics of marbling (Jaffer, Lu and others): a drop of radius r at c moves every
 * earlier point p to c + (p - c) * sqrt(1 + r^2 / |p - c|^2), which keeps the area of every ring, and a stylus slides each
 * point along its own line, which keeps it too. Curves are resampled as they stretch, so the lines stay smooth at any size.
 *
 * Pure and deterministic: one composition, worked out once and kept, the same on the server and in the builder. Only its
 * shapes are here; the colours are the gradient's own, set by CSS (the first is the water, the rest are the inks).
 */

/** The box the lines are worked out in; the picture covers any frame (`slice`), so its shape only sets the proportions. */
export const MARBLE_BOX = { width: 1200, height: 720 } as const;
/** The picture's `viewBox`: the box in half units, which the path data is written in. */
export const MARBLE_VIEWBOX = `0 0 ${MARBLE_BOX.width * 2} ${MARBLE_BOX.height * 2}`;

/** One line of ink: an SVG path in the `viewBox`, and which ink it is (taken round the gradient's inks, so one ink is enough). */
export type MarbleLine = { d: string; ink: 0 | 1 | 2 };

type Point = [number, number];
type Curve = { points: Point[]; ink: 0 | 1 | 2 };

/** A small, fixed random sequence: the same composition every time. */
function sequence(seed: number): () => number {
  let state = seed >>> 0;
  return () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
}

/** The longest a segment may grow before a point is put in its middle (box units). */
const SEGMENT = 10;
/** How far a simplified line may stray from the worked one (box units): less than a pixel at the box's size. */
const TOLERANCE = 2;
/** The order the inks come in, ring after ring: mostly the first, the others now and then. */
const INK_ORDER: readonly (0 | 1 | 2)[] = [0, 0, 1, 0, 0, 2];

function resample(curves: Curve[]) {
  for (const curve of curves) {
    const out: Point[] = [];
    const points = curve.points;
    for (let i = 0; i < points.length; i++) {
      const a = points[i];
      const b = points[(i + 1) % points.length];
      out.push(a);
      const extra = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / SEGMENT);
      for (let k = 1; k <= extra; k++) {
        const t = k / (extra + 1);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      }
    }
    curve.points = out;
  }
}

function drop(curves: Curve[], cx: number, cy: number, radius: number, ink: 0 | 1 | 2) {
  resample(curves);
  for (const curve of curves)
    for (const p of curve.points) {
      const dx = p[0] - cx;
      const dy = p[1] - cy;
      const grow = Math.sqrt(1 + (radius * radius) / (dx * dx + dy * dy || 1e-9));
      p[0] = cx + dx * grow;
      p[1] = cy + dy * grow;
    }
  const count = Math.max(24, Math.ceil((2 * Math.PI * radius) / SEGMENT));
  curves.push({
    ink,
    points: Array.from({ length: count }, (_, i): Point => {
      const turn = (2 * Math.PI * i) / count;
      return [cx + radius * Math.cos(turn), cy + radius * Math.sin(turn)];
    }),
  });
}

/**
 * A wavy stylus drawn through the whole tray: every point slides across by `amount` * sin(its height / `wave` turns),
 * the serpentine of ebru. Sliding along the stylus keeps every ring's area, as a drop does.
 */
function stir(curves: Curve[], along: "x" | "y", amount: number, wave: number, phase: number) {
  resample(curves);
  for (const curve of curves)
    for (const p of curve.points) {
      if (along === "x") p[0] += amount * Math.sin((2 * Math.PI * p[1]) / wave + phase);
      else p[1] += amount * Math.sin((2 * Math.PI * p[0]) / wave + phase);
    }
}

/** Douglas–Peucker: the fewest points that stay within `TOLERANCE` of the line. */
function simplify(points: Point[]): Point[] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [from, to] = stack.pop()!;
    const [ax, ay] = points[from];
    const [bx, by] = points[to];
    const length = Math.hypot(bx - ax, by - ay);
    let far = -1;
    let farthest = TOLERANCE;
    for (let i = from + 1; i < to; i++) {
      // A closed ring starts and ends on one point: there the distance is to that point, not to a line.
      const off =
        length < 1e-6
          ? Math.hypot(points[i][0] - ax, points[i][1] - ay)
          : Math.abs((points[i][0] - ax) * (by - ay) - (points[i][1] - ay) * (bx - ax)) / length;
      if (off > farthest) {
        farthest = off;
        far = i;
      }
    }
    if (far >= 0) {
      keep[far] = 1;
      stack.push([from, far], [far, to]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** The pieces of a closed curve that fall inside the box (with a margin, so a line leaves the frame cleanly). */
function runsInside(points: Point[]): Point[][] {
  const margin = 24;
  const inside = (p: Point) => p[0] > -margin && p[0] < MARBLE_BOX.width + margin && p[1] > -margin && p[1] < MARBLE_BOX.height + margin;
  const runs: Point[][] = [];
  let run: Point[] | null = null;
  for (let i = 0; i <= points.length; i++) {
    const p = points[i % points.length];
    if (inside(p)) (run ??= []).push(p);
    else if (run) {
      runs.push(run);
      run = null;
    }
  }
  if (run) runs.push(run);
  return runs.filter((r) => r.length > 1);
}

/** Numbers for path data, with a space only where a sign does not already part them. */
function numbers(values: number[]): string {
  return values.map((v, i) => (i === 0 || v < 0 ? `${v}` : ` ${v}`)).join("");
}

/**
 * A run as compact path data, in half box units (the `viewBox` is twice the box), so the curve is drawn in whole numbers:
 * straight to the first midpoint, then a quadratic curve through each midpoint with the point between as its handle, which
 * rounds off the corners a simplified line leaves at any size.
 */
function pathData(run: Point[]): string {
  const points: Point[] = [];
  for (const [x0, y0] of simplify(run)) {
    const x = Math.round(x0);
    const y = Math.round(y0);
    const last = points[points.length - 1];
    if (!last || last[0] !== x || last[1] !== y) points.push([x, y]);
  }
  if (points.length < 2) return "";
  // A whole ring (it ends where it starts) is drawn round from midpoint to midpoint and closed, so it has no corner.
  const last = points[points.length - 1];
  if (points.length > 3 && last[0] === points[0][0] && last[1] === points[0][1]) {
    points.pop();
    const n = points.length;
    let cx = points[n - 1][0] + points[0][0];
    let cy = points[n - 1][1] + points[0][1];
    const steps: number[] = [];
    for (let i = 0; i < n; i++) {
      const mx = points[i][0] + points[(i + 1) % n][0];
      const my = points[i][1] + points[(i + 1) % n][1];
      steps.push(2 * points[i][0] - cx, 2 * points[i][1] - cy, mx - cx, my - cy);
      cx = mx;
      cy = my;
    }
    return `M${points[n - 1][0] + points[0][0]} ${points[n - 1][1] + points[0][1]}q${numbers(steps)}z`;
  }
  const [fx, fy] = points[0];
  if (points.length === 2) return `M${2 * fx} ${2 * fy}l${numbers([2 * (points[1][0] - fx), 2 * (points[1][1] - fy)])}`;
  let cx = points[0][0] + points[1][0];
  let cy = points[0][1] + points[1][1];
  let d = `M${2 * fx} ${2 * fy}l${numbers([cx - 2 * fx, cy - 2 * fy])}q`;
  const steps: number[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const mx = points[i][0] + points[i + 1][0];
    const my = points[i][1] + points[i + 1][1];
    steps.push(2 * points[i][0] - cx, 2 * points[i][1] - cy, mx - cx, my - cy);
    cx = mx;
    cy = my;
  }
  const [lx, ly] = points[points.length - 1];
  d += numbers(steps);
  return `${d}l${numbers([2 * lx - cx, 2 * ly - cy])}`;
}

function compose(): MarbleLine[] {
  const next = sequence(7);
  const { width, height } = MARBLE_BOX;
  const curves: Curve[] = [];
  let ring = 0;
  // Drops on a loose grid of places, ring inside ring, big enough that neighbours meet: each pushes the ink already there outwards.
  const across = 3;
  const down = 2;
  for (let place = 0; place < across * down; place++) {
    const cx = ((place % across) + 0.1 + next() * 0.8) * (width / across);
    const cy = (Math.floor(place / across) + 0.15 + next() * 0.7) * (height / down);
    for (let j = 0; j < 12; j++) {
      drop(curves, cx + (next() - 0.5) * 30, cy + (next() - 0.5) * 30, (0.03 + next() * 0.022) * width, INK_ORDER[ring++ % INK_ORDER.length]);
    }
  }
  // Then stirred: a long wave across, a shorter one down, and a small one across to break the symmetry.
  stir(curves, "x", 0.11 * width, 0.95 * height, next() * 6.3);
  stir(curves, "y", 0.1 * height, 0.6 * width, next() * 6.3);
  stir(curves, "x", 0.035 * width, 0.33 * height, next() * 6.3);
  const lines: MarbleLine[] = [];
  for (const curve of curves)
    for (const run of runsInside(curve.points)) {
      const d = pathData(run);
      if (d) lines.push({ d, ink: curve.ink });
    }
  return lines;
}

let kept: readonly MarbleLine[] | undefined;

/** The lines of the marbled picture, worked out on first use and kept. */
export function marbleLines(): readonly MarbleLine[] {
  return (kept ??= Object.freeze(compose()));
}
