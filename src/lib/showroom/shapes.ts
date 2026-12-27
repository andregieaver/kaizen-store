// The shapes a room is built from: sheets that keep a repeating surface's scale, faces gathered into one shape so many small things
// are drawn in one go, a frame's mitred bars, the bands round a work, a bench's seat and a wall with a doorway cut in it.

import * as THREE from "three";

import type { Ring } from "./frame-rings";
import type { HangingPlan } from "./hanging";
import { GASKET_SHADE, openingIn, panesAlong, PROUD, REVEAL, ROOFS, WELL_DEEP } from "./options";
import type { BandSide, Box, Disposable, Gatherer, Pair, RoofKey, Triple } from "./options";

/**
 * The makers of one room's shapes. `keep` is handed every shape made, so the next build can throw the last one's away. `placed` is the
 * place of the work being hung: the room sets it, and `at()`, `frameBars()` and `band()` count from it. `local`, `spot`, `turn` and `size`
 * are the one set of scratch values the room and these makers both write a place with.
 */
export function shapeTools(keep: <T extends Disposable>(thing: T) => T) {
  // A flat sheet whose first coordinates count metres (so a repeating surface keeps its scale) and whose
  // second run 0 to 1 across the whole sheet (for its shading).
  function sheet(width: number, height: number) {
    const made = keep(new THREE.PlaneGeometry(width, height));
    const uv = made.attributes.uv;
    made.setAttribute("uv1", new THREE.BufferAttribute(uv.array.slice(), 2));
    for (let i = 0; i < uv.count; i += 1) uv.setXY(i, uv.getX(i) * width, uv.getY(i) * height);
    return made;
  }

  // A stretch of such a sheet, from so far along it to so far: it keeps its pattern and its shading where
  // the whole sheet has them.
  function stretch(width: number, height: number, from: number, to: number) {
    const made = keep(new THREE.PlaneGeometry(to - from, height));
    made.translate((from + to - width) / 2, 0, 0);
    const { position } = made.attributes;
    const uv = made.attributes.uv;
    const uv1 = new THREE.BufferAttribute(new Float32Array(uv.count * 2), 2);
    for (let i = 0; i < uv.count; i += 1) {
      const along = position.getX(i) + width / 2;
      const up = position.getY(i) + height / 2;
      uv.setXY(i, along, up);
      uv1.setXY(i, along / width, up / height);
    }
    made.setAttribute("uv1", uv1);
    return made;
  }

  // The same sheet with a strip off both ends: what is left keeps its pattern where it was.
  function trimmed(width: number, height: number, off: number) {
    const made = sheet(width, height);
    const { position, uv, uv1 } = made.attributes;
    for (let i = 0; i < position.count; i += 1) {
      const end = Math.sign(position.getX(i));
      position.setX(i, position.getX(i) - end * off);
      uv.setX(i, uv.getX(i) - end * off);
      uv1.setX(i, uv1.getX(i) - (end * off) / width);
    }
    return made;
  }

  const placed = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const whole = new THREE.Matrix4();
  const spot = new THREE.Vector3();
  const turn = new THREE.Quaternion();
  const size = new THREE.Vector3();
  const noTurn = new THREE.Quaternion();
  const painted = new THREE.Color();
  const quarterRound = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2);

  // The place of something that belongs to a work: given in the work's own left-right, up-down, off-the-wall.
  function at(x: number, y: number, z: number, sx: number, sy: number, sz: number, rotation = noTurn) {
    local.compose(spot.set(x, y, z), rotation, size.set(sx, sy, sz));
    return whole.multiplyMatrices(placed, local);
  }

  function instanced<G extends THREE.BufferGeometry, M extends THREE.Material>(shape: G, material: M, count: number) {
    const made = keep(new THREE.InstancedMesh(shape, material, Math.max(1, count)));
    made.count = count;
    made.frustumCulled = false;
    return made;
  }

  // Flat four-cornered faces gathered into one shape, so that many small things are drawn in one go. A face
  // is handed its corners in order round it, in the coordinates `matrix` places, and a hint of the way it
  // faces: whichever way its corners run, it is made to face that way. `extras` names what else each corner
  // carries and how many numbers that is.
  const unmoved = new THREE.Matrix4();
  function gathered(extras: Record<string, number> = {}): Gatherer {
    const lists: Record<string, number[]> = { position: [], normal: [], uv: [] };
    for (const name of Object.keys(extras)) lists[name] = [];
    const index: number[] = [];
    const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const one = new THREE.Vector3();
    const other = new THREE.Vector3();
    const hinted = new THREE.Vector3();
    const turning = new THREE.Matrix3();
    return {
      face(corners, hint, matrix, uv = null, values = {}) {
        corners.forEach((corner, n) => p[n].set(corner[0], corner[1], corner[2]).applyMatrix4(matrix));
        const facing = one.subVectors(p[1], p[0]).cross(other.subVectors(p[3], p[0])).normalize();
        hinted.set(hint[0], hint[1], hint[2]).applyMatrix3(turning.setFromMatrix4(matrix));
        const flip = facing.dot(hinted) < 0;
        if (flip) facing.negate();
        const first = lists.position.length / 3;
        for (let n = 0; n < 4; n += 1) {
          lists.position.push(p[n].x, p[n].y, p[n].z);
          lists.normal.push(facing.x, facing.y, facing.z);
          lists.uv.push(uv ? uv[n][0] : 0, uv ? uv[n][1] : 0);
          for (const name of Object.keys(extras)) lists[name].push(...[values[name][n]].flat());
        }
        if (flip) index.push(first, first + 2, first + 1, first, first + 3, first + 2);
        else index.push(first, first + 1, first + 2, first, first + 2, first + 3);
      },
      shape() {
        const made = keep(new THREE.BufferGeometry());
        made.setAttribute("position", new THREE.Float32BufferAttribute(lists.position, 3));
        made.setAttribute("normal", new THREE.Float32BufferAttribute(lists.normal, 3));
        made.setAttribute("uv", new THREE.Float32BufferAttribute(lists.uv, 2));
        for (const [name, numbers] of Object.entries(extras)) made.setAttribute(name, new THREE.Float32BufferAttribute(lists[name], numbers));
        made.setIndex(index);
        return made;
      },
    };
  }

  // The four bars of one frame, cut on the mitre, in the work's own left-right, up-down, off-the-wall. A
  // bar's section runs from the wall up its outer side, over a small bevel, across its face, over a second
  // bevel and down to the work, so each of the five faces catches the light in its own way. The grain runs
  // the length of each bar and turns the corner with it. Each corner also carries how far it is from the
  // two mitre cuts at the bar's ends (for the hairline there) and how much of the spot's light its face
  // takes, counted from what the front of the frame takes; and the bar's own colour, how rough it is and how
  // dark that hairline is.
  const BARS = [
    { tx: 1, ty: 0, ox: 0, oy: 1 }, // along the top, left to right
    { tx: -1, ty: 0, ox: 0, oy: -1 }, // along the foot
    { tx: 0, ty: 1, ox: -1, oy: 0 }, // up the left
    { tx: 0, ty: -1, ox: 1, oy: 0 }, // down the right
  ];
  function frameBars(into: Gatherer, w: number, h: number, ring: Ring, sunk: number, toLamp: THREE.Vector3, seed: number) {
    const [b, d] = [ring.bar, ring.depth];
    const finish = [ring.rough, ring.joint], { r, g, b: blue } = typeof ring.colour === "string" ? painted.set(ring.colour) : painted.setRGB(...ring.colour);
    const colour = [r, g, blue];
    const c = Math.min(0.003, b * 0.16);
    const section: Pair[] = [[0, 0], [0, d - c], [c, d], [b - c, d], [b, d - c], [b, sunk - 0.002]];
    const front = Math.max(0.05, toLamp.z);
    BARS.forEach((bar, n) => {
      const length = bar.tx !== 0 ? w : h;
      const half = bar.tx !== 0 ? h / 2 : w / 2;
      const shift = ((seed * 4 + n) * 0.3719) % 1;
      const corner = (s: number, u: number, z: number): Triple => [bar.tx * s + bar.ox * (half - u), bar.ty * s + bar.oy * (half - u), z];
      let round = 0; // how far round the section this face starts
      for (let k = 0; k < section.length - 1; k += 1) {
        const [u0, z0] = section[k];
        const [u1, z1] = section[k + 1];
        const wide = Math.hypot(u1 - u0, z1 - z0);
        const reach0 = length / 2 - u0;
        const reach1 = length / 2 - u1;
        const out = (z1 - z0) / wide;
        const facing: Triple = [bar.ox * out, bar.oy * out, (u1 - u0) / wide];
        const lit = Math.max(0.15, (facing[1] * toLamp.y + facing[2] * toLamp.z) / front);
        const v0 = 0.04 + round / 0.11;
        const v1 = 0.04 + (round + wide) / 0.11;
        into.face(
          [corner(-reach0, u0, z0), corner(reach0, u0, z0), corner(reach1, u1, z1), corner(-reach1, u1, z1)],
          facing,
          placed,
          [[shift + u0 / 0.6, v0], [shift + (length - u0) / 0.6, v0], [shift + (length - u1) / 0.6, v1], [shift + u1 / 0.6, v1]],
          {
            aMitre: [[0, reach0 * Math.SQRT2], [reach0 * Math.SQRT2, 0], [reach1 * Math.SQRT2, 0], [0, reach1 * Math.SQRT2]],
            aLit: [lit, lit, lit, lit],
            aFinish: [finish, finish, finish, finish],
            color: [colour, colour, colour, colour],
          },
        );
        round += wide;
      }
    });
  }

  // A flat band between two rectangles, one inside the other, in the same coordinates: four faces, each
  // with a shade of its own at its outer and at its inner edge. The rectangles may lie at different depths.
  // `upright`: the two are the same rectangle at two depths, so the band is the four sides of a block that
  // stands on the wall, each looking away from its middle.
  function band(into: Gatherer, outer: Box, inner: Box, shades: Record<BandSide, Pair>, upright = false) {
    const faces: [BandSide, Triple[], Triple][] = [
      ["top", [[outer.l, outer.t, outer.z], [outer.r, outer.t, outer.z], [inner.r, inner.t, inner.z], [inner.l, inner.t, inner.z]], [0, 1, 0]],
      ["foot", [[outer.r, outer.b, outer.z], [outer.l, outer.b, outer.z], [inner.l, inner.b, inner.z], [inner.r, inner.b, inner.z]], [0, -1, 0]],
      ["side", [[outer.l, outer.b, outer.z], [outer.l, outer.t, outer.z], [inner.l, inner.t, inner.z], [inner.l, inner.b, inner.z]], [-1, 0, 0]],
      ["side", [[outer.r, outer.t, outer.z], [outer.r, outer.b, outer.z], [inner.r, inner.b, inner.z], [inner.r, inner.t, inner.z]], [1, 0, 0]],
    ];
    for (const [name, corners, away] of faces) {
      const [out, inn] = shades[name];
      into.face(corners, upright ? away : [0, 0, 1], placed, null, { color: [[out, out, out], [out, out, out], [inn, inn, inn], [inn, inn, inn]] });
    }
  }

  // A canvas on its stretcher, a work `w` by `h` metres standing `deep` off the wall: its face one unit square
  // (the work's own size stretches it) and its four sides, which carry the picture on round the edge, each a
  // strip of it as wide as the stretcher is deep, turned over.
  function stretched(w: number, h: number, deep: number) {
    const into = gathered();
    const u = deep / w;
    const v = deep / h;
    into.face([[-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0]], [0, 0, 1], unmoved, [[0, 0], [1, 0], [1, 1], [0, 1]]);
    into.face([[-0.5, 0.5, 0], [0.5, 0.5, 0], [0.5, 0.5, -deep], [-0.5, 0.5, -deep]], [0, 1, 0], unmoved, [[0, 1], [1, 1], [1, 1 - v], [0, 1 - v]]);
    into.face([[0.5, -0.5, 0], [-0.5, -0.5, 0], [-0.5, -0.5, -deep], [0.5, -0.5, -deep]], [0, -1, 0], unmoved, [[1, 0], [0, 0], [0, v], [1, v]]);
    into.face([[0.5, -0.5, 0], [0.5, -0.5, -deep], [0.5, 0.5, -deep], [0.5, 0.5, 0]], [1, 0, 0], unmoved, [[1, 0], [1 - u, 0], [1 - u, 1], [1, 1]]);
    into.face([[-0.5, -0.5, -deep], [-0.5, -0.5, 0], [-0.5, 0.5, 0], [-0.5, 0.5, -deep]], [-1, 0, 0], unmoved, [[u, 0], [0, 0], [0, 1], [u, 1]]);
    return into.shape();
  }

  // The seat of a bench: a slab with its upper edges planed off, the grain running its length.
  function seatShape(wx: number, wy: number, wz: number, c: number) {
    const into = gathered();
    const hx = wx / 2;
    const hy = wy / 2;
    const hz = wz / 2;
    const a = hx - c;
    const e = hz - c;
    const y1 = hy - c;
    const u = (z: number) => (z + hz) / wz;
    const v = (x: number) => (x + hx) / wx;
    const flat = (corners: Triple[], hint: Triple, uv: Pair[]) => into.face(corners, hint, unmoved, uv);
    flat([[-a, hy, e], [a, hy, e], [a, hy, -e], [-a, hy, -e]], [0, 1, 0], [[u(e), v(-a)], [u(e), v(a)], [u(-e), v(a)], [u(-e), v(-a)]]);
    flat([[-hx, -hy, hz], [hx, -hy, hz], [hx, -hy, -hz], [-hx, -hy, -hz]], [0, -1, 0], [[u(hz), v(-hx)], [u(hz), v(hx)], [u(-hz), v(hx)], [u(-hz), v(-hx)]]);
    for (const s of [-1, 1]) {
      // A long side and the bevel over it.
      flat([[s * hx, -hy, hz], [s * hx, -hy, -hz], [s * hx, y1, -hz], [s * hx, y1, hz]], [s, 0, 0], [[u(hz), 0.03], [u(-hz), 0.03], [u(-hz), 0.12], [u(hz), 0.12]]);
      flat([[s * hx, y1, hz], [s * hx, y1, -hz], [s * a, hy, -e], [s * a, hy, e]], [s, 1, 0], [[u(hz), v(s * hx)], [u(-hz), v(s * hx)], [u(-e), v(s * a)], [u(e), v(s * a)]]);
      // An end, where the grain is cut across, and the bevel over it.
      flat([[-hx, -hy, s * hz], [hx, -hy, s * hz], [hx, y1, s * hz], [-hx, y1, s * hz]], [0, 0, s], [[0.5, v(-hx)], [0.5, v(hx)], [0.53, v(hx)], [0.53, v(-hx)]]);
      flat([[-hx, y1, s * hz], [hx, y1, s * hz], [a, hy, s * e], [-a, hy, s * e]], [0, 1, s], [[u(s * hz), v(-hx)], [u(s * hz), v(hx)], [u(s * e), v(a)], [u(s * e), v(-a)]]);
    }
    return into.shape();
  }

  // A wall with a doorway in it: one flat sheet cut to an upside-down U. Its eight corners are the only
  // points it has, so every edge it shares with a neighbour (the next wall, the ceiling, the passage's
  // lining) runs corner to corner on both sides. A point part-way along a neighbour's edge would leave a
  // hairline gap there for the dark behind to show through. Its coordinates count as a sheet's do.
  function doorway(width: number, height: number, left: number, right: number, top: number) {
    const corners: Pair[] = [[0, 0], [left, 0], [left, top], [right, top], [right, 0], [width, 0], [width, height], [0, height]];
    const made = keep(new THREE.BufferGeometry());
    made.setAttribute("position", new THREE.Float32BufferAttribute(corners.flatMap(([x, y]) => [x - width / 2, y - height / 2, 0]), 3));
    made.setAttribute("normal", new THREE.Float32BufferAttribute(corners.flatMap(() => [0, 0, 1]), 3));
    made.setAttribute("uv", new THREE.Float32BufferAttribute(corners.flat(), 2));
    made.setAttribute("uv1", new THREE.Float32BufferAttribute(corners.flatMap(([x, y]) => [x / width, y / height]), 2));
    made.setIndex([0, 1, 2, 0, 2, 7, 2, 3, 6, 2, 6, 7, 4, 5, 6, 4, 6, 3]);
    return made;
  }

  // Every room's ceiling in one shape: the slab round the skylight's opening and, as part of it, the four
  // plastered sides of the well that goes up to the glass. Made as one they share their corners, so no
  // hairline shows where a side meets the slab. Each corner says where it lies on the ceiling's shading
  // picture and, on a side, how far up the well it is and how far from the well's two nearest corners.
  function ceilings(rooms: HangingPlan["rooms"], first: HangingPlan["rooms"][number], roof: RoofKey) {
    const slab = gathered({ uv1: 2, aWell: 3 });
    const panes = gathered();
    const barList: number[][] = []; // the glazing bars' parts, each a box: where its middle is, how big it is and how dark
    const paneCount = panesAlong(first.z, roof);
    const onSlab: Triple[] = [[-1, 0, 0], [-1, 0, 0], [-1, 0, 0], [-1, 0, 0]];
    for (const room of rooms) {
      const [a, b] = openingIn(room);
      const glassAt = room.h + WELL_DEEP;
      const point = (x: number, z: number, y = room.h): Triple => [room.cx + x, y, room.cz + z];
      const shadeAt = ([x, z]: Pair): Pair => [x / room.x + 0.5, z / room.z + 0.5];
      const outline: Pair[] = [[-room.x / 2, -room.z / 2], [room.x / 2, -room.z / 2], [room.x / 2, room.z / 2], [-room.x / 2, room.z / 2]];
      const opening: Pair[] = [[-a, -b], [a, -b], [a, b], [-a, b]];
      for (let n = 0; n < 4; n += 1) {
        const m = (n + 1) % 4;
        // The slab from one edge of the room in to the same edge of the opening.
        const piece = [outline[n], outline[m], opening[m], opening[n]];
        // Its plaster is laid out in metres, as a wall's is.
        slab.face(piece.map(([x, z]) => point(x, z)), [0, -1, 0], unmoved, piece.map(([x, z]) => [room.cx + x, room.cz + z]), { uv1: piece.map(shadeAt), aWell: onSlab });
        // The side of the well over that edge. It goes a finger's width past the glass, which lies on it.
        const long = Math.hypot(opening[m][0] - opening[n][0], opening[m][1] - opening[n][1]);
        const high = (WELL_DEEP + 0.01) / WELL_DEEP;
        slab.face(
          [point(...opening[n]), point(...opening[m]), point(...opening[m], glassAt + 0.01), point(...opening[n], glassAt + 0.01)],
          [-Math.sign(opening[n][0] + opening[m][0]), 0, -Math.sign(opening[n][1] + opening[m][1])],
          unmoved,
          [[0, 0], [long, 0], [long, WELL_DEEP + 0.01], [0, WELL_DEEP + 0.01]],
          { uv1: [opening[n], opening[m], opening[m], opening[n]].map(shadeAt), aWell: [[0, 0, long], [0, long, 0], [high, long, 0], [high, 0, long]] },
        );
      }
      const lap = 0.03;
      panes.face([point(-a - lap, -b - lap, glassAt), point(a + lap, -b - lap, glassAt), point(a + lap, b + lap, glassAt), point(-a - lap, b + lap, glassAt)], [0, -1, 0], unmoved);
      // The glazing (ROOFS): a frame in the corner between the well and the glass, a bar between every two
      // panes and, where they lie two side by side, a slimmer one down the middle. A bar is a T, the gasket
      // against the glass, the flange under it and the stem that hangs from that, or a plain one without a
      // flange. `along` is 1 for a bar that runs the room's depth.
      const barTop = glassAt + 0.004;
      const { stem, deep, slim, flange, plate, gasket, rubber, edge, lip: seen, across: beside } = ROOFS[roof];
      const bar = (x: number, z: number, long: number, along: number, hangs: number, wide = stem, lip = flange, seal = gasket) => {
        const part = (across: number, high: number, top: number, shade: number) =>
          barList.push([room.cx + x, top - high / 2, room.cz + z, along ? across : long, high, along ? long : across, shade]);
        part(seal, rubber, barTop, GASKET_SHADE);
        if (plate > 0) part(lip, plate, barTop - rubber, 1);
        part(wide, hangs - rubber - plate, barTop - rubber - plate, 1);
      };
      // The frame's stem lies against the plaster; its gasket shows on the side of the glass only.
      for (const side of [-1, 1]) {
        bar(side * (a - edge / 2), 0, 2 * b + 0.02, 1, deep, edge, edge + 0.006, edge + 2 * seen);
        bar(0, side * (b - edge / 2), 2 * a + 0.02, 0, deep, edge, edge + 0.006, edge + 2 * seen);
      }
      if (beside > 1) bar(0, 0, 2 * b, 1, slim);
      for (let k = 1; k < paneCount; k += 1) bar(0, -b + (k * 2 * b) / paneCount, 2 * a, 0, deep);
    }
    const slabShape = slab.shape();
    // A side of a well is lit as the ceiling is, from the room below, and then by how far up it is: for
    // the room's light it is told that it faces down as the ceiling does.
    const facing = slabShape.attributes.normal;
    for (let i = 0; i < facing.count; i += 1) facing.setXYZ(i, 0, -1, 0);
    const panesShape = panes.shape();
    return { slabShape, panesShape, barList };
  }

  // A wall is thick: in each doorway its plaster is seen on both sides and overhead before the lining
  // starts, a hair proud of it, darker the deeper in.
  function doorwayPlaster(passage: NonNullable<HangingPlan["passage"]>) {
    const plaster = gathered({ color: 3 });
    const jamb = passage.x / 2 - PROUD;
    const head = passage.h - PROUD;
    const shaded = (out: number, inn: number) => ({ color: [[out, out, out], [inn, inn, inn], [inn, inn, inn], [out, out, out]] });
    for (const [mouth, inward] of [[passage.south, -1], [passage.north, 1]]) {
      const deep = mouth + inward * REVEAL;
      for (const x of [-jamb, jamb]) {
        plaster.face([[x, 0, mouth], [x, 0, deep], [x, head, deep], [x, head, mouth]], [-Math.sign(x), 0, 0], unmoved, [[mouth, 0], [deep, 0], [deep, head], [mouth, head]], shaded(0.78, 0.46));
      }
      plaster.face(
        [[-jamb, head, mouth], [-jamb, head, deep], [jamb, head, deep], [jamb, head, mouth]],
        [0, -1, 0],
        unmoved,
        [[-jamb, mouth], [-jamb, deep], [jamb, deep], [jamb, mouth]],
        shaded(0.7, 0.4),
      );
      // Where the plaster stops it shows its edge, a hair wide, before the lining goes on.
      const edge = { color: [[0.42, 0.42, 0.42], [0.42, 0.42, 0.42], [0.42, 0.42, 0.42], [0.42, 0.42, 0.42]] };
      for (const x of [-1, 1]) {
        plaster.face([[x * jamb, 0, deep], [(x * passage.x) / 2, 0, deep], [(x * passage.x) / 2, passage.h, deep], [x * jamb, passage.h, deep]], [0, 0, inward], unmoved, null, edge);
      }
      plaster.face([[-jamb, head, deep], [jamb, head, deep], [jamb, passage.h, deep], [-jamb, passage.h, deep]], [0, 0, inward], unmoved, null, edge);
    }
    const plasterShape = plaster.shape();
    return plasterShape;
  }

  // A passage painted as the rooms are: their plaster goes on from mouth to mouth. All its light comes in by the two, so it is darkest in its middle, and a
  // little darker along its four long edges. Its sides and its ceiling apart, for each has a colour of its own.
  function paintedPassage(passage: NonNullable<HangingPlan["passage"]>) {
    const [sides, lid] = [gathered({ color: 3 }), gathered({ color: 3 })];
    const [jamb, head, middle] = [passage.x / 2 - PROUD, passage.h - PROUD, (passage.south + passage.north) / 2];
    const near = [0, 0.15, 0.4, 0.8].map((deep) => passage.south - deep);
    const along = [...near, middle, ...near.map((z) => 2 * middle - z).reverse()];
    // One strip from mouth to mouth, between two of its long lines, each told as a place across it and how light it is there.
    const strip = (into: Gatherer, hint: Triple, at: (across: number, z: number) => Triple, [a, one]: Pair, [b, other]: Pair) => {
      const shade = (z: number, share: number) => [0, 0, 0].fill(share * (0.52 + 0.28 * Math.exp(-Math.min(passage.south - z, z - passage.north) / 0.6)));
      for (let k = 1; k < along.length; k += 1) {
        const [z0, z1] = [along[k - 1], along[k]];
        into.face([at(a, z0), at(a, z1), at(b, z1), at(b, z0)], hint, unmoved, [[z0, a], [z1, a], [z1, b], [z0, b]], { color: [shade(z0, one), shade(z1, one), shade(z1, other), shade(z0, other)] });
      }
    };
    const rows = (into: Gatherer, hint: Triple, at: (across: number, z: number) => Triple, lines: Pair[]) => lines.slice(1).forEach((line, k) => strip(into, hint, at, lines[k], line));
    for (const side of [-1, 1]) rows(sides, [-side, 0, 0], (y, z) => [side * jamb, y, z], [[0, 0.86], [0.3, 1], [head - 0.3, 1], [head, 0.88]]);
    rows(lid, [0, -1, 0], (x, z) => [x, head, z], [[-jamb, 0.86], [0.3 - jamb, 0.94], [jamb - 0.3, 0.94], [jamb, 0.86]]);
    return { sides: sides.shape(), lid: lid.shape() };
  }

  return { sheet, stretch, trimmed, placed, local, spot, turn, size, noTurn, quarterRound, at, instanced, gathered, stretched, frameBars, band, seatShape, doorway, ceilings, doorwayPlaster, paintedPassage };
}
