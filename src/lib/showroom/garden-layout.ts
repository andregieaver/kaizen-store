// What is planted and built where: the garden's layout before a glass wall, and its grounds round a house.
// `garden.ts` hands it what it builds with (its materials, and how a shape or a flight of cards is added to
// the garden) and keeps what comes back: the lamps, the fountains and the birds. Everything is grown from one
// seed, in one order, so the same garden comes up every time.

import * as THREE from "three";
import { createBirds } from "./garden-birds";
import type { Birds, Crown, Perch, PerchKind } from "./garden-birds";
import { chance, shape, growTree, hedgeBox, hedgeArc, turned, roughen, scatter, block, ribbon, faceAgain, noise, lerp } from "./garden-plants";
import type { Shape, Spot, TreeSpec } from "./garden-plants";
import type { Pair, Triple } from "./options";

export type Quad = [number, number, number, number];
/** The garden's two parts round a house (`PARTS` in `garden.ts`). */
export type PartName = "east" | "round";
/** One of many cards drawn as one (see `cards` in `garden.ts`). */
export interface Card { p: Triple; d: Triple; s: number; h?: number; roll?: number; cell?: number; c?: number; flex?: number; out?: number; crown?: Quad; clump?: Quad }
/** How a flight of cards is drawn: whether it throws a shadow and thins with the room's level, where its cards turn their faces, what it is, and which part of the garden it is in. */
export interface CardsHow { casts?: boolean; thins?: boolean; faces?: Triple | null; kind?: string | null; blooms?: boolean; part?: PartName | null; whole?: boolean }
/** What grows (`TREES`), and whose leaves each carries. */
type TreeKind = "lime" | "great" | "cherry" | "maple" | "far";
interface Grown extends TreeSpec { leaves: Exclude<TreeKind, "great"> }
/** A tree's crown where it stands in the garden, for what falls from it: its middle and how far it reaches along x, y and z. */
interface Canopy { at: Triple; r: Triple }
/** The lamps, and what stands in their light and throws a shadow (see LAMP_FRAGMENT). */
export interface Lamp { kind: number; at: Triple; aim: Triple; reach: number; colour: Triple; power: number; edge: number; crown?: Quad | null }
export interface Block { kind: number; low: Triple; high: Triple }
export interface Laid { lamps: Lamp[]; blocks: Block[]; near: number; pool: Quad; jets: Triple[] }

/** From the glass to the hedge at the garden's far end, in metres. */
export const GARDEN_DEEP = 34;
/** Round a house the grounds reach so far west of its west wall, where the west hedge stands. */
export const GROUNDS = 12;

/** What the layout builds with: the garden's materials by name and the house's own, how a shape, a flat piece of ground and a flight of cards are added, which part a place is in, the path lights' glints, and the lists the birds' landing places and the trees' crowns go in. */
export interface Laying {
  M: Record<string, THREE.ShaderMaterial>;
  houseMat: THREE.Material;
  add: (geometry: THREE.BufferGeometry, mat: THREE.Material, how?: { casts?: boolean; order?: number; part?: PartName | null }) => THREE.Mesh;
  flat: (x0: number, x1: number, z0: number, z1: number, y: number, mat: THREE.Material) => THREE.Mesh;
  cards: (base: THREE.BufferGeometry, mat: THREE.ShaderMaterial, list: Card[], rand: () => number, how?: CardsHow) => unknown;
  partAt: (x: number) => PartName | null;
  glints: { value: THREE.Vector4[] };
  perches: Perch[];
  roofs: Crown[];
  shapes: CardShapes;
}
/**
 * The house behind the glass, where a room looks out of it on other sides too (a corner window): how wide it is (west of the
 * glass), how far it goes on beyond the north and the south end of the stretch the garden lies before, and which of its ends
 * have corner windows. An end that has them is the stretch's own end.
 */
export interface GardenHouse { wide: number; north: number; south: number; ends: { north: boolean; south: boolean } }
/** From the axis to the hedge on the garden's north side and on its south. */
export interface Halves { north: number; south: number }
/** Where it is laid: the length and the height of the stretch of wall it lies before, the house behind it, from the axis to the hedge on either side, and how far the grounds reach west of the glass (0 with no house). */
export interface LaidWhere { length: number; height: number; house: GardenHouse | null; halves: Halves; around: number }
/**
 * From the axis to the hedge on either side, before a stretch so long. An end of the house that has a corner
 * window has a terrace, a lawn and a bed between its wall and the hedge: that side is as wide as they need,
 * however far the house goes on beyond the stretch.
 */
export function halvesFor(length: number, house: GardenHouse | null): Halves {
  const side = (beyond: number, glazed: boolean) => Math.max(15, Math.ceil(length / 2 + 4.5), glazed ? Math.ceil(length / 2 + beyond + 9.4) : 0);
  return { north: side(house?.north ?? 0, house?.ends.north ?? false), south: side(house?.south ?? 0, house?.ends.south ?? false) };
}

function geometryOf(mesh: Shape) {
  const made = new THREE.BufferGeometry();
  made.setAttribute("position", new THREE.Float32BufferAttribute(mesh.position, 3));
  made.setAttribute("normal", new THREE.Float32BufferAttribute(mesh.normal, 3));
  made.setAttribute("uv", new THREE.Float32BufferAttribute(mesh.uv, 2));
  for (const [name, extra] of Object.entries(mesh.extra)) made.setAttribute(name, new THREE.Float32BufferAttribute(extra.data, extra.size));
  made.setIndex(mesh.index);
  return made;
}

// A spray of leaves: a card cupped a little and bowed along its length, its stalk at the origin.
function sprayShape(cols: number, rows: number, bow: number, cup: number) {
  const made = shape();
  for (let j = 0; j <= rows; j += 1) {
    for (let i = 0; i <= cols; i += 1) {
      const x = i / cols - 0.5;
      const y = j / rows;
      made.position.push(x, y, -bow * y * y + cup * x * x * 4);
      made.normal.push(0, 0, 1);
      made.uv.push(i / cols, y);
      made.count += 1;
    }
  }
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const a = j * (cols + 1) + i;
      made.index.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
    }
  }
  return geometryOf(made);
}

/** The cards a garden's leaves, tufts and lights are drawn on: made once for each garden, which lets go of them when it is closed. */
export function cardShapes() {
  const sprayCard = sprayShape(2, 2, 0.16, 0.09);
  // Far off the bow and the cup of a spray are not seen: there a spray is a flat card, a quarter of the work.
  const farCard = sprayShape(1, 1, 0, 0);
  const fuzzCard = sprayShape(1, 1, 0.05, 0);
  // A tuft: two such cards crossed, standing up.
  const tuftCard = (() => {
    const made = shape();
    for (const turn of [0, Math.PI / 2]) {
      const first = made.count;
      for (let j = 0; j <= 3; j += 1) {
        for (let i = 0; i <= 1; i += 1) {
          const x = i - 0.5;
          made.position.push(Math.cos(turn) * x, j / 3, Math.sin(turn) * x);
          made.normal.push(-Math.sin(turn), 0, Math.cos(turn));
          made.uv.push(i, j / 3);
          made.count += 1;
        }
      }
      for (let j = 0; j < 3; j += 1) {
        const a = first + j * 2;
        made.index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
    return geometryOf(made);
  })();
  const quad = new THREE.PlaneGeometry(1, 1);
  return { sprayCard, farCard, fuzzCard, tuftCard, quad };
}
/** Those cards, by name. */
export type CardShapes = ReturnType<typeof cardShapes>;

// What grows here, and how. Lengths in metres; angles in radians from the limb a branch leaves.
const TREES: Record<TreeKind, Grown> = {
  lime: { height: 11, trunk: 0.95, girth: 0.21, fork: 0.3, crownAt: 0.63, crownTall: 0.4, spread: 3.3, children: [8, 5, 4], angle: [0.75, 1.2], shrink: [0.5, 0.72], wander: 0.3, lift: 0.06, droop: 0.02, sprays: 6, spray: 1.0, taper: 0.62, leaves: "lime" },
  great: { height: 15, trunk: 0.95, girth: 0.34, fork: 0.26, crownAt: 0.6, crownTall: 0.43, spread: 5.2, children: [9, 5, 4], angle: [0.8, 1.25], shrink: [0.5, 0.72], wander: 0.3, lift: 0.05, droop: 0.03, sprays: 6, spray: 1.5, taper: 0.62, leaves: "lime" },
  cherry: { height: 5.4, trunk: 0.5, girth: 0.14, fork: 0.5, crownAt: 0.72, crownTall: 0.32, spread: 3.5, children: [6, 4, 4], angle: [0.6, 1.0], shrink: [0.62, 0.86], wander: 0.36, lift: 0.1, droop: 0.05, sprays: 6, spray: 0.66, taper: 0.35, leaves: "cherry" },
  maple: { height: 4.3, trunk: 0.46, girth: 0.12, fork: 0.42, crownAt: 0.7, crownTall: 0.31, spread: 3.1, children: [6, 4, 4], angle: [0.8, 1.25], shrink: [0.66, 0.86], wander: 0.46, lift: 0.02, droop: 0.07, sprays: 6, spray: 0.56, taper: 0.35, leaves: "maple" },
  far: { coarse: true, height: 18, trunk: 0.95, girth: 0.4, fork: 0.22, crownAt: 0.58, crownTall: 0.45, spread: 6.5, children: [7, 4, 3], angle: [0.8, 1.25], shrink: [0.52, 0.72], wander: 0.3, lift: 0.05, droop: 0.03, sprays: 4, spray: 3.0, taper: 0.6, leaves: "far" },
};

/**
 * Lays the garden out: the sky and the country beyond, the ground, the pool, stone, hedges and topiary, trees,
 * beds, what falls, the fountains, the lamps, fireflies and butterflies, and the birds. Gives back the lamps
 * with what stands in their light, where the fountains play (x, z, how tall, how strong) and the birds.
 */
export function layGarden(tools: Laying, where: LaidWhere): { laid: Laid; jetAt: Quad[]; birds: Birds } {
  const { M, houseMat, add, flat, cards, partAt, glints, perches, roofs } = tools;
  const { sprayCard, farCard, fuzzCard, tuftCard, quad } = tools.shapes;
  const { length, height, house, halves, around } = where;
  // A side of the garden is its north (-1) or its south (1). From the axis to the hedge on a side, to the
  // beds before it and to the hedge's inner face:
  const halfAt = (side: number) => (side < 0 ? halves.north : halves.south);
  const bedAt = (side: number) => halfAt(side) - 3.7;
  const hedgeAt = (side: number) => halfAt(side) - 1.1;
  const westWall = house ? -house.wide : 0; // the house's west wall
  // The house's end wall on a side, from the axis: the end of the stretch, or where the house goes on to.
  const wallAt = (side: number) => length / 2 + (house ? (side < 0 ? house.north : house.south) : 0);
  // The ends of the house that have corner windows: 1 the south end, -1 the north. What is laid at the south
  // end is laid at the north as in a mirror (`span`), and what lies along the west wall runs between them.
  const ends = around && house ? [house.ends.south ? 1 : 0, house.ends.north ? -1 : 0].filter((end) => end !== 0) : [];
  const [atSouth, atNorth] = [ends.includes(1), ends.includes(-1)];
  const span = (end: number, a: number, b: number): Pair => (end > 0 ? [a, b] : [-b, -a]);
  const deep = GARDEN_DEEP;
  const rand = chance(20261221);
  const lawnIn = 5.2; // the lawns start this far from the axis
  // A place on one side of the axis or the other, by chance: so far from it as that side has it.
  const beside = (z: (side: number) => number) => {
    const side = rand() < 0.5 ? -1 : 1;
    return side * z(side);
  };

  // --- the sky, the country beyond
  const dome = add(new THREE.SphereGeometry(1, 48, 24), M.sky, { casts: false, order: 100 });
  dome.scale.setScalar(480);
  dome.userData.sky = true;
  const hills = shape();
  for (const [far, tall, seed, low] of [[120, 9, 1, -1], [210, 20, 2, -2], [330, 34, 3, -3]]) {
    const first = hills.count;
    const steps = around ? 520 : 300;
    for (let k = 0; k <= steps; k += 1) {
      // Before the glass wall the country is only seen ahead; from a corner window, all round.
      const a = around ? lerp(-Math.PI, Math.PI, k / steps) : lerp(-1.9, 1.9, k / steps);
      // The line of the ridge, and the woods along its top: a ragged edge of crowns against the sky.
      const along = a * far;
      const crowns = (1.6 + far * 0.012) * (noise(along / 7, seed * 5.1, 1.5) - 0.5) + (0.9 + far * 0.006) * (noise(along / 2.6, seed * 9.7, 3.5) - 0.5);
      const top = tall * (0.35 + 0.65 * noise(a * 3.1 + seed * 17, seed * 3.3, 0.5)) + tall * 0.25 * noise(a * 11 + seed, 4.2, seed) + crowns * (0.4 + 0.6 * noise(a * 5.3, seed * 2.1, 7.5));
      for (const y of [low, top]) {
        hills.position.push(Math.cos(a) * far, y, Math.sin(a) * far);
        hills.normal.push(-Math.cos(a) * 0.5, 0.86, -Math.sin(a) * 0.5);
        hills.uv.push((a * far) / 14, y / 14);
        hills.count += 1;
      }
    }
    for (let k = 0; k < steps; k += 1) {
      const a = first + k * 2;
      hills.index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
  }
  add(geometryOf(hills), M.hills, { casts: false });

  // --- the ground
  flat(-1, 420, -420, 420, -0.03, M.meadow);
  flat(0, lawnIn, -hedgeAt(-1), hedgeAt(1), 0, M.paving);
  // Round the house: the terrace goes on along the end that has a corner window and along the west wall,
  // lawn lies beyond it as far as the hedges, and a bed runs along the hedge at that end.
  const terraceAt = (end: number) => Math.min(4.2, hedgeAt(end) - wallAt(end) - 2.2); // the terrace is so wide at an end
  const terrace = Math.min(4.2, ...ends.map(terraceAt)); // and along the west wall
  const westEnd = westWall - GROUNDS; // where the west hedge stands
  if (around) {
    // The meadow lies everywhere but under the house: beyond each end that has glass, and west of the house.
    if (atSouth) flat(-420, -1, wallAt(1) - 0.5, 420, -0.03, M.meadow);
    if (atNorth) flat(-420, -1, -420, -wallAt(-1) + 0.5, -0.03, M.meadow);
    flat(-420, westWall + 0.5, atNorth ? -wallAt(-1) + 0.5 : -420, atSouth ? wallAt(1) - 0.5 : 420, -0.03, M.meadow);
    for (const end of ends) flat(westWall - terrace, 0, ...span(end, wallAt(end), wallAt(end) + terraceAt(end)), 0, M.paving);
    flat(westWall - terrace, westWall, atNorth ? -wallAt(-1) : -hedgeAt(-1), atSouth ? wallAt(1) : hedgeAt(1), 0, M.paving);
    for (const end of ends) flat(westEnd + 1.1, 0, ...span(end, wallAt(end) + terraceAt(end), bedAt(end)), 0, M.lawn);
    flat(westEnd + 1.1, westWall - terrace, atNorth ? -wallAt(-1) - terraceAt(-1) : -halfAt(-1) - 5, atSouth ? wallAt(1) + terraceAt(1) : halfAt(1) + 5, 0, M.lawn);
    for (const end of ends) flat(westEnd + 1.1, 0, ...span(end, bedAt(end), hedgeAt(end)), 0, M.soil);
  }
  const poolX = [8.6, 29.4];
  const poolZ = 2.1;
  const rim = 0.42;
  // gravel round the pool, in four pieces, so that none lies under the water
  flat(lawnIn, poolX[0] - rim, -lawnIn, lawnIn, 0, M.gravel);
  flat(poolX[1] + rim, deep + 9, -lawnIn - 3.2, lawnIn + 3.2, 0, M.gravel);
  flat(poolX[0] - rim, poolX[1] + rim, poolZ + rim, lawnIn, 0, M.gravel);
  flat(poolX[0] - rim, poolX[1] + rim, -lawnIn, -poolZ - rim, 0, M.gravel);
  for (const side of [-1, 1]) {
    const [bedIn, hedgeIn] = [bedAt(side), hedgeAt(side)];
    const z0 = side < 0 ? -bedIn : lawnIn;
    const z1 = side < 0 ? -lawnIn : bedIn;
    flat(lawnIn, poolX[1] + rim, z0, z1, 0, M.lawn);
    flat(poolX[1] + rim, deep, side < 0 ? -bedIn : lawnIn + 3.2, side < 0 ? -lawnIn - 3.2 : bedIn, 0, M.lawn);
    flat(lawnIn, deep, side < 0 ? -hedgeIn : bedIn, side < 0 ? -bedIn : hedgeIn, 0, M.soil);
  }
  add(new THREE.PlaneGeometry(poolX[1] - poolX[0], poolZ * 2).rotateX(-Math.PI / 2).translate((poolX[0] + poolX[1]) / 2, 0, 0), M.water, { casts: false });

  // --- stone: the pool's coping, the plinth, the planters, the lamps' posts
  const stone = shape();
  const darkStone = shape();
  block(stone, [poolX[0] - rim, -0.3, -poolZ - rim], [poolX[0], 0.05, poolZ + rim], 0.9);
  block(stone, [poolX[1], -0.3, -poolZ - rim], [poolX[1] + rim, 0.05, poolZ + rim], 0.9);
  block(stone, [poolX[0], -0.3, poolZ], [poolX[1], 0.05, poolZ + rim], 0.9);
  block(stone, [poolX[0], -0.3, -poolZ - rim], [poolX[1], 0.05, -poolZ], 0.9);
  const plinth = [deep + 3.6, 0];
  block(stone, [plinth[0] - 0.8, 0, plinth[1] - 0.8], [plinth[0] + 0.8, 1.0, plinth[1] + 0.8], 1.1);
  block(stone, [plinth[0] - 0.97, 0, plinth[1] - 0.97], [plinth[0] + 0.97, 0.16, plinth[1] + 0.97], 1.1);
  const planters = [[3.5, -3.6], [3.5, 3.6]];
  for (const side of [-1, 1]) if (halfAt(side) > 17) planters.push([3.5, side * 10.6]);
  // One at each outer corner of the terrace round the house.
  for (const end of ends) if (terraceAt(end) > 2) planters.push([westWall - terrace + 0.8, end * (wallAt(end) + terraceAt(end) - 0.8)], [-0.8, end * (wallAt(end) + terraceAt(end) - 0.8)]);
  for (const [x, z] of planters) block(stone, [x - 0.5, 0, z - 0.5], [x + 0.5, 0.72, z + 0.5], 0.9);
  // Path lights at the edge of the gravel walks, one before each ball of box: a slim post of dark bronze, a
  // band of lens round its top and a cap over that, which keeps the light out of the eye and sends it down.
  const posts: Pair[] = [];
  for (const x of [8.0, 12.75, 17.25, 21.75, 26.25, 30.75]) for (const z of [-4.9, 4.9]) posts.push([x, z]);
  const lens = shape();
  const fittings = shape();
  for (const [x, z] of posts) {
    block(darkStone, [x - 0.03, 0, z - 0.03], [x + 0.03, 0.52, z + 0.03]);
    block(lens, [x - 0.026, 0.52, z - 0.026], [x + 0.026, 0.59, z + 0.026]);
    block(darkStone, [x - 0.042, 0.59, z - 0.042], [x + 0.042, 0.612, z + 0.042]);
  }
  add(geometryOf(stone), M.stone);
  add(geometryOf(darkStone), M.dark);
  if (around && house) {
    const walls = shape();
    block(walls, [westWall, 0, -wallAt(-1)], [0, height + 0.3, wallAt(1)]);
    add(geometryOf(walls), houseMat);
  }

  // --- the sculpture: a loop of polished bronze on its plinth
  const loop = shape();
  ribbon(loop, 1.45, 0.42, 0.18);
  const loopShape = geometryOf(loop);
  loopShape.rotateY(0.5);
  loopShape.translate(plinth[0], 1.0 + 1.92, plinth[1]);
  add(loopShape, M.metal);

  // --- hedges. Each kind is one shape; the sprays that stand out of their faces come after.
  const beech = shape();
  const yew = shape();
  const box = shape();
  for (const side of [-1, 1]) {
    const [half, bedIn, hedgeIn] = [halfAt(side), bedAt(side), hedgeAt(side)];
    const z0 = side < 0 ? -half : hedgeIn;
    hedgeBox(beech, [0.3, 0, z0], [deep + 1.2, 2.7, z0 + 1.1], { cell: 0.45 });
    const b0 = side < 0 ? -half : 8.2;
    hedgeBox(beech, [deep, 0, b0], [deep + 1.2, 3.0, b0 + (half - 8.2)], { cell: 0.45 });
    const e0 = side < 0 ? -bedIn - 0.42 : bedIn;
    hedgeBox(box, [lawnIn + 0.4, 0, e0], [deep - 0.6, 0.45, e0 + 0.42], { round: 0.07, cell: 0.3 });
  }
  // Round the house the hedge at an end goes on westwards and turns along the west lawn, as far as the other
  // end's hedge where that end has glass too.
  const beechRound = shape();
  if (around) {
    for (const end of ends) {
      const [z0, z1] = span(end, hedgeAt(end), halfAt(end));
      hedgeBox(beechRound, [westEnd, 0, z0], [0.3, 2.7, z1], { cell: 0.45 });
    }
    hedgeBox(beechRound, [westEnd, 0, atNorth ? -hedgeAt(-1) : -halfAt(-1) - 5], [westEnd + 1.1, 2.7, atSouth ? hedgeAt(1) : halfAt(1) + 5], { cell: 0.45 });
  }
  // The curved hedge at the far end opens on the axis: the sculpture stands against the country beyond,
  // and the pool has sky to mirror.
  hedgeArc(yew, [deep + 0.6, 0], 7, 8.2, -Math.PI / 2, -0.3, 2.9, { cell: 0.45 });
  hedgeArc(yew, [deep + 0.6, 0], 7, 8.2, 0.3, Math.PI / 2, 2.9, { cell: 0.45 });
  // Topiary: cones of yew along the lawns, balls of box between them and in the planters, tall yews at the end.
  const cones: Pair[] = [];
  const balls: Quad[] = [];
  for (let k = 0; k < 5; k += 1) for (const side of [-1, 1]) cones.push([10.5 + k * 4.5, side * (lawnIn + 1.15)]);
  // A cone on the lawn before each corner of the house, and two along the west terrace: both in from the end
  // that has glass, or one in from each where both have.
  if (around) {
    for (const end of ends) cones.push([westWall + 1.2, end * (wallAt(end) + terraceAt(end) + 1.25)], [-1.2, end * (wallAt(end) + terraceAt(end) + 1.25)]);
    for (const end of ends) for (const inward of ends.length > 1 ? [6.2] : [6.2, 11.6]) cones.push([westWall - terrace - 1.15, end * (wallAt(end) - inward)]);
  }
  for (let k = 0; k < 4; k += 1) for (const side of [-1, 1]) balls.push([12.75 + k * 4.5, 0, side * (lawnIn + 1.15), 0.52]);
  for (const [x, z] of planters) balls.push([x, 0.62, z, 0.6]);
  for (const [x, z] of cones) {
    const first = yew.count;
    turned(yew, [x, 0, z], (t) => [0.86 * (1 - t) ** 0.92 * Math.min(1, t * 9 + 0.55) + 0.02, 2.55 * t], { rings: 14, sides: 22 });
    void first;
    perches.push({ x, y: 2.56, z, ground: false, roam: 0, kind: "top" });
  }
  const spires: Pair[] = [];
  for (const side of [-1, 1]) spires.push([deep - 1.4, side * (bedAt(side) - 1.6)], [deep - 1.4, side * 9.6]);
  for (const [x, z] of spires) {
    turned(yew, [x, 0, z], (t) => [0.78 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) ** 0.75 * (1 - 0.35 * t) + 0.02, 7.4 * t], { rings: 22, sides: 20 });
  }
  for (const [x, y, z, r] of balls) {
    turned(box, [x, y, z], (t) => [Math.sin(Math.PI * Math.min(0.999, t * 0.93 + 0.07)) * r, r - Math.cos(Math.PI * (t * 0.93 + 0.07)) * r - 0.04], { rings: 12, sides: 20 });
    perches.push({ x, y: y + 2 * r - 0.02, z, ground: false, roam: 0, kind: "top" });
  }
  roughen(beech, 0.035, 1.5);
  roughen(yew, 0.03, 1.7);
  roughen(box, 0.018, 3.2);
  for (const mesh of [beech, yew, box]) faceAgain(mesh);
  if (around) {
    roughen(beechRound, 0.035, 1.5);
    faceAgain(beechRound);
    add(geometryOf(beechRound), M.beechHedge);
  }
  add(geometryOf(beech), M.beechHedge);
  add(geometryOf(yew), M.yewHedge);
  add(geometryOf(box), M.boxHedge);
  // Sprays of leaf standing out of every face that can be seen from the house.
  const seen = (spot: Spot) => {
    const to = [1 - spot.p[0], 1.6 - spot.p[1], -spot.p[2] * 0.4];
    const far = Math.hypot(...to) || 1;
    return (spot.n[0] * to[0] + spot.n[1] * to[1] + spot.n[2] * to[2]) / far > -0.25 || spot.n[1] > 0.45;
  };
  const fuzz = (mesh: Shape, per: number, size: number, cellSize: number) =>
    scatter(mesh, per, rand)
      .filter(seen)
      .map((spot): Card => {
        const lean: Triple = [spot.n[0] + (rand() - 0.5) * 1.1, spot.n[1] + (rand() - 0.5) * 1.1 + 0.25, spot.n[2] + (rand() - 0.5) * 1.1];
        const s = size * lerp(0.7, 1.25, rand());
        return { p: [spot.p[0] - spot.n[0] * s * 0.45, spot.p[1] - spot.n[1] * s * 0.45, spot.p[2] - spot.n[2] * s * 0.45], d: lean, s, flex: cellSize, out: 1, crown: [spot.p[0] - spot.n[0] * 2, spot.p[1] - spot.n[1] * 2 - 0.4, spot.p[2] - spot.n[2] * 2, 0] };
      });
  cards(fuzzCard, M.beechFuzz, around ? [...fuzz(beech, 15, 0.42, 0.22), ...fuzz(beechRound, 9, 0.44, 0.22)] : fuzz(beech, 15, 0.42, 0.22), rand);
  cards(fuzzCard, M.yewFuzz, fuzz(yew, 16, 0.4, 0.16), rand);
  cards(fuzzCard, M.boxFuzz, fuzz(box, 34, 0.2, 0.1), rand);

  // --- trees
  // The trees' wood: what stands before the glass wall, what stands round the house, and the woods far off.
  const wood = shape({ flex: 1 });
  const woodRound = shape({ flex: 1 });
  const woodFar = shape({ flex: 1 });
  const sprays: Record<TreeKind, Card[]> = { lime: [], maple: [], cherry: [], far: [], great: [] };
  const crowns: { cherry: Canopy[]; maple: Canopy[]; lime: Canopy[]; great?: Canopy[]; far?: Canopy[] } = { cherry: [], maple: [], lime: [] };
  const stands: { kind: TreeKind; x: number; z: number; crown: Quad }[] = []; // every tree near enough to be lit: its kind, its foot and its crown
  function plant(kind: TreeKind, x: number, z: number, seed: number, grow = 1, turn = 0) {
    const spec = { ...TREES[kind] };
    spec.height *= grow;
    spec.spread *= grow;
    spec.girth *= grow;
    spec.spray *= Math.sqrt(grow);
    const tree = growTree(spec, seed);
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    const place = (p: number[]): Triple => [x + p[0] * c - p[2] * s, p[1], z + p[0] * s + p[2] * c];
    const into = around > 0 ? (kind === "far" ? woodFar : x < 0 ? woodRound : wood) : wood;
    const first = into.count;
    for (let i = 0; i < tree.wood.position.length; i += 3) {
      const p = place([tree.wood.position[i], tree.wood.position[i + 1], tree.wood.position[i + 2]]);
      const n = [tree.wood.normal[i] * c - tree.wood.normal[i + 2] * s, tree.wood.normal[i + 1], tree.wood.normal[i] * s + tree.wood.normal[i + 2] * c];
      into.position.push(...p);
      into.normal.push(...n);
    }
    into.uv.push(...tree.wood.uv);
    into.extra.flex.data.push(...tree.wood.extra.flex.data);
    for (const i of tree.wood.index) into.index.push(first + i);
    into.count += tree.wood.count;
    const crown: Quad = [...place(tree.crown.c), tree.crown.r[0]];
    for (const tip of tree.tips) {
      const clump: Quad = tip.clump ? [...place(tip.clump), tip.clump[3]] : crown;
      sprays[kind === "great" ? "great" : spec.leaves].push({ p: place(tip.p), d: [tip.d[0] * c - tip.d[2] * s, tip.d[1], tip.d[0] * s + tip.d[2] * c], s: tip.s, c: tip.r, flex: tip.flex, out: tip.out, crown, clump });
    }
    if (crowns[kind]) crowns[kind].push({ at: place(tree.crown.c), r: tree.crown.r });
    roofs.push({ x: crown[0], y: crown[1], z: crown[2], r: crown[3] });
    if (kind !== "far") stands.push({ kind, x, z, crown });
    if (kind === "cherry" || kind === "maple") {
      // A bird likes a branch: a few places in the crown.
      for (let k = 0; k < 3; k += 1) {
        const tip = tree.tips[Math.floor(rand() * tree.tips.length)];
        const p = place(tip.p);
        perches.push({ x: p[0], y: p[1], z: p[2], ground: false, roam: 0, kind: "branch" });
      }
    }
  }
  // The cherries and the maples stand as far from the axis on either side, however wide a side is.
  const lawnMid = (lawnIn + Math.min(bedAt(-1), bedAt(1))) / 2 + 0.9;
  plant("cherry", 12.2, -lawnMid, 101, 1, 0.4);
  plant("cherry", 12.2, lawnMid, 102, 1.06, 2.1);
  plant("maple", 25.2, -lawnMid - 0.2, 103, 1, 1.2);
  plant("maple", 25.2, lawnMid + 0.2, 104, 1.08, 4.0);
  for (let k = 0; k < 6; k += 1) {
    for (const side of [-1, 1]) plant("lime", 3 + k * 7 + (rand() - 0.5) * 1.6, side * (halfAt(side) + 3.4 + rand() * 1.2), 200 + k * 2 + (side > 0 ? 1 : 0), lerp(0.9, 1.15, rand()), rand() * 6);
  }
  [[deep + 9, -16.5], [deep + 13, -10], [deep + 11.5, 9.5], [deep + 8.5, 16], [deep + 19, 14], [deep + 20, -14.5]].forEach(([x, z], k) => plant("great", x, z, 300 + k, lerp(0.88, 1.12, rand()), rand() * 6));
  if (around) {
    // A cherry on the lawn at each end that has glass, between the two corners of the house, a maple on the
    // west lawn beside it, and limes behind the hedges as on the garden's other sides.
    for (const end of ends) {
      const seeds = end > 0 ? 0 : 20;
      plant("cherry", westWall / 2, end * (wallAt(end) + terraceAt(end) + 2.1), 105 + seeds, 0.96, 3.3);
      plant("maple", westWall - terrace - 3.4, end * (wallAt(end) - 1.2), 106 + seeds, 1.02, 5.1);
      for (let k = 0; k < 2; k += 1) plant("lime", westEnd + 4.5 + k * 9.5 + (rand() - 0.5) * 1.4, end * (halfAt(end) + 3.4 + rand() * 1.2), 230 + seeds + k, lerp(0.9, 1.15, rand()), rand() * 6);
    }
    // Two behind the west hedge beside each such end.
    for (const end of ends) {
      const beyond = wallAt(end) - length / 2;
      for (let k = 0; k < 2; k += 1) plant("lime", westEnd - 3.2 - rand() * 1.2, end * (6.5 - k * 11 + beyond + (rand() - 0.5) * 1.4), (end > 0 ? 240 : 260) + k, lerp(0.9, 1.15, rand()), rand() * 6);
    }
  }
  for (let k = 0; k < 15; k += 1) {
    let a = lerp(-1.55, 1.55, (k + rand() * 0.8) / 15);
    // None stands on the axis: the view runs out between them to the hills.
    if (Math.abs(a) < 0.2) a = Math.sign(a || 1) * (0.2 + rand() * 0.06);
    const far = lerp(62, 92, rand());
    plant("far", Math.cos(a) * far + 8, Math.sin(a) * far, 400 + k, lerp(0.85, 1.25, rand()), rand() * 6);
  }
  if (around) {
    // The woods beyond stand all round.
    for (let k = 0; k < 9; k += 1) {
      const a = lerp(1.78, 4.5, (k + rand() * 0.8) / 9);
      const far = lerp(62, 92, rand());
      plant("far", Math.cos(a) * far - 6, Math.sin(a) * far, 430 + k, lerp(0.85, 1.25, rand()), rand() * 6);
    }
  }
  add(geometryOf(wood), M.bark, { part: partAt(1) });
  if (woodRound.count > 0) add(geometryOf(woodRound), M.bark, { part: "round" });
  if (woodFar.count > 0) add(geometryOf(woodFar), M.bark);
  // The bare twigs each spray leaves behind when its leaves fall: the same places, another picture.
  const bare = [...sprays.lime, ...sprays.great, ...sprays.maple, ...sprays.cherry].map((card) => ({ ...card }));
  const bareFar = sprays.far.map((card) => ({ ...card }));
  const indoors: Triple = [-5, 1.6, 0];
  cards(sprayCard, M.lime, sprays.lime, rand, { faces: indoors, kind: "leaf" });
  cards(farCard, M.lime, sprays.great, rand, { faces: indoors, kind: "leaf" });
  cards(sprayCard, M.maple, sprays.maple, rand, { faces: indoors, kind: "leaf" });
  cards(sprayCard, M.cherry, sprays.cherry, rand, { faces: indoors, kind: "leaf", blooms: true });
  cards(farCard, M.far, sprays.far, rand, { casts: false, faces: indoors, kind: "leaf", whole: true });
  cards(farCard, M.twigs, bare, rand, { casts: false, kind: "twigs" });
  cards(farCard, M.twigs, bareFar, rand, { casts: false, kind: "twigs", whole: true });

  // --- the beds: tulips and asters at the front, lavender, a white-flowered shrub, tall grasses at the back
  const beds: Card[] = [];
  const plumes: Card[] = [];
  for (const side of [-1, 1]) {
    const z = (off: number) => side * (bedAt(side) + off);
    for (let x = lawnIn + 0.9; x < deep - 0.8; x += 0.42) {
      beds.push({ p: [x + rand() * 0.3, 0, z(0.62 + rand() * 0.25)], d: [0, 1, 0], s: lerp(0.5, 0.7, rand()), h: lerp(0.5, 0.68, rand()), cell: rand() < 0.5 ? 2 : 3, flex: 0.4 });
      beds.push({ p: [x + rand() * 0.3, 0, z(1.05 + rand() * 0.3)], d: [0, 1, 0], s: lerp(0.75, 1.0, rand()), h: lerp(0.6, 0.8, rand()), cell: 0, flex: 0.5 });
      if (rand() < 0.62) beds.push({ p: [x + rand() * 0.3, 0, z(1.62 + rand() * 0.3)], d: [0, 1, 0], s: lerp(1.0, 1.35, rand()), h: lerp(0.9, 1.2, rand()), cell: 1, flex: 0.3 });
      // Tall grasses at the back, against the hedge: most in blade, a few in plume.
      if (rand() < 0.8) plumes.push({ p: [x + rand() * 0.3, 0, z(2.15 + rand() * 0.25)], d: [0, 1, 0], s: lerp(0.9, 1.3, rand()), h: lerp(1.0, 1.5, rand()), cell: rand() < 0.16 ? 1 : 0, flex: 0.85 });
      if (rand() < 0.5) plumes.push({ p: [x + rand() * 0.3, 0, z(1.9 + rand() * 0.4)], d: [0, 1, 0], s: lerp(0.7, 1.0, rand()), h: lerp(0.6, 0.9, rand()), cell: 0, flex: 0.8 });
    }
  }
  for (const end of ends) {
    // The bed along the hedge at an end of the house, west of the terrace before the glass wall: the same planting.
    const z = (off: number) => end * (bedAt(end) + off);
    for (let x = westEnd + 1.6; x < -0.5; x += 0.46) {
      beds.push({ p: [x + rand() * 0.3, 0, z(0.42 + rand() * 0.25)], d: [0, 1, 0], s: lerp(0.5, 0.7, rand()), h: lerp(0.5, 0.68, rand()), cell: rand() < 0.5 ? 2 : 3, flex: 0.4 });
      beds.push({ p: [x + rand() * 0.3, 0, z(0.95 + rand() * 0.3)], d: [0, 1, 0], s: lerp(0.75, 1.0, rand()), h: lerp(0.6, 0.8, rand()), cell: 0, flex: 0.5 });
      if (rand() < 0.55) beds.push({ p: [x + rand() * 0.3, 0, z(1.55 + rand() * 0.3)], d: [0, 1, 0], s: lerp(1.0, 1.35, rand()), h: lerp(0.9, 1.2, rand()), cell: 1, flex: 0.3 });
      if (rand() < 0.7) plumes.push({ p: [x + rand() * 0.3, 0, z(2.1 + rand() * 0.25)], d: [0, 1, 0], s: lerp(0.9, 1.3, rand()), h: lerp(1.0, 1.5, rand()), cell: rand() < 0.16 ? 1 : 0, flex: 0.85 });
    }
  }
  cards(tuftCard, M.flowers, beds, rand, { casts: false, thins: false });
  cards(tuftCard, M.grass, plumes, rand, { thins: false });

  // --- what falls: blossom from the cherries, leaves from every tree that sheds, snow from the sky
  const fall = (mat: THREE.Material, count: number, start: () => Triple, speed: Quad, lies: number) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.setAttribute("uv", quad.getAttribute("uv"));
    const from = new Float32Array(count * 4);
    const how = new Float32Array(count * 4);
    for (let n = 0; n < count; n += 1) {
      const p = start();
      const v = lerp(speed[0], speed[1], rand());
      from.set([p[0], p[1], p[2], rand()], n * 4);
      how.set([v, p[1] / v + lies * lerp(0.6, 1, rand()), lerp(speed[2], speed[3], rand()), rand()], n * 4);
    }
    geometry.setAttribute("aStart", new THREE.InstancedBufferAttribute(from, 4));
    geometry.setAttribute("aFall", new THREE.InstancedBufferAttribute(how, 4));
    geometry.instanceCount = count;
    const mesh = add(geometry, mat, { casts: false });
    mesh.userData.falls = true;
    mesh.userData.lives = true;
    return mesh;
  };
  const within = (list: Canopy[]) => (): Triple => {
    const crown = list[Math.floor(rand() * list.length)];
    const a = rand() * Math.PI * 2;
    const r = Math.sqrt(rand());
    return [crown.at[0] + Math.cos(a) * r * crown.r[0], crown.at[1] + (rand() - 0.6) * crown.r[1], crown.at[2] + Math.sin(a) * r * crown.r[2]];
  };
  fall(M.petals, 900, within(crowns.cherry), [0.45, 0.8, 0.035, 0.05], 14).userData.kind = "petals";
  fall(M.leaves, 700, within([...crowns.maple, ...crowns.lime, ...crowns.cherry]), [0.7, 1.3, 0.07, 0.11], 16).userData.kind = "leaves";
  fall(M.flakes, 2600, () => [lerp(-1, 46, rand()), lerp(9, 16, rand()), lerp(-halfAt(-1) - 6, halfAt(1) + 6, rand())], [0.8, 1.5, 0.025, 0.05], 0).userData.kind = "flakes";

  // --- the fountains: one tall jet towards the far end of the pool, two low ones before it
  const jetAt: Quad[] = [[25.2, 0, 2.25, 1], [18.4, 0, 0.8, 0.55], [12.6, 0, 0.8, 0.55]];
  {
    // Each jet is a white column of water and air going up, and the drops that fall away from its top.
    const count = 3400;
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.setAttribute("uv", quad.getAttribute("uv"));
    const nozzle = new Float32Array(count * 4);
    const thrown = new Float32Array(count * 4);
    for (let n = 0; n < count; n += 1) {
      const [x, z, tall] = jetAt[n < 2200 ? 0 : n < 2800 ? 1 : 2];
      const column = rand() < 0.4;
      const up = Math.sqrt(2 * 9.81 * tall) * (column ? lerp(0.93, 1.02, rand()) : lerp(0.8, 1.04, rand()));
      const a = rand() * Math.PI * 2;
      const out = (column ? rand() * 0.07 : 0.07 + Math.sqrt(rand()) * (tall > 1 ? 0.5 : 0.3)) * (tall > 1 ? 1 : 0.7);
      // A drop's own chance, and one more (in what stands before the point) for a puff of the column.
      nozzle.set([x, 0.02, z, rand() * 0.999 + (column ? 1 : 0)], n * 4);
      thrown.set([Math.cos(a) * out, up, Math.sin(a) * out, (2 * up) / 9.81], n * 4);
    }
    geometry.setAttribute("aJet", new THREE.InstancedBufferAttribute(nozzle, 4));
    geometry.setAttribute("aThrow", new THREE.InstancedBufferAttribute(thrown, 4));
    geometry.instanceCount = count;
    add(geometry, M.spray, { casts: false, order: 5 }).userData.lives = true;
  }

  let laid: Laid;
  // --- lamps (see LAMP_FRAGMENT): the path lights; a lens set in the ground under every tree, turned up
  // into its crown; two spots on the sculpture; a lamp under each fountain; lamps in the pool's long walls.
  {
    const warm: Triple = [1, 0.76, 0.5];
    const lamps: Lamp[] = [];
    const halos: number[][] = []; // where a lens is, how wide its glow is drawn, how bright, and whether it is set in the ground
    const towards = (from: Triple, to: Triple) => {
      const way = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
      const far = Math.hypot(...way) || 1;
      return way.map((v) => v / far) as Triple;
    };
    posts.forEach(([x, z], k) => {
      lamps.push({ kind: 0, at: [x, 0.555, z], aim: [0, -1, 0], reach: 5.6, colour: warm, power: 1.5, edge: 0 });
      halos.push([x, 0.555, z, 0.62, 1, 0]);
      glints.value[k]?.set(x, 0.555, z, 1);
    });
    for (let k = posts.length; k < glints.value.length; k += 1) glints.value[k].set(0, 0, 0, 0);
    const well = (x: number, z: number, to: Triple, power: number, edge: number, crown: Quad | null) => {
      const at: Triple = [x, 0.04, z];
      lamps.push({ kind: 1, at, aim: towards(at, to), reach: to[1] + (crown ? crown[3] : 0) + 4, colour: [1, 0.8, 0.56], power, edge, crown });
      block(fittings, [x - 0.09, 0, z - 0.09], [x + 0.09, 0.012, z + 0.09]);
      block(lens, [x - 0.065, 0.012, z - 0.065], [x + 0.065, 0.018, z + 0.065]);
      halos.push([x, 0.03, z, 0.5, 0.55, 1]);
    };
    for (const tree of stands) {
      const [cx, cy, cz] = tree.crown;
      const inward = -Math.sign(tree.z || 1);
      if (tree.kind === "cherry" || tree.kind === "maple") {
        // Two to a tree, one on either side of its trunk: the crown is lit all round.
        for (const side of [-1, 1]) well(tree.x + side * 1.0, tree.z + inward * 0.35, [cx, cy, cz], tree.kind === "cherry" ? 20 : 15, 0.7, tree.crown);
      } else if (tree.kind === "lime") {
        well(tree.x, tree.z + inward * 1.5, [cx, cy, cz], 44, 0.72, tree.crown);
      } else {
        well(tree.x - 1.8, tree.z, [cx, cy, cz], 60, 0.8, tree.crown);
      }
    }
    // The tall yews at the far end, each lit up its own length.
    for (const [x, z] of spires) well(x - 0.95, z, [x - 0.3, 6, z], 9, 0.86, null);
    // The sculpture: two narrow spots on the ground before its plinth.
    for (const side of [-1, 1]) {
      const at: Triple = [plinth[0] - 2.6, 0.14, plinth[1] + side * 1.5];
      lamps.push({ kind: 1, at, aim: towards(at, [plinth[0], 2.9, plinth[1]]), reach: 9, colour: [1, 0.84, 0.62], power: 22, edge: 0.93 });
      block(fittings, [at[0] - 0.06, 0, at[2] - 0.06], [at[0] + 0.06, 0.14, at[2] + 0.06]);
    }
    // Under each fountain a lamp in the water, turned straight up: a jet is a column of white light.
    for (const [x, z, tall] of jetAt) lamps.push({ kind: 1, at: [x, -0.15, z], aim: [0, 1, 0], reach: tall * 2 + 3.5, colour: [0.8, 0.93, 1], power: tall > 1 ? 3.6 : 1.4, edge: 0.8 });
    // What stands in a lamp's light and throws a shadow: first what stands before the house (the room's
    // own light is asked about those only), then the clipped box and yew, the hedges and the plinth.
    const blocks: Block[] = [];
    for (const [x, z] of planters) blocks.push({ kind: 0, low: [x - 0.5, 0, z - 0.5], high: [x + 0.5, 0.72, z + 0.5] });
    for (const [x, y, z, r] of balls) if (y > 0) blocks.push({ kind: 1, low: [x, y + r - 0.04, z], high: [r, 0, 0] });
    const near = blocks.length;
    for (const [x, y, z, r] of balls) if (y === 0) blocks.push({ kind: 1, low: [x, r - 0.04, z], high: [r, 0, 0] });
    for (const [x, z] of cones) for (const [y, r] of [[0.55, 0.62], [1.15, 0.46], [1.7, 0.3], [2.15, 0.16]]) blocks.push({ kind: 1, low: [x, y, z], high: [r, 0, 0] });
    for (const side of [-1, 1]) {
      const [half, bedIn, hedgeIn] = [halfAt(side), bedAt(side), hedgeAt(side)];
      const z0 = side < 0 ? -half : hedgeIn;
      blocks.push({ kind: 0, low: [0.3, 0, z0], high: [deep + 1.2, 2.7, z0 + 1.1] });
      const b0 = side < 0 ? -half : 8.2;
      blocks.push({ kind: 0, low: [deep, 0, b0], high: [deep + 1.2, 3.0, b0 + (half - 8.2)] });
      const e0 = side < 0 ? -bedIn - 0.42 : bedIn;
      blocks.push({ kind: 0, low: [lawnIn + 0.4, 0, e0], high: [deep - 0.6, 0.45, e0 + 0.42] });
    }
    blocks.push({ kind: 0, low: [plinth[0] - 0.8, 0, plinth[1] - 0.8], high: [plinth[0] + 0.8, 1.0, plinth[1] + 0.8] });
    laid = { lamps, blocks, near, pool: [poolX[0], poolX[1], poolZ, 5], jets: jetAt.map(([x, z, , strength]) => [x, z, strength]) };
    add(geometryOf(lens), M.lens, { casts: false });
    add(geometryOf(fittings), M.dark, { casts: false });
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.setAttribute("uv", quad.getAttribute("uv"));
    geometry.setAttribute("aGlow", new THREE.InstancedBufferAttribute(new Float32Array(halos.flatMap((halo) => halo.slice(0, 4))), 4));
    geometry.setAttribute("aShine", new THREE.InstancedBufferAttribute(new Float32Array(halos.flatMap((halo) => [halo[4], halo[5], 0, 0])), 4));
    geometry.instanceCount = halos.length;
    add(geometry, M.halo, { casts: false, order: 6 }).userData.kind = "lamps";
  }
  const glow = (mat: THREE.Material, spots: number[][]) => {
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.setAttribute("uv", quad.getAttribute("uv"));
    geometry.setAttribute("aGlow", new THREE.InstancedBufferAttribute(new Float32Array(spots.flat()), 4));
    geometry.instanceCount = spots.length;
    return add(geometry, mat, { casts: false, order: 6 });
  };
  const fireflies = glow(M.fireflies, Array.from({ length: 70 }, () => [lerp(6, 32, rand()), lerp(0.4, 1.7, rand()), beside((side) => lerp(lawnIn + 0.5, bedAt(side) + 2, rand())), rand()]));
  fireflies.userData.kind = "fireflies";
  fireflies.userData.lives = true;

  // --- butterflies: about the box in the planters, over the lawns' edges and along the flower beds
  {
    const homes: Triple[] = [];
    for (const [x, z] of planters) for (let k = 0; k < 2; k += 1) homes.push([x + (rand() - 0.5) * 1.2, 1.5 + rand() * 0.5, z + (rand() - 0.5) * 1.2]);
    for (let k = 0; k < 6; k += 1) homes.push([lerp(6, 14, rand()), 0.7 + rand() * 0.6, beside((side) => lerp(lawnIn + 0.8, bedAt(side) - 0.5, rand()))]);
    for (let k = 0; k < 8; k += 1) homes.push([lerp(7, 30, rand()), 0.8 + rand() * 0.5, beside((side) => bedAt(side) + 0.6 + rand() * 1.2)]);
    const coats = [[0.92, 0.9, 0.8], [0.95, 0.82, 0.25], [0.85, 0.42, 0.1], [0.55, 0.62, 0.9], [0.93, 0.93, 0.9]];
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.setAttribute("uv", quad.getAttribute("uv"));
    geometry.setAttribute("aHome", new THREE.InstancedBufferAttribute(new Float32Array(homes.flatMap((home) => [...home, rand()])), 4));
    geometry.setAttribute("aWings", new THREE.InstancedBufferAttribute(new Float32Array(homes.flatMap(() => coats[Math.floor(rand() * coats.length)])), 3));
    geometry.instanceCount = homes.length;
    const mesh = add(geometry, M.flutter, { casts: false });
    mesh.userData.kind = "flutter";
    mesh.userData.lives = true;
  }

  // --- where birds land: the pool's rim, the lawns, the terrace, the plinth, the hedge tops
  const perch = (x: number, y: number, z: number, kind: PerchKind, roam = 0, ground = true) => perches.push({ x, y, z, ground, roam, kind });
  for (let k = 0; k < 6; k += 1) perch(lerp(poolX[0], poolX[1], rand()), 0.05, (rand() < 0.5 ? -1 : 1) * (poolZ + 0.16), "rim");
  for (let k = 0; k < 12; k += 1) perch(lerp(6, 30, rand()), 0, beside((side) => lerp(lawnIn + 1.4, bedAt(side) - 1.7, rand())), "lawn", 1.2);
  for (let k = 0; k < 7; k += 1) perch(lerp(1.6, 4.3, rand()), 0, lerp(-length / 2 + 0.9, length / 2 - 0.9, rand()) * (k % 2 ? 1 : 0.45), "terrace", 0.75);
  perch(plinth[0] - 0.4, 0.96, plinth[1] + 0.5, "top");
  for (let k = 0; k < 6; k += 1) perch(lerp(4, deep, rand()), 2.72, beside((side) => hedgeAt(side) + 0.55), "hedge", 0, false);
  for (const [x, z] of planters) perch(x + 0.42, 0.73, z + 0.3, "top");
  const birds = createBirds({ materials: { song: M.bird, swallow: M.swallow, shade: M.birdShade }, perches, pool: { x0: poolX[0], x1: poolX[1], z: poolZ }, crowns: roofs, rand });
  return { laid, jetAt, birds };
}
