// The shapes of what grows in the garden: trunks and branches, clipped hedges, and where the leaves go.
// Pure arithmetic in metres, y up: no three.js and no page.

import type { Pair, Triple } from "./options";

/** A source of chance: every call gives the next number, from 0 up to but never 1. */
export type Chance = () => number;

/** More numbers kept for each corner of a shape: how many one corner has, and every corner's in turn. */
export interface ShapeExtra { size: number; data: number[] }

/**
 * A shape as it is gathered: each corner's place and the way it faces (three numbers a corner), where it lies on a
 * picture (two), the corners of each triangle in turn, how many corners there are, and whatever else each corner carries.
 */
export interface Shape { position: number[]; normal: number[]; uv: number[]; index: number[]; count: number; extra: Record<string, ShapeExtra> }

/** How one kind of tree grows. Lengths in metres; angles in radians from the limb a branch leaves. */
export interface TreeSpec {
  /** How tall the tree stands. */
  height: number;
  /** How long the trunk is, as a share of the height. */
  trunk: number;
  /** Half the trunk's width at its foot. */
  girth: number;
  /** How far up the trunk its first limbs leave it (0 to 1). */
  fork: number;
  /** How high the crown's middle is and how far it reaches up and down from there, as shares of the height. */
  crownAt: number;
  crownTall: number;
  /** How far the crown reaches to every side. */
  spread: number;
  /** How many limbs leave a limb: the trunk first, then each limb that leaves it, and so on to the twigs. */
  children: number[];
  /** The least and the most a limb turns away from the one it leaves. */
  angle: Pair;
  /** The least and the most a limb's length is of the one it leaves. */
  shrink: Pair;
  /** How far a limb strays from its line as it goes. */
  wander: number;
  /** How much a limb turns up as it goes, and how much it sinks: more the further from the trunk. */
  lift: number;
  droop: number;
  /** How many sprays of leaves a twig carries, and how big one is. */
  sprays: number;
  spray: number;
  /** How much of its width the trunk has lost at its top (0.5 where none is given). */
  taper?: number;
  /** How much the end of a limb gives in the wind: the trunk's first, then each limb's that leaves it. */
  flex?: number[];
  /** How far the trunk may lean (0.05 where none is given). */
  lean?: number;
  /** How far the way a spray points is tipped: up, or below 0 down, so that the leaves hang. */
  hang?: number;
  /** Seen only from far off: its thinnest twigs are given no wood. */
  coarse?: boolean;
}

/** A clump of leaf: its middle (x, y, z) and how far it reaches. */
export type LeafClump = [x: number, y: number, z: number, reach: number];

/**
 * Where one spray of leaves sits on a tree (`p`), which way it points (`d`), how big it is (`s`), how much it gives in
 * the wind (`flex`), how far out in the crown it lies (`out`, 0 to 1), a number of its own between 0 and 1 (`r`), and
 * the clump of leaf it belongs to.
 */
export interface TreeTip { p: Triple; d: Triple; s: number; flex: number; out: number; r: number; clump: LeafClump | null }

/** The round a tree's leaves keep within: its middle (`c`) and how far it reaches along x, y and z (`r`). */
export interface TreeCrown { c: Triple; r: Triple }

/** A grown tree: its trunk and limbs as one shape, where its sprays of leaves sit, and its crown. */
export interface Tree { wood: Shape; tips: TreeTip[]; crown: TreeCrown }

/** How a hedge is clipped: how far its edges are rounded, and how wide the small faces it is cut into are. */
export interface HedgeCut { round?: number; cell?: number }

/** The outline of a shape turned on a lathe: [radius, height] from foot (t = 0) to top (t = 1). */
export type Profile = (t: number) => Pair;

/** How finely a turned shape is made: how many rings from foot to top, and how many sides round. */
export interface TurnedCut { rings?: number; sides?: number }

/** How finely a ribbon is made (`steps` round its loop, `sides` round its band), and how many half turns it is twisted. */
export interface RibbonCut { steps?: number; sides?: number; twist?: number }

/** A place on a shape (`p`), with the way the shape faces there (`n`). */
export interface Spot { p: Triple; n: Triple }

/** A repeatable source of chance: the same seed grows the same tree. */
export function chance(seed: number): Chance {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const add = (a: Triple, b: Triple): Triple => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: Triple, b: Triple): Triple => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const scale = (a: Triple, s: number): Triple => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a: Triple, b: Triple) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Triple, b: Triple): Triple => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const long = (a: Triple) => Math.hypot(a[0], a[1], a[2]);
const unit = (a: Triple): Triple => {
  const l = long(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const across = (a: Triple) => unit(Math.abs(a[1]) < 0.9 ? cross(a, [0, 1, 0]) : cross(a, [1, 0, 0]));

const hash = (x: number, y: number, z: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export const ease = (t: number) => t * t * (3 - 2 * t);

/** Smooth unevenness between 0 and 1 at a place. */
export function noise(x: number, y: number, z: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const xf = ease(x - xi);
  const yf = ease(y - yi);
  const zf = ease(z - zi);
  const at = (i: number, j: number, k: number) => hash(xi + i, yi + j, zi + k);
  const x00 = lerp(at(0, 0, 0), at(1, 0, 0), xf);
  const x10 = lerp(at(0, 1, 0), at(1, 1, 0), xf);
  const x01 = lerp(at(0, 0, 1), at(1, 0, 1), xf);
  const x11 = lerp(at(0, 1, 1), at(1, 1, 1), xf);
  return lerp(lerp(x00, x10, yf), lerp(x01, x11, yf), zf);
}

/** An empty shape to gather corners and triangles into. `extra` names more numbers kept for each corner. */
export function shape(extra: Record<string, number> = {}): Shape {
  const made: Shape = { position: [], normal: [], uv: [], index: [], count: 0, extra: {} };
  for (const [name, size] of Object.entries(extra)) made.extra[name] = { size, data: [] };
  return made;
}

function corner(into: Shape, p: Triple, n: Triple, uv: Pair, more: Record<string, number | number[]> = {}) {
  into.position.push(p[0], p[1], p[2]);
  into.normal.push(n[0], n[1], n[2]);
  into.uv.push(uv[0], uv[1]);
  for (const [name, held] of Object.entries(into.extra)) {
    const value = more[name] ?? 0;
    if (held.size === 1) held.data.push(value as number);
    else held.data.push(...(value as number[]));
  }
  into.count += 1;
  return into.count - 1;
}

// A limb: a tube along a line of points, each with its own thickness and its own give in the wind.
function tube(into: Shape, path: Triple[], radii: number[], flexes: number[], sides: number, around: number) {
  let side = across(unit(sub(path[1], path[0])));
  const first = into.count;
  let run = 0;
  for (let k = 0; k < path.length; k += 1) {
    const way = unit(k === 0 ? sub(path[1], path[0]) : k === path.length - 1 ? sub(path[k], path[k - 1]) : sub(path[k + 1], path[k - 1]));
    side = unit(sub(side, scale(way, dot(side, way))));
    const other = cross(way, side);
    if (k > 0) run += long(sub(path[k], path[k - 1]));
    for (let s = 0; s <= sides; s += 1) {
      const a = (s / sides) * Math.PI * 2;
      const out = add(scale(side, Math.cos(a)), scale(other, Math.sin(a)));
      corner(into, add(path[k], scale(out, radii[k])), out, [(s / sides) * around, run / ((2 * Math.PI * radii[0]) / around + 0.0001)], { flex: flexes[k] });
    }
  }
  const ring = sides + 1;
  for (let k = 0; k < path.length - 1; k += 1) {
    for (let s = 0; s < sides; s += 1) {
      const a = first + k * ring + s;
      into.index.push(a, a + 1, a + ring, a + 1, a + ring + 1, a + ring);
    }
  }
}

function along(path: Triple[], radii: number[], flexes: number[], t: number) {
  const f = t * (path.length - 1);
  const k = Math.min(path.length - 2, Math.floor(f));
  const u = f - k;
  return {
    at: add(path[k], scale(sub(path[k + 1], path[k]), u)),
    way: unit(sub(path[k + 1], path[k])),
    radius: lerp(radii[k], radii[k + 1], u),
    flex: lerp(flexes[k], flexes[k + 1], u),
  };
}

/**
 * Grows a tree.
 * @returns `wood` is the trunk and limbs
 *   as one shape; each of `tips` is where a spray of leaves sits (`p`), which way it points (`d`), how big it
 *   is (`s`), how much it gives in the wind (`flex`), how far out in the crown it lies (`out`, 0 to 1), and
 *   the clump of leaf it belongs to (`clump`: its middle and how far it reaches).
 */
export function growTree(spec: TreeSpec, seed: number): Tree {
  const rand = chance(seed);
  const wood = shape({ flex: 1 });
  const tips: TreeTip[] = [];
  const high = spec.height;
  const crown: TreeCrown = { c: [0, high * spec.crownAt, 0], r: [spec.spread, high * spec.crownTall, spec.spread] };
  const outside = (p: Triple) => ((p[0] - crown.c[0]) / crown.r[0]) ** 2 + ((p[1] - crown.c[1]) / crown.r[1]) ** 2 + ((p[2] - crown.c[2]) / crown.r[2]) ** 2;
  const flexEnd = spec.flex ?? [0.1, 0.42, 0.78, 1];
  const last = spec.children.length;

  // The sprays of one small limb as they are gathered: their places added up, how many there are, and the sprays.
  interface Clump { sum: Triple; n: number; tips: TreeTip[] }
  const clumps: Clump[] = [];
  function limb(start: Triple, way: Triple, length: number, radius: number, level: number, flex0: number, clump: Clump | null) {
    // The twigs of one small limb carry their leaves as one clump: lit above, dark beneath.
    if (!clump && level >= Math.max(1, last - 1)) {
      clump = { sum: [0, 0, 0], n: 0, tips: [] };
      clumps.push(clump);
    }
    const steps = level === 0 ? 7 : level === 1 ? 6 : 4;
    const path = [start];
    const radii = [radius];
    const flexes = [flex0];
    let d = way.slice() as Triple;
    let p = start.slice() as Triple;
    const thin = level === 0 ? spec.taper ?? 0.5 : 0.78;
    for (let k = 1; k <= steps; k += 1) {
      const t = k / steps;
      const w = spec.wander * (level === 0 ? 0.35 : 1);
      d = unit([d[0] + (rand() - 0.5) * w, d[1] + (rand() - 0.5) * w * 0.6 + (level > 0 ? spec.lift - spec.droop * level * t : 0), d[2] + (rand() - 0.5) * w]);
      p = add(p, scale(d, length / steps));
      path.push(p);
      radii.push(radius * (1 - thin * t));
      flexes.push(lerp(flex0, Math.max(flex0, flexEnd[level]), t));
    }
    const sides = level === 0 ? 9 : level === 1 ? 6 : level === 2 ? 4 : 3;
    // A tree seen from far off is given no wood for its thinnest twigs: its leaves, or its twigs' picture, hide them.
    if (!(spec.coarse && level === last)) tube(wood, path, radii, flexes, sides, Math.max(1, Math.round((2 * Math.PI * radius) / 0.42)));

    if (level < last) {
      const n = spec.children[level];
      for (let i = 0; i < n; i += 1) {
        const share = (i + rand() * 0.7) / n;
        const t = level === 0 ? lerp(spec.fork, 0.98, share) : lerp(0.22, 0.96, share);
        const from = along(path, radii, flexes, t);
        const turn = i * 2.39996 + rand() * 0.9 + level * 1.7;
        const tilt = lerp(spec.angle[0], spec.angle[1], rand()) * (level === 0 ? 1 - 0.35 * share : 1);
        const side = across(from.way);
        const other = cross(from.way, side);
        const out = add(scale(side, Math.cos(turn)), scale(other, Math.sin(turn)));
        const child = unit(add(scale(from.way, Math.cos(tilt)), scale(out, Math.sin(tilt))));
        let reach = length * lerp(spec.shrink[0], spec.shrink[1], rand()) * (level === 0 ? 1.15 - 0.45 * share : 1);
        for (let tries = 0; tries < 7 && outside(add(from.at, scale(child, reach))) > 1; tries += 1) reach *= 0.82;
        limb(from.at, child, reach, Math.max(0.006, from.radius * (level === 0 ? 0.5 : 0.6)), level + 1, from.flex, clump);
      }
    }
    // Sprays of leaves: all along a twig, and a few on the limb that carries the twigs.
    const sprays = level === last ? spec.sprays : level === last - 1 ? Math.ceil(spec.sprays / 3) : 0;
    for (let j = 0; j < sprays; j += 1) {
      const from = along(path, radii, flexes, level === last ? lerp(0.25, 1, (j + rand()) / sprays) : lerp(0.3, 0.9, rand()));
      const outward = unit(sub(from.at, crown.c));
      const d2 = unit([from.way[0] * 0.7 + outward[0] * 0.8 + (rand() - 0.5) * 1.3, from.way[1] * 0.7 + outward[1] * 0.8 + (rand() - 0.5) * 1.1 + (spec.hang ?? 0), from.way[2] * 0.7 + outward[2] * 0.8 + (rand() - 0.5) * 1.3]);
      const tip: TreeTip = { p: from.at, d: d2, s: spec.spray * lerp(0.78, 1.25, rand()), flex: from.flex, out: Math.min(1, Math.sqrt(outside(from.at))), r: rand(), clump: null };
      tips.push(tip);
      if (clump) {
        clump.sum = add(clump.sum, from.at);
        clump.n += 1;
        clump.tips.push(tip);
      }
    }
  }

  const lean = spec.lean ?? 0.05;
  limb([0, -0.05, 0], unit([(rand() - 0.5) * lean, 1, (rand() - 0.5) * lean]), high * spec.trunk, spec.girth, 0, 0, null);
  for (const clump of clumps) {
    if (clump.n === 0) continue;
    const middle = scale(clump.sum, 1 / clump.n);
    let reach = 0.3;
    for (const tip of clump.tips) reach = Math.max(reach, Math.hypot(...sub(tip.p, middle)));
    for (const tip of clump.tips) tip.clump = [middle[0], middle[1], middle[2], reach];
  }
  return { wood, tips, crown };
}

// How a box is bent round: where a place on the straight box goes, and (`turn`) which way something there faces
// once it is bent, having faced `n` on the straight box.
interface Bend {
  (p: Triple): Triple;
  turn(p: Triple, n: Triple): Triple;
}

// A box with its edges rounded, cut into small faces so that it can be made uneven.
function roundedBox(into: Shape, low: Triple, highAt: Triple, round: number, cell: number, bend: Bend | null) {
  const size = sub(highAt, low);
  const faces = [
    [0, 1, 2, 1], [0, 1, 2, -1], // z faces
    [2, 1, 0, 1], [2, 1, 0, -1], // x faces
    [0, 2, 1, 1], [0, 2, 1, -1], // y faces
  ];
  for (const [u, v, w, sign] of faces) {
    if (w === 1 && sign < 0) continue; // nothing is seen of a hedge from below
    const nu = Math.max(1, Math.round(size[u] / cell));
    const nv = Math.max(1, Math.round(size[v] / cell));
    const first = into.count;
    for (let j = 0; j <= nv; j += 1) {
      for (let i = 0; i <= nu; i += 1) {
        const p: Triple = [0, 0, 0];
        p[u] = low[u] + (size[u] * i) / nu;
        p[v] = low[v] + (size[v] * j) / nv;
        p[w] = sign > 0 ? highAt[w] : low[w];
        // Rounded: the nearest point of the box drawn in by the rounding, and out again by as much.
        const core = [0, 1, 2].map((k) => Math.min(Math.max(p[k], low[k] + (k === 1 ? 0 : round)), highAt[k] - round)) as Triple;
        if (p[1] < low[1] + round) core[1] = p[1];
        const off = sub(p, core);
        const n = long(off) > 1e-6 ? unit(off) : ([0, 0, 0].map((_, k) => (k === w ? sign : 0)) as Triple);
        const at = add(core, scale(n, round));
        corner(into, bend ? bend(at) : at, bend ? bend.turn(at, n) : n, [0, 0]);
      }
    }
    // The winding that faces outwards depends on which way the face looks.
    const plain = (u === 0 && v === 1 && sign > 0) || (u === 2 && v === 1 && sign < 0) || (u === 0 && v === 2 && sign < 0);
    const flip = bend ? plain : !plain; // a hedge bent round a circle is the box seen in a mirror
    for (let j = 0; j < nv; j += 1) {
      for (let i = 0; i < nu; i += 1) {
        const a = first + j * (nu + 1) + i;
        const b = a + 1;
        const c = a + nu + 1;
        const d = c + 1;
        if (flip) into.index.push(a, c, b, b, c, d);
        else into.index.push(a, b, c, b, d, c);
      }
    }
  }
}

/** A clipped hedge: a long box, its edges rounded, standing on the ground from `low` to `high`. */
export function hedgeBox(into: Shape, low: Triple, high: Triple, { round = 0.09, cell = 0.3 }: HedgeCut = {}) {
  roundedBox(into, low, high, round, cell, null);
}

/** The same hedge bent round part of a circle: `inner` to `outer` from the middle, from one angle to another. */
export function hedgeArc(into: Shape, centre: Pair, inner: number, outer: number, from: number, to: number, height: number, { round = 0.09, cell = 0.3 }: HedgeCut = {}) {
  const mid = (inner + outer) / 2;
  const bend = (p: Triple): Triple => {
    const a = from + p[0] / mid;
    return [centre[0] + Math.cos(a) * p[2], p[1], centre[1] + Math.sin(a) * p[2]];
  };
  bend.turn = (p: Triple, n: Triple) => {
    const a = from + p[0] / mid;
    // Along the hedge is the way the angle grows; across it is out from the middle.
    return unit([-Math.sin(a) * n[0] + Math.cos(a) * n[2], n[1], Math.cos(a) * n[0] + Math.sin(a) * n[2]]);
  };
  roundedBox(into, [0, 0, inner], [(to - from) * mid, height, outer], round, cell, bend);
}

/** A shape turned on a lathe: `profile(t)` gives [radius, height] from foot (t = 0) to top (t = 1). */
export function turned(into: Shape, centre: Triple, profile: Profile, { rings = 14, sides = 20 }: TurnedCut = {}) {
  const first = into.count;
  for (let k = 0; k <= rings; k += 1) {
    const t = k / rings;
    const [r, y] = profile(t);
    const [r2, y2] = profile(Math.min(1, t + 0.01));
    const [r1, y1] = profile(Math.max(0, t - 0.01));
    const slope = unit([y2 - y1, -(r2 - r1), 0]); // out and up, across the profile
    for (let s = 0; s <= sides; s += 1) {
      const a = (s / sides) * Math.PI * 2;
      corner(into, [centre[0] + Math.cos(a) * r, centre[1] + y, centre[2] + Math.sin(a) * r], unit([Math.cos(a) * slope[0], slope[1], Math.sin(a) * slope[0]]), [s / sides, t]);
    }
  }
  const ring = sides + 1;
  for (let k = 0; k < rings; k += 1) {
    for (let s = 0; s < sides; s += 1) {
      const a = first + k * ring + s;
      into.index.push(a, a + ring, a + 1, a + 1, a + ring, a + ring + 1);
    }
  }
}

/** Makes a clipped shape a little uneven, as shears leave it, and works out again which way each part faces. */
export function roughen(mesh: Shape, amount = 0.035, size = 1.6, from = 0) {
  const p = mesh.position;
  for (let i = from * 3; i < p.length; i += 3) {
    const n = [mesh.normal[i], mesh.normal[i + 1], mesh.normal[i + 2]];
    const give = (noise(p[i] * size + 31.7, p[i + 1] * size + 11.3, p[i + 2] * size + 5.1) - 0.5) * 2 * amount + (noise(p[i] * size * 0.28, p[i + 1] * size * 0.28, p[i + 2] * size * 0.28 + 77) - 0.5) * 2.4 * amount;
    p[i] += n[0] * give;
    p[i + 1] += n[1] * give * (p[i + 1] < 0.05 ? 0 : 1);
    p[i + 2] += n[2] * give;
  }
}

/** Places spread evenly by area over a shape: each with the way the shape faces there. */
export function scatter(mesh: Shape, perSquareMetre: number, rand: Chance, least = 0): Spot[] {
  const p = mesh.position;
  const n = mesh.normal;
  const made: Spot[] = [];
  let owed = 0;
  for (let i = 0; i < mesh.index.length; i += 3) {
    const [a, b, c] = [mesh.index[i] * 3, mesh.index[i + 1] * 3, mesh.index[i + 2] * 3];
    const pa: Triple = [p[a], p[a + 1], p[a + 2]];
    const ab = sub([p[b], p[b + 1], p[b + 2]], pa);
    const ac = sub([p[c], p[c + 1], p[c + 2]], pa);
    owed += (long(cross(ab, ac)) / 2) * perSquareMetre;
    while (owed >= 1) {
      owed -= 1;
      let u = rand();
      let v = rand();
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      const at = add(pa, add(scale(ab, u), scale(ac, v)));
      if (at[1] < least) continue;
      const w = 1 - u - v;
      made.push({ p: at, n: unit([n[a] * w + n[b] * u + n[c] * v, n[a + 1] * w + n[b + 1] * u + n[c + 1] * v, n[a + 2] * w + n[b + 2] * u + n[c + 2] * v]) });
    }
  }
  return made;
}

/** A flat box with square edges, for stone: coping, plinths, steps. `uv` lays its picture out in metres. */
export function block(into: Shape, low: Triple, high: Triple, tile = 1) {
  const faces: [Triple, Triple, Triple, Triple][] = [
    [[0, 0, 1], [low[0], low[1], high[2]], [high[0] - low[0], 0, 0], [0, high[1] - low[1], 0]],
    [[0, 0, -1], [high[0], low[1], low[2]], [low[0] - high[0], 0, 0], [0, high[1] - low[1], 0]],
    [[1, 0, 0], [high[0], low[1], high[2]], [0, 0, low[2] - high[2]], [0, high[1] - low[1], 0]],
    [[-1, 0, 0], [low[0], low[1], low[2]], [0, 0, high[2] - low[2]], [0, high[1] - low[1], 0]],
    [[0, 1, 0], [low[0], high[1], high[2]], [high[0] - low[0], 0, 0], [0, 0, low[2] - high[2]]],
  ];
  for (const [n, o, du, dv] of faces) {
    const first = into.count;
    const lu = long(du);
    const lv = long(dv);
    const base = n[1] > 0.5 ? [o[0], -o[2]] : n[0] !== 0 ? [o[2], o[1]] : [o[0], o[1]];
    [[0, 0], [1, 0], [1, 1], [0, 1]].forEach(([i, j]) => {
      corner(into, add(o, add(scale(du, i), scale(dv, j))), n, [(base[0] + i * lu) / tile, (base[1] + j * lv) / tile]);
    });
    into.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
}

/** A band twisted once as it goes round: a loop of polished metal, for the sculpture. */
export function ribbon(into: Shape, radius: number, wide: number, thick: number, { steps = 180, sides = 28, twist = 1.5 }: RibbonCut = {}) {
  const first = into.count;
  const ringAt = (k: number) => {
    const t = (k / steps) * Math.PI * 2;
    // A figure that rises and dips as it goes round, so that it is not a flat ring from any side.
    const c: Triple = [Math.cos(t) * radius * (1 + 0.18 * Math.cos(2 * t)), Math.sin(2 * t) * radius * 0.34 + Math.sin(t) * radius * 0.2, Math.sin(t) * radius * (1 - 0.1 * Math.cos(2 * t))];
    return c;
  };
  for (let k = 0; k <= steps; k += 1) {
    const c = ringAt(k % steps);
    const way = unit(sub(ringAt((k + 1) % steps), ringAt((k - 1 + steps) % steps)));
    const outward = unit(sub([c[0], 0, c[2]], [0, 0, 0]));
    const side = unit(sub(outward, scale(way, dot(outward, way))));
    const other = cross(way, side);
    const turn = (k / steps) * Math.PI * twist;
    const s2 = add(scale(side, Math.cos(turn)), scale(other, Math.sin(turn)));
    const o2 = cross(way, s2);
    for (let s = 0; s <= sides; s += 1) {
      const a = (s / sides) * Math.PI * 2;
      // A rounded bar: a squashed circle with its corners pushed out.
      const cx = Math.cos(a);
      const cy = Math.sin(a);
      const px = Math.sign(cx) * Math.abs(cx) ** 0.45 * (wide / 2);
      const py = Math.sign(cy) * Math.abs(cy) ** 0.45 * (thick / 2);
      const nx = Math.sign(cx) * Math.abs(cx) ** 1.55 / (wide / 2);
      const ny = Math.sign(cy) * Math.abs(cy) ** 1.55 / (thick / 2);
      const n = unit(add(scale(s2, nx), scale(o2, ny)));
      corner(into, add(c, add(scale(s2, px), scale(o2, py))), n, [s / sides, k / steps]);
    }
  }
  const ring = sides + 1;
  for (let k = 0; k < steps; k += 1) {
    for (let s = 0; s < sides; s += 1) {
      const a = first + k * ring + s;
      into.index.push(a, a + 1, a + ring, a + 1, a + ring + 1, a + ring);
    }
  }
}

/** Works out which way every part of a shape faces from its triangles: after it has been made uneven. */
export function faceAgain(mesh: Shape) {
  const p = mesh.position;
  const n = new Array<number>(p.length).fill(0);
  for (let i = 0; i < mesh.index.length; i += 3) {
    const [a, b, c] = [mesh.index[i] * 3, mesh.index[i + 1] * 3, mesh.index[i + 2] * 3];
    const f = cross(sub([p[b], p[b + 1], p[b + 2]], [p[a], p[a + 1], p[a + 2]]), sub([p[c], p[c + 1], p[c + 2]], [p[a], p[a + 1], p[a + 2]]));
    for (const k of [a, b, c]) {
      n[k] += f[0];
      n[k + 1] += f[1];
      n[k + 2] += f[2];
    }
  }
  // Corners that lie in the same place (the seam of a turned shape, the edges of a box's faces) face one way.
  const shared = new Map<string, { n: Triple; at: number[] }>();
  for (let i = 0; i < p.length; i += 3) {
    const key = `${Math.round(p[i] * 500)},${Math.round(p[i + 1] * 500)},${Math.round(p[i + 2] * 500)}`;
    const held = shared.get(key);
    if (held) {
      held.n[0] += n[i];
      held.n[1] += n[i + 1];
      held.n[2] += n[i + 2];
      held.at.push(i);
    } else {
      shared.set(key, { n: [n[i], n[i + 1], n[i + 2]], at: [i] });
    }
  }
  for (const held of shared.values()) {
    const u = unit(held.n);
    for (const i of held.at) {
      mesh.normal[i] = u[0];
      mesh.normal[i + 1] = u[1];
      mesh.normal[i + 2] = u[2];
    }
  }
}
