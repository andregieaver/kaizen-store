// The garden's birds: how one is shaped, and how each of them lives.
//
// The small birds of the garden (a robin, a blackbird, blue tits, sparrows) stand about on the terrace, the
// lawns and the pool's rim, perch on the hedges and in the trees, and fly from one place to the next. On the
// ground one hops a few times, stops, looks about with quick turns of its head, pecks, flicks its tail. To
// leave it crouches and leaps; it flies a curved line, in bursts of wing beats with its wings shut between
// them where the way is long, banks as it turns, and lands with its tail fanned and its legs out. Over the
// garden swallows hunt: long glides and quick bursts, steep banks, low passes over the water.
//
// Everything here is worked out once a frame for a dozen birds; their shape is drawn by the bird's own
// material (`garden-shaders.ts`), which is given how each one holds itself.
import * as THREE from "three";

import { clamp, ease, lerp } from "./garden-plants";
import type { Chance } from "./garden-plants";
import type { Pair, Triple } from "./options";

/** One ring of a bird's body: how far along, how high its middle, half its width, and how far it reaches above and below that middle. */
export type BodyRing = [z: number, y: number, wide: number, above: number, below: number];

/** What the bird's material has to know of a shape: each a number or a vector, written as the material's own code writes one. */
export type BirdDefines = Record<"SHOULDER" | "WRIST" | "NECK" | "HIP" | "TAIL" | "TAIL_FAN" | "EYE", string>;

/** The shape of one kind of bird, its wings spread, measured in the bird's own length. */
export interface BirdKind {
  /** The body as rings from the rump to the face. */
  rings: BodyRing[];
  /** How long a wing is, where it leaves the body (how far out, how high), and how far along it the wrist is (0 to 1). */
  span: number;
  shoulder: Pair;
  wrist: number;
  /** Along the wing: how far out (0 to 1), where its leading edge lies and where its trailing edge. */
  wing: Triple[];
  /** Where the tail starts, how long a feather is by how far from the tail's middle it lies (0 to 1), and half the tail's width at its root and at its end. */
  tailFrom: number;
  tailLong: (across: number) => number;
  tailWide: Pair;
  /** Folded, where a wing starts along the flank and how far back from there its tip lies. */
  foldFrom: number;
  foldLong: number;
  /** Whether it has legs to stand on. */
  legs: boolean;
  /** What the bird's material has to know of this shape. */
  defines: BirdDefines;
}

/** What a place to land is: the pool's rim, a lawn, the terrace, the top of something, a hedge, a branch, or (`away`) out of sight beyond the hedges. */
export type PerchKind = "rim" | "lawn" | "terrace" | "top" | "hedge" | "branch" | "away";

/** Where a bird may land, in the garden's own metres: on the ground or not, how far it may wander there, and what the place is. */
export interface Perch { x: number; y: number; z: number; ground: boolean; roam: number; kind: PerchKind }

/** The bird's material for each shape, and the one for its shadow. */
export interface BirdMaterials { song: THREE.Material; swallow: THREE.Material; shade: THREE.Material }

/** The water, which a swallow skims and no shadow falls on: from `x0` to `x1`, and as far as `z` to either side. */
export interface Pool { x0: number; x1: number; z: number }

/** A tree's crown, which a swallow flies round: its middle and how far it reaches. */
export interface Crown { x: number; y: number; z: number; r: number }

/** What the birds of one garden are made from: see `createBirds`. */
export interface BirdsSetup { materials: BirdMaterials; perches: Perch[]; pool: Pool; crowns: Crown[]; rand: Chance }

/** The small birds of the garden, by name. */
export type GardenBirdName = "robin" | "blackbird" | "blueTit" | "sparrow";

/** What a bird on a perch may be doing. */
export type BirdActName = "hop" | "peck" | "flick" | "drink" | "turn" | "preen" | "leap";

/** Where each bird is and what it is doing: the garden's small birds, then the swallows. */
export interface BirdsDescribed {
  garden: { kind: GardenBirdName | undefined; at: number[]; mode: "away" | "perch" | "fly"; act: BirdActName | null; heading: number }[];
  swallows: { at: number[]; away: boolean }[];
}

/** The birds of one garden: what draws them and their shadows, and how they are moved on. */
export interface Birds {
  meshes: THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>[];
  /** Moves every bird on by `dt` seconds. `share` is how many of them the season and the hour leave in the garden. */
  move(dt: number, share: number, sunWay: THREE.Vector3): void;
  /** Puts those the season does not keep out of sight at once, with no flying off. */
  settle(share: number): void;
  /** Where each bird is and what it is doing: for a test, or a picture taken of one. */
  describe(): BirdsDescribed;
}

const near = (now: number, to: number, dt: number, rate: number) => now + (to - now) * (1 - Math.exp(-dt * rate));
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

// ---------------------------------------------------------------- the shape of a bird

// A bird is a length long from the tip of its beak (ahead, +z) to the tip of its tail, and stands with its
// feet at the origin: its middle is this far above them.
const FEET = 0.275;

// The body as rings from the rump to the face: how far along, how high its middle, half its width, and how
// far it reaches above and below that middle.
const SONG_RINGS: BodyRing[] = [
  [-0.17, 0.005, 0.035, 0.03, 0.03],
  [-0.12, 0.0, 0.075, 0.06, 0.07],
  [-0.05, -0.005, 0.115, 0.095, 0.115],
  [0.03, -0.01, 0.14, 0.12, 0.145],
  [0.11, -0.005, 0.145, 0.13, 0.15],
  [0.18, 0.015, 0.13, 0.125, 0.135],
  [0.235, 0.045, 0.108, 0.105, 0.1],
  [0.29, 0.065, 0.1, 0.1, 0.09],
  [0.34, 0.07, 0.09, 0.09, 0.085],
  [0.385, 0.065, 0.065, 0.065, 0.065],
  [0.415, 0.058, 0.03, 0.03, 0.032],
];

const glsl = (v: number) => (Number.isInteger(v) ? `${v}.0` : String(Number(v.toFixed(5))));
const vec = (...v: number[]) => `vec${v.length}( ${v.map(glsl).join(", ")} )`;

function kindOfBird({ rings, span, shoulder, wrist, wing, tailFrom, tailLong, tailWide, tailFan, foldFrom, foldLong, legs }: Omit<BirdKind, "defines"> & { tailFan: number }): BirdKind {
  return {
    rings,
    span,
    shoulder,
    wrist,
    wing,
    tailFrom,
    tailLong,
    tailWide,
    foldFrom,
    foldLong,
    legs,
    // What the bird's material has to know of this shape.
    defines: {
      SHOULDER: vec(shoulder[0], shoulder[1] + FEET),
      WRIST: glsl(span * wrist),
      NECK: vec(0, 0.03 + FEET, 0.22),
      HIP: vec(0, FEET - 0.07, 0),
      TAIL: vec(0.012 + FEET, tailFrom),
      TAIL_FAN: glsl(tailFan),
      EYE: vec(0.087, 0.093 + FEET, 0.345),
    },
  };
}

/** A small garden bird: plump, short rounded wings, a square tail. */
export const SONGBIRD = kindOfBird({
  rings: SONG_RINGS,
  span: 0.62,
  shoulder: [0.1, 0.065],
  wrist: 0.45,
  // Along the wing: how far out (0 to 1), where its leading edge lies and where its trailing edge.
  wing: [
    [0, 0.2, -0.12],
    [0.2, 0.235, -0.14],
    [0.45, 0.25, -0.13],
    [0.7, 0.2, -0.12],
    [0.9, 0.1, -0.1],
    [1, 0.0, -0.06],
  ],
  tailFrom: -0.13,
  tailLong: (across) => 0.38 - 0.03 * across * across,
  tailWide: [0.028, 0.058],
  tailFan: 1.7,
  foldFrom: 0.17,
  foldLong: 0.5,
  legs: true,
});

/** A swallow: slim, long pointed wings swept back at the hand, a forked tail with long outer feathers. */
export const SWALLOW = kindOfBird({
  rings: SONG_RINGS.map(([z, y, wide, above, below]) => [z, y * 0.8, wide * 0.76, above * 0.74, below * 0.74]),
  span: 0.84,
  shoulder: [0.075, 0.05],
  wrist: 0.35,
  wing: [
    [0, 0.19, -0.03],
    [0.2, 0.22, -0.02],
    [0.35, 0.235, 0.0],
    [0.6, 0.15, -0.05],
    [0.82, 0.0, -0.14],
    [1, -0.19, -0.23],
  ],
  tailFrom: -0.13,
  tailLong: (across) => 0.22 + 0.36 * across ** 3,
  tailWide: [0.022, 0.05],
  tailFan: 2.4,
  foldFrom: 0.17,
  foldLong: 0.66,
  legs: false,
});

const ringAt = (rings: BodyRing[], z: number) => {
  if (z <= rings[0][0]) return { y: rings[0][1], wide: 0.03, above: 0.028, below: 0.028 };
  for (let k = 1; k < rings.length; k += 1) {
    if (z <= rings[k][0]) {
      const t = (z - rings[k - 1][0]) / (rings[k][0] - rings[k - 1][0]);
      return { y: lerp(rings[k - 1][1], rings[k][1], t), wide: lerp(rings[k - 1][2], rings[k][2], t), above: lerp(rings[k - 1][3], rings[k][3], t), below: lerp(rings[k - 1][4], rings[k][4], t) };
    }
  }
  const last = rings[rings.length - 1];
  return { y: last[1], wide: last[2], above: last[3], below: last[4] };
};

/** The shape of one bird, its wings spread, with where each place on a wing lies when the wing is folded. */
export function birdShape(spec: BirdKind): THREE.BufferGeometry {
  const position: number[] = [];
  const part: number[] = [];
  const fold: number[] = [];
  const index: number[] = [];
  const put = (p: Triple, kind: number, a = 0, b = 0, c = 0, folded = p) => {
    position.push(p[0], p[1] + FEET, p[2]);
    part.push(kind, a, b, c);
    fold.push(folded[0], folded[1] + FEET, folded[2]);
    return position.length / 3 - 1;
  };
  const at = (n: number) => [position[n * 3], position[n * 3 + 1], position[n * 3 + 2]];
  // A triangle, turned so that it faces the way `out` says is outward from its middle.
  const tri = (a: number, b: number, c: number, out: (mid: Triple) => Triple) => {
    const A = at(a);
    const B = at(b);
    const C = at(c);
    const u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
    const v = [C[0] - A[0], C[1] - A[1], C[2] - A[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const o = out([(A[0] + B[0] + C[0]) / 3, (A[1] + B[1] + C[1]) / 3, (A[2] + B[2] + C[2]) / 3]);
    if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] < 0) index.push(a, c, b);
    else index.push(a, b, c);
  };
  const up = (): Triple => [0, 1, 0];
  const { rings } = spec;

  // --- the body and the head: one skin, the head's share of it turning with the neck
  const fromSpine = (mid: Triple): Triple => [mid[0], mid[1] - FEET - ringAt(rings, mid[2]).y, 0];
  const headShare = (z: number) => ease(clamp((z - 0.18) / 0.09, 0, 1));
  const round = 12;
  const starts = rings.map(([z, y, wide, above, below]) => {
    const start = position.length / 3;
    for (let k = 0; k < round; k += 1) {
      const turn = (k / round) * Math.PI * 2;
      const cos = Math.cos(turn);
      put([Math.sin(turn) * wide, y + cos * (cos >= 0 ? above : below), z], 0, headShare(z));
    }
    return start;
  });
  for (let r = 0; r + 1 < rings.length; r += 1) {
    for (let k = 0; k < round; k += 1) {
      const a = starts[r] + k;
      const b = starts[r] + ((k + 1) % round);
      const c = starts[r + 1] + k;
      const d = starts[r + 1] + ((k + 1) % round);
      tri(a, b, c, fromSpine);
      tri(b, d, c, fromSpine);
    }
  }
  const rump = put([0, rings[0][1], rings[0][0] - 0.025], 0, 0);
  for (let k = 0; k < round; k += 1) tri(rump, starts[0] + k, starts[0] + ((k + 1) % round), () => [0, 0, -1]);

  // --- the beak: a cone from the face to its tip
  const face = rings[rings.length - 1];
  const beakFrom = position.length / 3;
  const beakRound = 6;
  for (let k = 0; k < beakRound; k += 1) {
    const turn = (k / beakRound) * Math.PI * 2;
    const cos = Math.cos(turn);
    put([Math.sin(turn) * face[2], face[1] + cos * (cos >= 0 ? face[3] : face[4]), face[0] - 0.004], 4, 1, 0);
  }
  const beakTip = put([0, face[1] - 0.012, 0.5], 4, 1, 1);
  for (let k = 0; k < beakRound; k += 1) tri(beakFrom + k, beakFrom + ((k + 1) % beakRound), beakTip, (mid) => [mid[0], mid[1] - FEET - face[1], 0.01]);

  // --- the wings
  const chords = [0, 0.35, 1];
  const folded = (side: number, s: number, c: number): Triple => {
    // Folded, a wing lies along the flank: its leading edge low, its trailing edge up by the back, its tip
    // over the root of the tail.
    const z = spec.foldFrom - spec.foldLong * s - 0.02 * (1 - c) * (1 - s);
    const body = ringAt(rings, z);
    const top = body.y + 0.8 * body.above;
    const y = top - (1 - c) * 0.17 * (1 - 0.8 * s);
    const off = clamp((y - body.y) / (y >= body.y ? body.above : body.below), -0.98, 0.98);
    const x = Math.max(body.wide * Math.sqrt(1 - off * off), 0.024) + 0.012;
    return [side * x, y, z];
  };
  for (const side of [-1, 1]) {
    const start = position.length / 3;
    for (const [s, lead, trail] of spec.wing) {
      for (const c of chords) {
        const arch = (c === 0.35 ? 0.014 : c === 1 ? -0.004 : 0) * (1 - 0.7 * s);
        put([side * (spec.shoulder[0] + spec.span * s), spec.shoulder[1] + arch, lerp(lead, trail, c)], 1, side, s, c, folded(side, s, c));
      }
    }
    for (let i = 0; i + 1 < spec.wing.length; i += 1) {
      for (let j = 0; j + 1 < chords.length; j += 1) {
        const a = start + i * chords.length + j;
        const b = a + 1;
        const c = a + chords.length;
        const d = c + 1;
        tri(a, b, c, up);
        tri(b, d, c, up);
      }
    }
  }

  // --- the tail: a fan of feathers, shut
  {
    const start = position.length / 3;
    const across = [-1, -0.5, 0, 0.5, 1];
    const along = [0, 0.5, 1];
    for (const a of across) {
      for (const t of along) {
        const long = spec.tailLong(Math.abs(a));
        put([a * lerp(spec.tailWide[0], spec.tailWide[1], t), 0.012 - 0.012 * Math.abs(a) * t - 0.01 * t, spec.tailFrom - long * t], 2, t, a, 0);
      }
    }
    for (let i = 0; i + 1 < across.length; i += 1) {
      for (let j = 0; j + 1 < along.length; j += 1) {
        const a = start + i * along.length + j;
        const b = a + 1;
        const c = a + along.length;
        const d = c + 1;
        tri(a, b, c, up);
        tri(b, d, c, up);
      }
    }
  }

  // --- the legs: a thin shank each, three toes ahead and one behind
  if (spec.legs) {
    for (const side of [-1, 1]) {
      const hip = [side * 0.045, -0.07, 0];
      const foot = [side * 0.05, -FEET + 0.012, 0.03];
      const start = position.length / 3;
      for (const [end, share] of [[hip, 0], [foot, 1]] satisfies [number[], number][]) {
        for (let k = 0; k < 3; k += 1) {
          const turn = (k / 3) * Math.PI * 2;
          put([end[0] + Math.sin(turn) * 0.009, end[1], end[2] + Math.cos(turn) * 0.009], 3, side, share, 0);
        }
      }
      const fromShank = (mid: Triple): Triple => [mid[0] - side * 0.0475, 0, mid[2] - 0.015];
      for (let k = 0; k < 3; k += 1) {
        const a = start + k;
        const b = start + ((k + 1) % 3);
        tri(a, b, a + 3, fromShank);
        tri(b, start + 3 + ((k + 1) % 3), a + 3, fromShank);
      }
      for (const [turn, long] of [[-0.5, 0.085], [0, 0.09], [0.5, 0.085], [Math.PI, 0.055]]) {
        const ahead = [Math.sin(turn), Math.cos(turn)];
        const a = put([foot[0] - ahead[1] * 0.008, -FEET + 0.006, foot[2] + ahead[0] * 0.008], 3, side, 1, 0);
        const b = put([foot[0] + ahead[1] * 0.008, -FEET + 0.006, foot[2] - ahead[0] * 0.008], 3, side, 1, 0);
        const c = put([foot[0] + ahead[0] * long, -FEET + 0.004, foot[2] + ahead[1] * long], 3, side, 1, 0);
        tri(a, b, c, up);
      }
    }
  }

  const made = new THREE.BufferGeometry();
  made.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  made.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 4));
  made.setAttribute("aFold", new THREE.Float32BufferAttribute(fold, 3));
  made.setIndex(index);
  made.computeVertexNormals();
  return made;
}

// ---------------------------------------------------------------- how they live

// A small bird beats its wings some fifteen times a second, which a screen that shows thirty pictures a second
// cannot follow: here they beat a little slower than life, so that each beat is seen.
// Each kind: its coat (the material paints it), its length in metres (a fifth over life size: a screen shows
// the garden smaller than a window would), how fast it flies and beats its wings, how readily it shuts its
// wings between bursts, how upright it stands, and where it likes to be.
const KINDS: Record<GardenBirdName, Species> = {
  robin: { coat: 0, size: 0.18, speed: 7.2, beat: 8.7, bounds: 1, stands: 0.5, cock: 0.3, likes: { ground: 1, top: 1.1, branch: 0.6 } },
  blackbird: { coat: 1, size: 0.3, speed: 8.4, beat: 6.6, bounds: 0.3, stands: 0.32, cock: 0.2, runs: true, likes: { ground: 1.7, top: 0.5, branch: 0.25 } },
  blueTit: { coat: 2, size: 0.145, speed: 6.6, beat: 9.4, bounds: 1, stands: 0.5, cock: 0.15, likes: { ground: 0.3, top: 1, branch: 2.2 } },
  sparrow: { coat: 3, size: 0.18, speed: 7.8, beat: 9.1, bounds: 0.9, stands: 0.44, cock: 0.2, likes: { ground: 1, top: 1.3, branch: 0.5 } },
};
// Who is in the garden; those who stay the winter come first.
const CAST: GardenBirdName[] = ["robin", "blackbird", "blueTit", "sparrow", "sparrow", "blueTit", "robin"];
const SWALLOWS = 5;

// How fast a bird goes along its way, from leaving to landing: off with a leap, and slowing in to land.
const PACE = (() => {
  const steps = 64;
  const gone = [0];
  for (let k = 0; k < steps; k += 1) {
    const t = (k + 0.5) / steps;
    gone.push(gone[k] + Math.min(1, 0.4 + (t / 0.1) * 0.6, 0.28 + ((1 - t) / 0.22) * 0.72));
  }
  return (t: number) => {
    const at = clamp(t, 0, 1) * steps;
    const k = Math.min(steps - 1, Math.floor(at));
    return lerp(gone[k], gone[k + 1], at - k) / gone[steps];
  };
})();

// One kind of small bird, as the table of them gives it. `cock` is how high it holds its tail, and one that `runs`
// goes over the ground in a run of quick short steps where the others hop.
interface Species { coat: number; size: number; speed: number; beat: number; bounds: number; stands: number; cock: number; runs?: boolean; likes: { ground: number; top: number; branch: number } }

// What a bird on a perch is doing just now: how long it has been at it (`t`) and how long it takes (`long`), in seconds.
type Act =
  | { type: "hop"; t: number; long: number; x: number; z: number; far: number; high: number; from: number; turn: number; left: number }
  | { type: "peck"; t: number; long: number; left: number }
  | { type: "flick" | "drink" | "leap"; t: number; long: number }
  | { type: "turn"; t: number; long: number; from: number; turn: number }
  | { type: "preen"; t: number; long: number; side: number };

// What is drawn of any bird and lays its shadow: where it is and how it holds itself. What only a small bird of the
// garden has (a kind, a perch, a head that turns, a tail it cocks, legs it stands and crouches on) a swallow leaves out.
interface Drawn {
  size: number;
  at: THREE.Vector3;
  heading: number;
  pitch: number;
  roll: number;
  open: number;
  beat: number;
  wide: number;
  fan: number;
  kind?: Species;
  perch?: Perch | null;
  headYaw?: number;
  headPitch?: number;
  cock?: number;
  stand?: number;
  crouch?: number;
}

// One of the garden's small birds. `perch` is where it stands and `to` where it is flying: on the wing it has no
// perch, standing it flies nowhere, and what needs the one or the other makes sure of it first. `near` is where
// its mate went, to land close by.
interface GardenBird extends Drawn {
  n: number;
  kind: Species;
  was: THREE.Vector3;
  perch: Perch | null;
  to: Perch | null;
  near: Perch | null;
  mode: "perch" | "fly";
  hidden: boolean;
  leaving?: boolean;
  headYaw: number;
  headPitch: number;
  headYawTo: number;
  headPitchTo: number;
  headWait: number;
  cock: number;
  stand: number;
  crouch: number;
  wait: number;
  idle: number;
  act: Act | null;
  // a flight
  path: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  t: number;
  long: number;
  bounding: boolean;
  bound: number;
  course: number;
}

// One swallow.
interface Hunter extends Drawn {
  n: number;
  way: THREE.Vector3;
  speed: number;
  target: THREE.Vector3;
  wait: number;
  burst: number;
  beating: boolean;
  hidden: boolean;
  low?: boolean;
}

/**
 * The birds of one garden.
 *   materials   { song, swallow, shade }: the bird's material for each shape, and the one for its shadow
 *   perches     where a bird may land: { x, y, z, ground, roam, kind } in the garden's own metres
 *   pool        { x0, x1, z }: the water, which a swallow skims and no shadow falls on
 *   crowns      the trees' crowns, which a swallow flies round: { x, y, z, r }
 *   rand        the garden's own chance
 */
export function createBirds({ materials, perches, pool, crowns, rand }: BirdsSetup): Birds {
  const count = CAST.length;
  const total = count + SWALLOWS;
  const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material, many: number, names: [string, number][]) => {
    const mesh = new THREE.InstancedMesh(geometry, material, many);
    const kept: Record<string, Float32Array> = {};
    for (const [name, size] of names) {
      kept[name] = new Float32Array(many * size);
      geometry.setAttribute(name, new THREE.InstancedBufferAttribute(kept[name], size));
    }
    mesh.frustumCulled = false;
    mesh.userData.lives = true;
    return { mesh, kept };
  };
  const held: [string, number][] = [["aBird", 4], ["aPose", 4], ["aLean", 4]];
  const song = instanced(birdShape(SONGBIRD), materials.song, count, held);
  const high = instanced(birdShape(SWALLOW), materials.swallow, SWALLOWS, held);
  const flat = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const shade = instanced(flat, materials.shade, total, [["aBlob", 4], ["aDark", 2]]);
  shade.mesh.renderOrder = 4;

  const taken = (perch: Perch, but: GardenBird) => birds.some((other) => other !== but && (other.perch === perch || other.to === perch));
  const groupOf = (perch: Perch) => (perch.kind === "branch" ? "branch" : perch.roam > 0 || perch.kind === "rim" ? "ground" : "top");
  // Where a bird goes next: somewhere of the sort it likes, more often near the house than far off, not
  // where another bird already is; one of a pair, somewhere near its mate.
  function choose(bird: GardenBird) {
    let sum = 0;
    const weights = perches.map((perch) => {
      if (perch === bird.perch || taken(perch, bird)) return 0;
      let weight = bird.kind.likes[groupOf(perch)] * (1 + 2.6 * Math.exp(-perch.x / 7));
      if (bird.near) weight *= Math.hypot(perch.x - bird.near.x, perch.z - bird.near.z) < 5 ? 12 : 0.2;
      sum += weight;
      return weight;
    });
    bird.near = null;
    if (sum <= 0) return null;
    let pick = rand() * sum;
    for (let k = 0; k < perches.length; k += 1) {
      pick -= weights[k];
      if (pick <= 0) return perches[k];
    }
    return perches[perches.length - 1];
  }
  // Out of sight, beyond the hedges: where a bird goes when the garden empties, and comes back from.
  const away = (n: number): Perch => ({ x: 14 + ((n * 7) % 5) * 5, y: 11 + (n % 3) * 2, z: (n % 2 ? -1 : 1) * 46, ground: false, roam: 0, kind: "away" });

  const birds = CAST.map((name, n): GardenBird => {
    const kind = KINDS[name];
    return {
      n,
      kind,
      size: kind.size * lerp(0.94, 1.06, rand()),
      at: new THREE.Vector3(),
      was: new THREE.Vector3(),
      perch: null,
      to: null,
      near: null,
      mode: "perch",
      hidden: false,
      heading: rand() * 6.28,
      pitch: kind.stands,
      roll: 0,
      open: 0,
      beat: rand() * 6,
      wide: 1,
      headYaw: 0,
      headPitch: 0,
      headYawTo: 0,
      headPitchTo: 0,
      headWait: rand(),
      fan: 0,
      cock: kind.cock,
      stand: 1,
      crouch: 0,
      wait: 2 + rand() * 12,
      idle: rand() * 2,
      act: null,
      // a flight
      path: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()],
      t: 0,
      long: 1,
      bounding: false,
      bound: 0,
      course: 0,
    };
  });
  for (const bird of birds) {
    bird.perch = choose(bird) ?? perches[0];
    bird.at.set(bird.perch.x, bird.perch.y, bird.perch.z);
    if (bird.perch.kind === "rim") bird.heading = bird.perch.z > 0 ? Math.PI : 0;
  }
  // The two sparrows keep together.
  const sparrows = birds.filter((bird) => bird.kind === KINDS.sparrow);

  // ------------------------------------------------ on a perch

  const done = (bird: GardenBird, rest = 0.3 + rand() * 1.8) => {
    bird.act = null;
    bird.idle = rest;
  };
  function hop(bird: GardenBird, left: number, turn: number) {
    const { kind, perch } = bird;
    if (!perch) return;
    const far = kind.runs ? 0.05 : lerp(0.07, 0.12, rand());
    let heading = bird.heading + turn;
    // It keeps to its own patch of ground.
    const x = bird.at.x + Math.sin(heading) * far * (left + 1);
    const z = bird.at.z + Math.cos(heading) * far * (left + 1);
    if (Math.hypot(x - perch.x, z - perch.z) > perch.roam) heading = Math.atan2(perch.x - bird.at.x, perch.z - bird.at.z) + (rand() - 0.5) * 0.8;
    bird.act = { type: "hop", t: 0, long: kind.runs ? 0.075 : 0.13, x: bird.at.x, z: bird.at.z, far, high: kind.runs ? 0.004 : 0.022, from: bird.heading, turn: wrap(heading - bird.heading), left };
  }
  function nextAct(bird: GardenBird) {
    const { perch, kind } = bird;
    if (!perch) return;
    const chance = rand();
    if (perch.roam > 0) {
      if (chance < 0.5) hop(bird, kind.runs ? 5 + Math.floor(rand() * 8) : 1 + Math.floor(rand() * 4), (rand() - 0.5) * 1.8);
      else if (chance < 0.8) bird.act = { type: "peck", t: 0, long: 0.44, left: Math.floor(rand() * 3) };
      else if (chance < 0.88) bird.act = { type: "flick", t: 0, long: 0.24 };
      else done(bird, 0.5 + rand() * 1.6);
    } else if (perch.kind === "rim" && chance < 0.3) {
      bird.act = { type: "drink", t: 0, long: 1.25 };
    } else if (chance < 0.5) {
      bird.act = { type: "turn", t: 0, long: 0.17, from: bird.heading, turn: (rand() < 0.5 ? -1 : 1) * lerp(0.7, 2.6, rand()) };
    } else if (chance < 0.72) {
      bird.act = { type: "preen", t: 0, long: lerp(1, 2.2, rand()), side: rand() < 0.5 ? -1 : 1 };
    } else if (chance < 0.85) {
      bird.act = { type: "flick", t: 0, long: 0.24 };
    } else done(bird, 0.5 + rand() * 2);
  }
  // How far down a bird is in a peck, from its start to its end: down fast, held, up again.
  const dip = (s: number) => (s < 0.3 ? ease(s / 0.3) : s < 0.5 ? 1 : s < 0.85 ? 1 - ease((s - 0.5) / 0.35) : 0);

  function onPerch(bird: GardenBird, dt: number) {
    const { kind, perch, act } = bird;
    if (!perch) return;
    let pitch = perch.roam > 0 ? kind.stands : 0.55;
    let nod = 0;
    let open = 0;
    bird.at.y = perch.y;
    if (!act) {
      // A look held, then a quick turn of the head to another.
      bird.headWait -= dt;
      if (bird.headWait <= 0) {
        bird.headYawTo = (rand() - 0.5) * 2.3;
        bird.headPitchTo = (rand() - 0.4) * 0.5;
        bird.headWait = 0.22 + rand() * rand() * 2.4;
      }
    }
    if (act) {
      act.t += dt;
      const s = clamp(act.t / act.long, 0, 1);
      if (act.type === "hop") {
        bird.heading = act.from + act.turn * ease(Math.min(1, s * 1.6));
        const gone = act.far * s;
        bird.at.x = act.x + Math.sin(bird.heading) * gone;
        bird.at.z = act.z + Math.cos(bird.heading) * gone;
        bird.at.y = perch.y + 4 * act.high * s * (1 - s);
        bird.headYawTo *= 0.9;
        if (s >= 1) {
          bird.crouch = kind.runs ? 0.15 : 0.5;
          if (act.left > 0) hop(bird, act.left - 1, (rand() - 0.5) * 0.3);
          else if (rand() < 0.45) bird.act = { type: "peck", t: -0.12, long: 0.44, left: Math.floor(rand() * 2) };
          else done(bird, 0.25 + rand() * 1.5);
          if (bird.act?.type === "hop" && !kind.runs) bird.act.t = -lerp(0.04, 0.1, rand());
        }
      } else if (act.type === "peck") {
        const down = dip(s);
        pitch = lerp(pitch, -0.5, down);
        nod = -0.55 * down;
        bird.headYawTo = 0;
        if (s >= 1) {
          if (act.left > 0) bird.act = { type: "peck", t: 0, long: 0.36 + rand() * 0.2, left: act.left - 1 };
          else done(bird);
        }
      } else if (act.type === "drink") {
        // Down to the water, then the head thrown back to swallow.
        const down = s < 0.45 ? dip(s / 0.45) : 0;
        const back = s > 0.5 ? Math.sin(((s - 0.5) / 0.5) * Math.PI) : 0;
        pitch = lerp(pitch, -0.55, down) + 0.2 * back;
        nod = -0.5 * down + 0.6 * back;
        bird.headYawTo = 0;
        if (s >= 1) done(bird);
      } else if (act.type === "turn") {
        bird.heading = act.from + act.turn * ease(s);
        bird.at.y = perch.y + 0.012 * Math.sin(Math.PI * s);
        open = 0.12 * Math.sin(Math.PI * s);
        if (s >= 1) {
          bird.crouch = 0.3;
          done(bird);
        }
      } else if (act.type === "preen") {
        // Its bill worked through the feathers of one wing.
        const there = Math.min(1, s * 6, (1 - s) * 6);
        bird.headYawTo = act.side * 2.35 * there;
        bird.headPitchTo = (-0.5 + 0.1 * Math.sin(act.t * 19)) * there;
        if (s >= 1) done(bird);
      } else if (act.type === "flick") {
        open = 0.3 * Math.sin(Math.PI * s);
        bird.cock = Math.max(bird.cock, kind.cock + 0.5 * Math.sin(Math.PI * s));
        if (s >= 1) done(bird);
      } else if (act.type === "leap") {
        bird.crouch = near(bird.crouch, 0.95, dt, 40);
        pitch += 0.1;
        if (s >= 1) takeOff(bird);
      }
    } else {
      bird.wait -= dt;
      bird.idle -= dt;
      if (bird.wait <= 0 || bird.leaving) {
        const to = bird.leaving ? away(bird.n) : choose(bird);
        if (to) {
          bird.to = to;
          bird.act = { type: "leap", t: 0, long: 0.09 };
          if (!bird.leaving) {
            // A sparrow's mate follows it.
            for (const mate of sparrows) {
              if (mate !== bird && bird.kind === KINDS.sparrow && mate.mode === "perch" && !mate.hidden) {
                mate.wait = Math.min(mate.wait, 0.35 + rand() * 0.7);
                mate.near = to;
              }
            }
          }
        } else bird.wait = 2 + rand() * 4;
      } else if (bird.idle <= 0) nextAct(bird);
    }
    if (bird.mode !== "perch") return;
    bird.pitch = near(bird.pitch, pitch, dt, 16);
    bird.roll = near(bird.roll, 0, dt, 12);
    bird.open = near(bird.open, open, dt, 22);
    bird.headYaw = near(bird.headYaw, bird.headYawTo, dt, 30);
    bird.headPitch = near(bird.headPitch, bird.headPitchTo + nod, dt, 30);
    bird.crouch = near(bird.crouch, 0, dt, 9);
    bird.cock = near(bird.cock, kind.cock, dt, 2.2);
    bird.fan = near(bird.fan, 0, dt, 9);
    bird.stand = 1;
    bird.wide = 1;
  }

  // ------------------------------------------------ on the wing

  const side = new THREE.Vector3();
  const going = new THREE.Vector3();
  function takeOff(bird: GardenBird) {
    const [a, b, c, d] = bird.path;
    const { to } = bird;
    if (!to) return;
    a.copy(bird.at);
    d.set(to.x, to.y, to.z);
    going.set(d.x - a.x, 0, d.z - a.z);
    const far = Math.max(going.length(), 0.001);
    going.divideScalar(far);
    side.set(-going.z, 0, going.x);
    // Up and away from where it stood, and in over where it lands, on a line that bends a little.
    const bend = (rand() - 0.5) * 0.45 * far;
    const rise = far ** 0.7;
    b.copy(a).addScaledVector(going, far * 0.3).addScaledVector(side, bend);
    b.y += 0.45 + 0.22 * rise;
    c.copy(d).addScaledVector(going, -far * 0.3).addScaledVector(side, bend * 0.6);
    c.y += 0.55 + 0.16 * rise;
    // Never through the glass.
    b.x = Math.max(b.x, 0.9);
    c.x = Math.max(c.x, 0.9);
    const run = (a.distanceTo(d) + a.distanceTo(b) + b.distanceTo(c) + c.distanceTo(d)) / 2;
    bird.long = run / bird.kind.speed + 0.22;
    bird.t = 0;
    bird.bounding = far > 5 && rand() < bird.kind.bounds;
    bird.bound = 0;
    bird.mode = "fly";
    bird.act = null;
    bird.perch = null;
    bird.was.copy(a);
    bird.heading = Math.atan2(going.x, going.z);
    bird.course = bird.heading;
  }
  const along = (path: THREE.Vector3[], u: number, out: THREE.Vector3) => {
    const v = 1 - u;
    return out
      .copy(path[0])
      .multiplyScalar(v * v * v)
      .addScaledVector(path[1], 3 * v * v * u)
      .addScaledVector(path[2], 3 * v * u * u)
      .addScaledVector(path[3], u * u * u);
  };
  function onWing(bird: GardenBird, dt: number) {
    const { kind } = bird;
    bird.t += dt / bird.long;
    const t = Math.min(1, bird.t);
    along(bird.path, PACE(t), bird.at);
    const since = t * bird.long;
    const left = (1 - t) * bird.long;
    // Level flight between the leap and the landing.
    const level = ease(clamp((since - 0.15) / 0.3, 0, 1)) * ease(clamp((left - 0.25) / 0.35, 0, 1));
    let shut = false;
    if (bird.bounding) {
      // A burst of beats and it climbs; wings shut and it falls: a small bird's flight goes in bounds.
      bird.bound += dt;
      const phase = (bird.bound / 0.46) % 1;
      shut = phase >= 0.58 && level > 0.95;
      bird.at.y += 0.09 * level * (phase < 0.58 ? -Math.cos((Math.PI * phase) / 0.58) : Math.cos((Math.PI * (phase - 0.58)) / 0.42));
    }
    // Slowing in to land: the body tips up, the tail fans, the legs come out, the wings beat wide.
    const flare = ease(clamp(1 - left / 0.3, 0, 1));
    const leap = 1 - ease(clamp(since / 0.22, 0, 1));
    if (dt > 0) {
      going.copy(bird.at).sub(bird.was);
      const run = Math.hypot(going.x, going.z);
      if (run > 1e-5) {
        // It heads the way it goes, and banks by how fast that way is turning.
        const heading = Math.atan2(going.x, going.z);
        const turning = wrap(heading - bird.course) / dt;
        bird.course = heading;
        bird.heading += wrap(heading - bird.heading) * (1 - Math.exp(-dt * 20));
        const speed = run / dt;
        bird.roll = near(bird.roll, clamp(-turning * speed * 0.06, -0.9, 0.9) * (1 - flare), dt, 7);
        bird.pitch = near(bird.pitch, clamp(Math.atan2(going.y, run), -0.7, 0.9) * 0.8 + 0.8 * flare, dt, 14);
      }
    }
    bird.was.copy(bird.at);
    bird.open = near(bird.open, shut ? 0.04 : 1, dt, shut ? 26 : 34);
    bird.wide = near(bird.wide, 1.0 + 0.3 * flare + 0.3 * leap, dt, 20);
    bird.beat += dt * 6.2832 * kind.beat * (1 + 0.15 * leap);
    bird.fan = near(bird.fan, Math.max(flare, 0.6 * leap, 0.12), dt, 14);
    bird.stand = near(bird.stand, flare, dt, 22);
    bird.crouch = near(bird.crouch, 0, dt, 12);
    bird.cock = near(bird.cock, 0.05 - 0.25 * flare, dt, 10);
    bird.headYaw = near(bird.headYaw, 0, dt, 20);
    bird.headPitch = near(bird.headPitch, 0, dt, 20);
    bird.headYawTo = 0;
    bird.headPitchTo = 0;
    if (t >= 1) {
      // Down: the legs take it up, the wings shut, the tail is cocked and let fall again.
      const { to } = bird;
      if (!to) return;
      bird.mode = "perch";
      bird.perch = to;
      bird.to = null;
      bird.at.set(to.x, to.y, to.z);
      bird.crouch = 0.85;
      bird.cock = kind.cock + 0.7;
      bird.stand = 1;
      bird.wait = 4 + rand() * 15;
      bird.idle = 0.35 + rand();
      bird.headWait = 0.15;
      if (to.kind === "rim") bird.heading = to.z > 0 ? Math.PI : 0;
      if (to.kind === "away") bird.hidden = true;
    }
  }

  // ------------------------------------------------ the swallows

  const middle = new THREE.Vector3(22, 8, 0);
  const hunters = Array.from({ length: SWALLOWS }, (_, n): Hunter => {
    const at = new THREE.Vector3(lerp(6, 38, rand()), lerp(5, 12, rand()), lerp(-16, 16, rand()));
    const turn = rand() * 6.28;
    return {
      n,
      size: 0.23 * lerp(0.95, 1.05, rand()),
      at,
      way: new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn)),
      speed: 9,
      target: new THREE.Vector3().copy(at),
      wait: 0,
      heading: turn,
      pitch: 0,
      roll: 0,
      beat: rand() * 6,
      open: 1,
      wide: 0.6,
      burst: rand() * 2,
      beating: true,
      fan: 0.1,
      hidden: false,
    };
  });
  const want = new THREE.Vector3();
  const push = new THREE.Vector3();
  const axis = new THREE.Vector3();
  function aim(bird: Hunter) {
    const chance = rand();
    if (chance < 0.3) {
      // A low pass along the water.
      const from = bird.at.x < (pool.x0 + pool.x1) / 2;
      bird.target.set(from ? pool.x1 - 1 : pool.x0 + 1, 0.4, (rand() - 0.5) * pool.z * 1.4);
      bird.low = true;
    } else {
      bird.target.set(lerp(7, 42, rand()), chance < 0.88 ? lerp(3.8, 9, rand()) : lerp(9, 15, rand()), lerp(-19, 19, rand()));
      bird.low = false;
    }
    bird.wait = 5 + rand() * 3;
  }
  function hunt(bird: Hunter, dt: number, stays: boolean) {
    if (dt <= 0) return;
    bird.wait -= dt;
    if (!stays) {
      // Gone for the season: up and away over the hedge.
      bird.target.set(30 + bird.n * 4, 34, bird.n % 2 ? -70 : 70);
      if (bird.at.distanceTo(middle) > 58) bird.hidden = true;
    } else if (bird.hidden) {
      bird.hidden = false;
      aim(bird);
    } else if (bird.wait <= 0 || bird.at.distanceTo(bird.target) < 2.5) aim(bird);
    if (bird.hidden) return;
    want.copy(bird.target).sub(bird.at);
    const far = want.length();
    want.divideScalar(Math.max(far, 0.001));
    // Round the crowns of the trees, not through them; up from the ground wherever it is not open lawn or
    // water; and well clear of the house.
    for (const crown of crowns) {
      push.set(bird.at.x - crown.x, 0, bird.at.z - crown.z);
      const off = push.length();
      if (off < crown.r + 2.5 && bird.at.y < crown.y + crown.r + 1) want.addScaledVector(push.divideScalar(Math.max(off, 0.01)), 1.6 * (1 - off / (crown.r + 2.5)) + 0.2).y += 0.25;
    }
    const open = stays && Math.abs(bird.at.z) < 4.2 && bird.at.x > 5.5 && bird.at.x < pool.x1 + 4;
    const floor = open ? 0.35 : 3.6;
    if (bird.at.y < floor + 1.5) want.y += clamp((floor + 1.5 - bird.at.y) / 1.5, 0, 1) * 1.4;
    if (bird.at.x < 6) want.x += clamp((6 - bird.at.x) / 3, 0, 1) * 2.2;
    want.y = clamp(want.y, -0.5, 0.55);
    want.normalize();
    // It can only turn so fast: a turn is a bank.
    const angle = bird.way.angleTo(want);
    if (angle > 1e-4) {
      axis.crossVectors(bird.way, want);
      if (axis.lengthSq() < 1e-8) axis.set(0, 1, 0);
      bird.way.applyAxisAngle(axis.normalize(), Math.min(angle, 2.3 * dt));
    }
    bird.way.y = clamp(bird.way.y, -0.55, 0.6);
    if (bird.at.x < 1.6 && bird.way.x < 0) bird.way.x = -bird.way.x;
    if (bird.at.y < 0.3 && bird.way.y < 0) bird.way.y = 0;
    bird.way.normalize();
    bird.speed = near(bird.speed, 9.5 - 4.5 * bird.way.y, dt, 1.5);
    bird.at.addScaledVector(bird.way, bird.speed * dt);
    bird.at.y = Math.max(bird.at.y, 0.28);
    const heading = Math.atan2(bird.way.x, bird.way.z);
    const turned = wrap(heading - bird.heading);
    bird.heading = heading;
    bird.roll = near(bird.roll, clamp((-turned / dt) * bird.speed * 0.085, -1.25, 1.25), dt, 6);
    bird.pitch = near(bird.pitch, Math.asin(clamp(bird.way.y, -1, 1)), dt, 8);
    // A few quick beats, then a glide on wings swept back a little: in a hard turn or coming down, it glides.
    bird.burst -= dt;
    if (bird.burst <= 0) {
      bird.beating = !bird.beating;
      bird.burst = bird.beating ? lerp(0.35, 0.9, rand()) : lerp(0.3, 1.3, rand());
    }
    const beats = bird.beating && Math.abs(bird.roll) < 0.7 && bird.way.y > -0.2;
    bird.wide = near(bird.wide, beats ? 0.72 : 0.05, dt, 14);
    bird.open = near(bird.open, beats ? 1 : 0.86 - 0.1 * clamp(-bird.way.y * 3, 0, 1), dt, 8);
    bird.beat += dt * 6.2832 * 7.3;
    bird.fan = near(bird.fan, 0.08 + 0.5 * clamp(Math.abs(bird.roll) - 0.3, 0, 1), dt, 6);
  }

  // ------------------------------------------------ once a frame

  const turnTo = new THREE.Quaternion();
  const turned = new THREE.Euler(0, 0, 0, "YXZ");
  const look = new THREE.Matrix4();
  const scale = new THREE.Vector3();
  const none = new THREE.Vector3();
  function show(kept: Record<string, Float32Array>, mesh: THREE.InstancedMesh, n: number, bird: Drawn, shown: boolean) {
    turned.set(0, bird.heading, 0);
    turnTo.setFromEuler(turned);
    look.compose(shown ? bird.at : none, turnTo, scale.setScalar(shown ? bird.size : 0));
    mesh.setMatrixAt(n, look);
    kept.aBird.set([bird.beat % 6.2832, bird.open, bird.kind ? bird.kind.coat : 4, bird.cock ?? 0], n * 4);
    kept.aPose.set([bird.headYaw ?? 0, (bird.headPitch ?? 0) - 0.8 * bird.pitch * (bird.stand ?? 0), bird.fan, bird.stand ?? 0], n * 4);
    kept.aLean.set([bird.pitch, bird.roll, bird.crouch ?? 0, bird.wide], n * 4);
  }
  // The shadow a bird lays on the ground it stands on, or flies low over.
  function shadow(n: number, bird: Drawn, shown: boolean, sunWay: THREE.Vector3) {
    const ground = bird.perch && bird.perch.ground ? bird.perch.y : 0;
    const over = bird.at.y - ground;
    const lies = shown && sunWay.y > 0.05 && over < 3 && (!bird.perch || bird.perch.ground);
    const reach = lies ? over / Math.max(sunWay.y, 0.2) : 0;
    const x = bird.at.x - sunWay.x * reach;
    const z = bird.at.z - sunWay.z * reach;
    const wet = !bird.perch && x > pool.x0 && x < pool.x1 && Math.abs(z) < pool.z;
    // On the wing its spread wings throw it too.
    shade.kept.aBlob.set([x, ground + 0.004, z, bird.size * (0.3 + 0.3 * bird.open * (1 - (bird.stand ?? 0)) + 0.1 * over)], n * 4);
    shade.kept.aDark.set([lies && !wet ? (1 - over / 3) ** 1.5 : 0, lies && over < 0.04 ? 1 : 0], n * 2);
  }

  /** Moves every bird on by `dt` seconds. `share` is how many of them the season and the hour leave in the garden. */
  function move(dt: number, share: number, sunWay: THREE.Vector3) {
    const staying = Math.round(count * clamp(share, 0, 1));
    birds.forEach((bird, n) => {
      const stays = n < staying;
      if (bird.hidden && stays && dt > 0) {
        // Back from beyond the hedge.
        const to = choose(bird);
        if (to) {
          const from = away(n);
          bird.hidden = false;
          bird.leaving = false;
          bird.at.set(from.x, from.y, from.z);
          bird.to = to;
          takeOff(bird);
        }
      }
      bird.leaving = !stays && !bird.hidden;
      if (!bird.hidden) {
        if (bird.mode === "perch") onPerch(bird, dt);
        else onWing(bird, dt);
      }
      show(song.kept, song.mesh, n, bird, !bird.hidden);
      shadow(n, bird, !bird.hidden, sunWay);
    });
    const hunting = Math.round(SWALLOWS * clamp((share - 0.45) / 0.5, 0, 1));
    hunters.forEach((bird, n) => {
      hunt(bird, dt, n < hunting);
      show(high.kept, high.mesh, n, bird, !bird.hidden);
      shadow(count + n, bird, !bird.hidden, sunWay);
    });
    for (const { mesh } of [song, high, shade]) {
      if (mesh.instanceMatrix) mesh.instanceMatrix.needsUpdate = true;
      for (const name of Object.keys(mesh.geometry.attributes)) if ((mesh.geometry.attributes[name] as Partial<THREE.InstancedBufferAttribute>).isInstancedBufferAttribute) mesh.geometry.attributes[name].needsUpdate = true;
    }
  }

  // Those the season does not keep start out of sight.
  return {
    meshes: [song.mesh, high.mesh, shade.mesh],
    move,
    /** Puts those the season does not keep out of sight at once, with no flying off. */
    settle(share: number) {
      const staying = Math.round(count * clamp(share, 0, 1));
      birds.forEach((bird, n) => {
        if (n >= staying && bird.mode === "perch") bird.hidden = true;
      });
      const hunting = Math.round(SWALLOWS * clamp((share - 0.45) / 0.5, 0, 1));
      hunters.forEach((bird, n) => {
        if (n >= hunting) bird.hidden = true;
      });
    },
    /** Where each bird is and what it is doing: for a test, or a picture taken of one. */
    describe: () => ({
      garden: birds.map((bird) => ({ kind: (Object.keys(KINDS) as GardenBirdName[]).find((name) => KINDS[name] === bird.kind), at: bird.at.toArray().map((v) => Number(v.toFixed(2))), mode: bird.hidden ? "away" : bird.mode, act: bird.act?.type ?? null, heading: Number(bird.heading.toFixed(2)) })),
      swallows: hunters.map((bird) => ({ at: bird.at.toArray().map((v) => Number(v.toFixed(2))), away: bird.hidden })),
    }),
  };
}
