// Builds the room from its hanging plan: the walls, floor and ceilings with the glass in them, the window wall
// and the corner windows with their blinds, the passage and the benches; then the works on the walls, each with
// its frame, mount, lamp, shadow and plaque. Everything is made of what `room-base.ts` holds and of the shapes
// `shapes.ts` cuts; `room.ts` calls these two each time the room is built again and keeps what they give back.

import * as THREE from "three";
import { BARE, benchesOf, builtStretch, freeOnRail, matWidth, onRail, wallSegments, wallsOf } from "./hanging";
import type { Frame, HangingPlan, Work } from "./hanging";
import { BLIND, cardPlace, CORNER_BLIND, FRAME_SINK, HEAD_BACK, HEAD_RADIUS, MOUNT_CARD, panesAlong, PASSAGE_PICTURE, PHOTO_BENCHES, PLAQUE, plaquePlace, PROUD, RAIL_HIGH, RAIL_OFFSET, RAIL_WIDE, REVEAL, ROOFS, WELL_DEEP, whiteMetal, WINDOW } from "./options";
import type { Disposable, Picture, RoomBench, RoomSetup, RoomWork } from "./options";
import { shapeTools } from "./shapes";
import * as paint from "./textures";
import type { WallSkylight } from "./textures";
import type { RoomBase } from "./room-base";

/**
 * Where a row of blinds hangs in one build of the room: its line, the first slat, the ends of the row, how far apart the slats hang,
 * their top, and each slat's own twist. The second room's row is the first room's seen in a mirror across the middle of the passage
 * (`turn` -1), and is told as the first room's would be: a place `z` along it really is at `across - z`.
 */
export interface BlindRow { x: number; z: number; z0: number; z1: number; pitch: number; top: number; own: number[]; turn: 1 | -1; across: number }
/** What the sun through the roof needs to know of the rooms as they are built: whether any glass looks on the garden, where the passage runs, and the benches' seats. */
export interface RoofBuilt { glazed: boolean; north: number | null; south: number | null; seats: number[][] }
/**
 * What the two builders are handed: all the room is made of, the makers of its shapes, and from the room itself
 * how a thing made for one build is kept to be thrown away at the next, the size of the picture, what the room
 * was opened with, a work's picture, and two things to tell it (the roof as it is built now, and that the
 * lacquer's picture of the passage must be taken again).
 */
export type Building = RoomBase & ReturnType<typeof shapeTools> & {
  keep: <T extends Disposable>(thing: T) => T;
  view: { w: number; h: number };
  setup: RoomSetup;
  pictureOf: (work: RoomWork) => Picture;
  roofIs: (built: RoofBuilt) => void;
  retakePassage: () => void;
  /** Which benches stand in it. Where the photoreal look is to take over they are that look's own (`bench.ts`), or none (`PHOTO_BENCHES`): nobody is to see one change into another. */
  seats: "planks" | "cushions" | "none";
};
export const seatsFor = (light: boolean): Building["seats"] => (!light ? "planks" : PHOTO_BENCHES ? "cushions" : "none");
/** How light the rails, the lamps and the bars in the roof are beside black metal. Where the photoreal look is to take over they are white from the start if it paints them so: nothing changes its paint before a visitor's eyes. */
const fittedShade = ({ seats, options }: Building): number => (seats !== "planks" && whiteMetal(options) ? 8.4 : 1);
/** What is made once and kept from one build to the next: the passage's slats, and the picture its lacquer mirrors with the eye that takes it. */
export interface ShellKept { slatMap: THREE.CanvasTexture | null; passagePicture: THREE.WebGLCubeRenderTarget | null; pictureCamera: THREE.CubeCamera | null }

// How far from the corner a corner window's row of blinds runs: a little past its pane's far jamb.
const rowEnd = (wide: number) => wide + CORNER_BLIND.past;
// A row from so far to so far from the corner: a whole number of slats evenly spread, as a window wall's row is.
function rowSpan(from: number, to: number) {
  const count = Math.max(2, Math.round((to - from) / BLIND.apart));
  return { from, pitch: (to - from) / count, count };
}

/** Builds the rooms themselves. Gives back the benches, where the blinds hang (a row for each window wall), the floor, what lies over the ceiling, and what is kept for the next build. */
export function buildShell(kit: Building, plan: HangingPlan, kept: ShellKept) {
  const { aroundBox, aroundGlass, at, barMat, below, benchLegMat, benchTopMat, blindMat, blindParts, ceilingMat, ceilings, cornerBlindMat, cornerBlindParts, cornerBoxes, windowBoxes, doorway, doorwayPlaster, paintedPassage, floorMat, glassEdgeMat, glassMat, instanced, keep, lacquer, lacquerMat, lacquerMatBelow, lamp, local, noTurn, options, pictureOptions, placed, quarterRound, railMat, retakePassage, revealMat, lidMat, roof, roofIs, seatShape, seen, sharp, sheet, shell, size, slatMat, spot, stretch, stripMat, textureOf, trackMat, trimmed, unitBox, view, wallMaterial, wandShape, win } = kit;
  let { slatMap, passagePicture, pictureCamera } = kept;
  const blindRows: BlindRow[] = [];

  const { rooms, passage, placements } = plan;
  const first = rooms[0];
  lamp.uRoom.value.set(first.x, first.h, first.z);
  if (passage) lamp.uPassage.value.set(passage.x / 2, passage.h);
  seen.uRooms.value.set(passage ? (passage.south + passage.north) / 2 : -1e5, rooms[1] ? rooms[1].cz : 0);
  // The glass in the roof, for the sun it lets in (ROOF_PARS): the same over every room.
  roof.uRoofGlass.value.set(first.x * 0.18, first.z * 0.31, first.h, WELL_DEEP);
  roof.uRoofBars.value.x = (first.z * 0.62) / panesAlong(first.z, options.roof);
  roof.uRoofBars.value.w = ROOFS[options.roof].edge;
  roof.uRoofRooms.value.set(-1e5, rooms[1] ? rooms[1].cz : 0, first.z / 2, 0);
  roof.uRoofDoor.value.set(passage ? passage.x / 2 : 0, passage ? passage.h : 0);

  // Benches, for a sense of the rooms' size: a wooden seat on two thin steel frames, with an LED strip
  // under the seat. A single room has them down its middle. With a passage they stand against the wall on
  // either side of it, clear of the walk from room to room. The photoreal look has its own, in places of its own.
  const cushioned = kit.seats === "cushions";
  const benches: RoomBench[] = cushioned ? benchesOf(plan) : [];
  if (kit.seats !== "planks") {
    // Nothing else stands in the way.
  } else if (passage) {
    const aside = (first.x + passage.x) / 4;
    for (const [z, out] of [[passage.south, 1], [passage.north, -1]]) {
      for (const x of [-aside, aside]) benches.push({ x, z: z + out * 0.36, turned: true, inTheWay: false });
    }
  } else {
    for (const z of first.z > 13 ? [-first.z / 5, first.z / 5] : [0]) benches.push({ x: first.cx, z: first.cz + z, turned: false, inTheWay: true });
  }
  // A seat is 0.42 m by 1.6 m: it throws a shadow where the sun through the roof finds it.
  roofIs({
    glazed: plan.windows.length > 0 || plan.corners.length > 0,
    north: passage ? passage.north : null,
    south: passage ? passage.south : null,
    seats: benches.slice(0, 4).map((bench) => [bench.x, bench.z, bench.turned ? 0.8 : 0.21, bench.turned ? 0.21 : 0.8]),
  });

  // How the room's light falls on a wall: one picture for the two walls that run across the room and one
  // for the two that run its depth, since the skylight (0.36 of the room across, 0.62 of its depth, in the
  // middle of the ceiling) lies differently to each.
  const shadeOf = (length: number, glass: WallSkylight) => {
    const made = keep(textureOf(() => paint.wallShade(length, first.h, glass), { colour: false }));
    made.channel = 1;
    return made;
  };
  const shadeAcross = shadeOf(first.x, { s0: 0.32 * first.x, s1: 0.68 * first.x, out0: 0.19 * first.z, out1: 0.81 * first.z });
  const shadeDeep = shadeOf(first.z, { s0: 0.19 * first.z, s1: 0.81 * first.z, out0: 0.32 * first.x, out1: 0.68 * first.x });
  let walled = 0;
  const { windows, corners } = plan;
  for (const room of rooms) {
    for (const wall of wallsOf(room)) {
      // A window wall is glass from the floor to the ceiling: there is no plaster to build.
      if (wall.name === "east" && windows.some((pane) => pane.room === room.index)) continue;
      // What the lamps throw on this wall: the works that hang on it, and a bench that stands against it.
      const along = (x: number, z: number) => (x - wall.ox) * wall.dx + (z - wall.oz) * wall.dz;
      const out = (x: number, z: number) => (x - wall.ox) * wall.nx + (z - wall.oz) * wall.nz;
      const hung = placements.filter((p) => p.room === room.index && p.nx === wall.nx && p.nz === wall.nz).map((p) => ({ s: along(p.x, p.z), y: p.y, w: p.w, h: p.h }));
      const seated = (cushioned ? [] : benches)
        .filter((bench) => bench.turned === (wall.dz === 0) && out(bench.x, bench.z) > 0 && out(bench.x, bench.z) < 0.6 && along(bench.x, bench.z) > 0 && along(bench.x, bench.z) < wall.length)
        .map((bench) => along(bench.x, bench.z));
      const material = wallMaterial(walled);
      walled += 1;
      material.userData.lamps.value = keep(textureOf(() => paint.wallLamps(wall.length, room.h, hung, seated), { colour: false }));
      material.aoMap = wall.dz === 0 ? shadeAcross : shadeDeep;
      material.needsUpdate = true;
      // The wall the passage goes through is built round its doorway.
      const opened = passage && wall.dz === 0 && (Math.abs(wall.oz - passage.south) < 1e-6 || Math.abs(wall.oz - passage.north) < 1e-6);
      // The sheet laps half a millimetre over the plaster in the doorway: two shapes that only met edge to
      // edge would let the dark behind them show through as a dotted hairline.
      const jamb = opened ? (wall.length - passage.x) / 2 + PROUD + 0.0005 : 0;
      // A corner window takes the end of the wall: the plaster stops where its glass starts.
      const [from, to] = builtStretch(plan, room, wall);
      const whole = from === 0 && to === wall.length;
      const shape = opened ? doorway(wall.length, room.h, jamb, wall.length - jamb, passage.h - PROUD - 0.0005) : whole ? sheet(wall.length, room.h) : stretch(wall.length, room.h, from, to);
      for (const group of [shell, below]) {
        const mesh = new THREE.Mesh(shape, material);
        mesh.position.set(wall.ox + (wall.dx * wall.length) / 2, room.h / 2, wall.oz + (wall.dz * wall.length) / 2);
        mesh.rotation.y = Math.atan2(wall.nx, wall.nz);
        group.add(mesh);
      }
    }
  }

  // The second room's glass stands as the first room's does seen in a mirror across the middle of the passage
  // (ROOMS_PARS), and the room's shading asks about it so: these are the first room's numbers, with each
  // room's own switches beside them.
  const east = first.cx + first.x / 2;
  const across = passage ? passage.south + passage.north : 0;
  const inRoom = (index: number) => ({ window: windows.find((pane) => pane.room === index) ?? null, corners: corners.filter((corner) => corner.room === index) });
  const [glassA, glassB] = [inRoom(0), inRoom(1)];
  const turnsAt = (index: number) => corners.some((corner) => corner.room === index && corner.side === "east");
  win.uWindow.value.set(east, first.cz - first.z / 2, first.cz + first.z / 2, glassA.window ? first.h : 0);
  win.uCorners.value.set(first.cx - first.x / 2, east, first.cz + first.z / 2, glassA.corners.length > 0 ? first.h : 0);
  win.uGlass2.value.set(glassB.window ? first.h : 0, turnsAt(1) ? 1 : 0, glassB.corners.length > 0 ? first.h : 0, win.uGlass2.value.w);
  win.uWinBars.value.w = glassA.window && turnsAt(0) ? 1 : 0;
  seen.uSeenOut.value.set(glassA.window ? 1 : 0, glassB.window ? 1 : 0);
  seen.uSeenGlass.value.set(east, first.cz - first.z / 2, first.cz + first.z / 2, first.h);

  // A slat of the blinds hangs a little off its neighbours, each by a number of its own.
  const chance = (n: number) => {
    const far = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return far - Math.floor(far);
  };
  // One row's slats as a shape: each slat's own small twist, how far apart the row's slats hang, and its own number (`aHang`).
  const slatStrip = (count: number, pitch: number, seed: number) => {
    const strip = keep(new THREE.PlaneGeometry(BLIND.wide, 1, 4, 1).translate(0, 0.5, 0));
    const hang = new Float32Array(count * 3);
    const own: number[] = [];
    for (let k = 0; k < count; k += 1) {
      own.push((chance(seed + k) + chance(seed + k + 0.37) - 1) * BLIND.twist);
      hang.set([own[k], pitch, chance(seed + k + 0.71)], k * 3);
    }
    strip.setAttribute("aHang", new THREE.InstancedBufferAttribute(hang, 3));
    return { strip, own };
  };

  // A window wall: slim metal mullions from the floor to the ceiling, a head under the ceiling and a sill
  // on the floor. The glass between them is not a shape of its own: the garden is drawn as seen through it.
  windowBoxes.length = 0;
  for (const glazed of windows) {
    const turn = glazed.room === 0 ? 1 : -1;
    // A place along the wall, told as the first room's, where it really is.
    const real = (z: number) => (turn > 0 ? z : across - z);
    const [z0, z1] = turn > 0 ? [glazed.z0, glazed.z1] : [across - glazed.z1, across - glazed.z0];
    windowBoxes.push(new THREE.Box3(new THREE.Vector3(glazed.x - 0.2, 0, glazed.z0), new THREE.Vector3(glazed.x + 0.2, glazed.h, glazed.z1)));
    // An odd number of panes: the garden's long axis is looked down through glass, not into a mullion.
    const panes = Math.max(3, 2 * Math.round(((z1 - z0) / WINDOW.pane - 1) / 2) + 1);
    const every = (z1 - z0) / panes;
    win.uWinBars.value.set(every, WINDOW.shadow, WINDOW.head, win.uWinBars.value.w);
    seen.uSeenBars.value.set(every, WINDOW.wide / 2, WINDOW.head);
    const middle = (glazed.z0 + glazed.z1) / 2;
    const bars = [
      [glazed.x, glazed.h - WINDOW.head / 2, middle, WINDOW.deep, WINDOW.head, z1 - z0],
      [glazed.x, WINDOW.sill / 2, middle, WINDOW.deep + 0.07, WINDOW.sill, z1 - z0],
    ];
    // Where the glass goes on round the corner there is no post at the wall's outer end: glass meets glass.
    const turns = turnsAt(glazed.room);
    for (let k = 0; k <= panes - (turns ? 1 : 0); k += 1) bars.push([glazed.x, glazed.h / 2, real(z0 + k * every), WINDOW.deep, glazed.h, k === 0 || k === panes ? WINDOW.wide * 2 : WINDOW.wide]);
    for (const group of [shell, below]) {
      const frame = instanced(unitBox, trackMat, bars.length);
      bars.forEach(([x, y, z, sx, sy, sz], n) => {
        local.compose(spot.set(x, y, z), noTurn, size.set(sx, sy, sz));
        frame.setMatrixAt(n, local);
      });
      group.add(frame);
    }

    // Blinds hang before the glass whether or not they are asked for: asking only shows them, so they
    // come and go at once. The row runs from wall to wall, a whole number of slats evenly spread.
    const slatCount = Math.max(2, Math.round((z1 - z0) / BLIND.apart));
    const pitch = (z1 - z0) / slatCount;
    const line = glazed.x - BLIND.inside;
    const top = glazed.h - BLIND.rail + 0.002;
    const { strip, own } = slatStrip(slatCount, pitch, 0);
    const row: BlindRow = { x: line, z: z0 + pitch / 2, z0, z1, pitch, top, own, turn, across };
    blindRows.push(row);
    for (const group of [shell, below]) {
      const slats = instanced(strip, blindMat, slatCount);
      for (let k = 0; k < slatCount; k += 1) {
        // The second room's slats are the first room's in the mirror: they turn the other way (SLAT_PLACE).
        local.compose(spot.set(line, BLIND.foot, real(z0 + (k + 0.5) * pitch)), noTurn, size.set(1, top - BLIND.foot, turn));
        slats.setMatrixAt(k, local);
      }
      // Drawn before the garden, which then need not be worked out where a slat hides it.
      slats.renderOrder = -1;
      const rail = new THREE.Mesh(unitBox, railMat);
      rail.position.set(line, glazed.h - BLIND.rail / 2, middle);
      rail.scale.set(BLIND.railWide, BLIND.rail, z1 - z0 - 0.004);
      // The wand that turns them hangs from the rail at the far end, on the room's side.
      const wand = new THREE.Mesh(wandShape, railMat);
      wand.position.set(line - 0.05, glazed.h - BLIND.rail, real(z1 - 0.07));
      wand.scale.y = Math.min(1.5, glazed.h * 0.4);
      group.add(slats, rail, wand);
      blindParts.push(slats, rail, wand);
    }
  }

  // The corner windows: glass from the floor to the ceiling along the end of two walls, the two panes
  // meeting with no post between them. Each has a head under the ceiling and a sill on the floor, a jamb
  // where the plaster starts and one slim bar down the middle of each pane; where the glass meets glass
  // there is only its own edge, seen as a thin dark line.
  win.uCornerWide.value.set(0, 0, 0, 0);
  win.uCornerWide2.value.set(0, 0, 0, 0);
  cornerBoxes.length = 0;
  if (corners.length > 0) {
    const bars: number[][] = [];
    const edges: number[][] = [];
    for (const corner of corners) {
      const wide = corner.wide;
      const h = corner.h;
      const widths = corner.room === 0 ? win.uCornerWide.value : win.uCornerWide2.value;
      // Along the room's end wall, towards the middle of the room.
      const sx = corner.x + (corner.sign * wide) / 2;
      bars.push([sx, h - WINDOW.head / 2, corner.z, wide, WINDOW.head, WINDOW.deep]);
      bars.push([sx, WINDOW.sill / 2, corner.z, wide, WINDOW.sill, WINDOW.deep + 0.07]);
      bars.push([corner.x + corner.sign * wide, h / 2, corner.z, WINDOW.wide * 2, h, WINDOW.deep]);
      bars.push([sx, h / 2, corner.z, WINDOW.wide * 0.7, h, WINDOW.deep * 0.8]);
      // Each pane's own box says which way it looks out (gardenParts).
      const endPane = new THREE.Box3(new THREE.Vector3(Math.min(corner.x, corner.x + corner.sign * wide), 0, corner.z - 0.2), new THREE.Vector3(Math.max(corner.x, corner.x + corner.sign * wide), h, corner.z + 0.2));
      cornerBoxes.push(Object.assign(endPane, { faces: corner.end > 0 ? ("south" as const) : ("north" as const) }));
      if (corner.side === "west") widths.x = wide;
      else widths.z = wide;
      if (corner.flank) {
        // Along the side wall, into the room.
        const inner = corner.z - corner.end * wide;
        const sz = (corner.z + inner) / 2;
        bars.push([corner.x, h - WINDOW.head / 2, sz, WINDOW.deep, WINDOW.head, wide]);
        bars.push([corner.x, WINDOW.sill / 2, sz, WINDOW.deep + 0.07, WINDOW.sill, wide]);
        bars.push([corner.x, h / 2, inner, WINDOW.deep, h, WINDOW.wide * 2]);
        bars.push([corner.x, h / 2, sz, WINDOW.deep * 0.8, h, WINDOW.wide * 0.7]);
        const sidePane = new THREE.Box3(new THREE.Vector3(corner.x - 0.2, 0, Math.min(corner.z, inner)), new THREE.Vector3(corner.x + 0.2, h, Math.max(corner.z, inner)));
        cornerBoxes.push(Object.assign(sidePane, { faces: corner.side }));
        if (corner.side === "west") widths.y = wide;
        else widths.w = wide;
      }
      edges.push([corner.x, h / 2, corner.z, 0.012, h - WINDOW.head - WINDOW.sill, 0.012]);
    }
    for (const group of [shell, below]) {
      const frame = instanced(unitBox, trackMat, bars.length);
      bars.forEach(([x, y, z, sx, sy, sz], n) => {
        local.compose(spot.set(x, y, z), noTurn, size.set(sx, sy, sz));
        frame.setMatrixAt(n, local);
      });
      const joint = instanced(unitBox, glassEdgeMat, edges.length);
      edges.forEach(([x, y, z, sx, sy, sz], n) => {
        local.compose(spot.set(x, y + (WINDOW.sill - WINDOW.head) / 2, z), noTurn, size.set(sx, sy, sz));
        joint.setMatrixAt(n, local);
      });
      group.add(frame, joint);
    }

    // Blinds of their own before each pane (D1072), hung whether or not they are asked for, as a window
    // wall's are. A row hangs inside its pane, from just clear of the corner to a little past the pane's
    // far jamb. Where two rows meet in the corner, the end wall's runs to it and the side wall's stops
    // short of that one's slats; beside a window wall, whose own row runs to the corner, the end wall's
    // stops short instead. `out` is the way from a row to its glass and `along` the way it runs from the
    // corner: a slat stands square to its pane when open (SLAT_PLACE reads both from where a slat is put).
    const far = rowEnd(corners[0].wide);
    const spans = { whole: rowSpan(CORNER_BLIND.clear, far), short: rowSpan(CORNER_BLIND.short, far) };
    win.uCornerRows.value.set(spans.whole.from, spans.whole.pitch, spans.short.from, spans.short.pitch);
    corners.forEach((corner, c) => {
      const top = corner.h - BLIND.rail + 0.002;
      const rows = [{ x: corner.x, z: corner.z - corner.end * BLIND.inside, out: [0, corner.end], along: [corner.sign, 0], span: corner.flank ? spans.whole : spans.short }];
      if (corner.flank) rows.push({ x: corner.x + corner.sign * BLIND.inside, z: corner.z, out: [-corner.sign, 0], along: [0, -corner.end], span: spans.short });
      rows.forEach((row, r) => {
        const { from, pitch, count } = row.span;
        const { strip } = slatStrip(count, pitch, 100 + c * 40 + r * 20);
        const [ox, oz] = row.out;
        const [ax, az] = row.along;
        // A rail runs on to the wall, or to the rail of the row it meets.
        const railFrom = row.span === spans.whole ? 0 : BLIND.inside + BLIND.railWide / 2;
        const railMiddle = (railFrom + far) / 2;
        for (const group of [shell, below]) {
          const slats = instanced(strip, cornerBlindMat, count);
          for (let k = 0; k < count; k += 1) {
            const run = from + (k + 0.5) * pitch;
            local.set(ox, 0, ax, row.x + ax * run, 0, top - BLIND.foot, 0, BLIND.foot, oz, 0, az, row.z + az * run, 0, 0, 0, 1);
            slats.setMatrixAt(k, local);
          }
          slats.renderOrder = -1;
          const rail = new THREE.Mesh(unitBox, railMat);
          rail.position.set(row.x + ax * railMiddle, corner.h - BLIND.rail / 2, row.z + az * railMiddle);
          rail.scale.set(ax !== 0 ? far - railFrom : BLIND.railWide, BLIND.rail, az !== 0 ? far - railFrom : BLIND.railWide);
          // The wand hangs at the row's far end, on the room's side.
          const wand = new THREE.Mesh(wandShape, railMat);
          wand.position.set(row.x + ax * (far - 0.07) - ox * 0.05, corner.h - BLIND.rail, row.z + az * (far - 0.07) - oz * 0.05);
          wand.scale.y = Math.min(1.5, corner.h * 0.4);
          group.add(slats, rail, wand);
          cornerBlindParts.push(slats, rail, wand);
        }
      });
    });
  }

  // One floor under everything: the rectangle around all the rooms. The part of it beside the passage lies
  // behind walls and is never seen.
  const west = Math.min(...rooms.map((room) => room.cx - room.x / 2));
  const north = Math.min(...rooms.map((room) => room.cz - room.z / 2));
  const south = Math.max(...rooms.map((room) => room.cz + room.z / 2));
  // No wall stands where a window is, so none darkens the floor along its foot.
  const standing = wallSegments(plan).filter((wall) => !windows.some((glazed) => wall.x0 === glazed.x && wall.x1 === glazed.x && Math.min(wall.z0, wall.z1) >= glazed.z0 - 1e-6 && Math.max(wall.z0, wall.z1) <= glazed.z1 + 1e-6));
  const painted = options.passage === "painted";
  const floorShade = keep(textureOf(() => paint.floorShade(rooms, passage && { ...passage, strips: !painted }, standing, 0.56, 1.6, cushioned ? [] : benches), { colour: false }));
  floorShade.channel = 1;
  floorMat.aoMap = floorShade;
  floorMat.needsUpdate = true;
  const floor = new THREE.Mesh(sheet(east - west, south - north), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set((west + east) / 2, 0, (north + south) / 2);
  shell.add(floor);

  const ceilingShade = keep(textureOf(() => paint.slabShade(first.x, first.z, 0.72, 1.2), { colour: false }));
  ceilingShade.channel = 1;
  ceilingMat.aoMap = ceilingShade;
  ceilingMat.needsUpdate = true;
  // Every room's ceiling in one shape, the glass over it, and where its glazing bars lie (`shapes.ts`).
  const { slabShape, panesShape, barList } = ceilings(rooms, first, options.roof);
  const overCeiling: THREE.Object3D[] = [];
  for (const group of [shell, below]) {
    const parts = [new THREE.Mesh(slabShape, ceilingMat), new THREE.Mesh(panesShape, glassMat)];
    group.add(...parts);
    if (group === shell) overCeiling.push(...parts);
  }
  const glazing = instanced(unitBox, barMat, barList.length);
  overCeiling.push(glazing);
  const barTone = new THREE.Color();
  const fitted = fittedShade(kit);
  barList.forEach(([x, y, z, sx, sy, sz, shade], n) => {
    local.compose(spot.set(x, y, z), noTurn, size.set(sx, sy, sz));
    glazing.setMatrixAt(n, local);
    glazing.setColorAt(n, barTone.setScalar(shade < 1 ? shade : fitted)); // the rubber under the glass is black either way
  });
  shell.add(glazing);

  aroundBox.scale.set(first.x, first.h, first.z);
  aroundBox.position.set(first.cx, first.h / 2, first.cz);
  aroundGlass.scale.set(first.x * 0.36, first.z * 0.62, 1);
  aroundGlass.position.set(first.cx, first.h - 0.05, first.cz);

  // The floor blurs its mirror picture, and beside a wall the blur reaches up into the wall itself: the passage's walls are drawn into that
  // picture the right way up as well, or the bright colour the picture is cleared to would shine along their foot.
  const upright = new THREE.Group();
  upright.scale.y = -1;
  if (passage) below.add(upright);
  // The passage: two walls and a ceiling, lower than the rooms. Painted as those are, their plaster goes on through it.
  if (passage && painted) {
    const { sides, lid } = paintedPassage(passage);
    for (const group of [shell, below, upright]) group.add(new THREE.Mesh(sides, revealMat));
    for (const group of [shell, below]) group.add(new THREE.Mesh(lid, lidMat));
  } else if (passage) {
    // Or it is lined with oak slats or with black lacquer.
    const middle = (passage.south + passage.north) / 2;
    const slatted = options.passage === "slats";
    if (slatted) {
      slatMap ??= textureOf(() => paint.slats(), { repeat: true, aniso: sharp });
      slatMap.repeat.set(1 / 0.48, 1 / 0.96);
      const liningShade = keep(textureOf(() => paint.liningShade(passage.length), { colour: false }));
      liningShade.channel = 1;
      slatMat.map = slatMap;
      slatMat.aoMap = liningShade;
      slatMat.needsUpdate = true;
    } else {
      const [south, north] = rooms;
      lacquer.uBoxLow.value.set(-passage.x / 2, 0, passage.north);
      lacquer.uBoxHigh.value.set(passage.x / 2, passage.h, passage.south);
      lacquer.uNorthLow.value.set(north.cx - north.x / 2, 0, north.cz - north.z / 2);
      lacquer.uNorthHigh.value.set(north.cx + north.x / 2, north.h, passage.north);
      lacquer.uSouthLow.value.set(south.cx - south.x / 2, 0, passage.south);
      lacquer.uSouthHigh.value.set(south.cx + south.x / 2, south.h, south.cz + south.z / 2);
      lacquer.uTakenAt.value.set(0, passage.h / 2, middle);
      passagePicture ??= new THREE.WebGLCubeRenderTarget(view.w * view.h > 600000 ? PASSAGE_PICTURE * 2 : PASSAGE_PICTURE, pictureOptions);
      pictureCamera ??= new THREE.CubeCamera(0.05, 90, passagePicture);
      pictureCamera.position.copy(lacquer.uTakenAt.value);
      pictureCamera.updateMatrixWorld();
      lacquer.uPicture.value = passagePicture.texture;
      retakePassage();
    }
    // A wall is thick: the plaster seen in each doorway before the lining starts (`shapes.ts`).
    const plasterShape = doorwayPlaster(passage);
    for (const group of [shell, below]) group.add(new THREE.Mesh(plasterShape, revealMat));

    // The lining starts behind the plaster, half way into it: an edge of it lying in the very face of the
    // wall would flicker there as a dotted line.
    const sideShape = trimmed(passage.length, passage.h, REVEAL / 2);
    const lidShape = trimmed(passage.length, passage.x, REVEAL / 2);
    [shell, below, upright].forEach((group, n) => {
      const lining = slatted ? slatMat : n === 1 ? lacquerMatBelow : lacquerMat;
      const westSide = new THREE.Mesh(sideShape, lining);
      westSide.position.set(-passage.x / 2, passage.h / 2, middle);
      westSide.rotation.y = Math.PI / 2;
      const eastSide = new THREE.Mesh(sideShape, lining);
      eastSide.position.set(passage.x / 2, passage.h / 2, middle);
      eastSide.rotation.y = -Math.PI / 2;
      group.add(westSide, eastSide);
      if (group === upright) return;
      const lid = new THREE.Mesh(lidShape, lining);
      lid.position.set(0, passage.h, middle);
      lid.rotation.set(Math.PI / 2, 0, Math.PI / 2); // facing down, its length along the passage
      group.add(lid);
    });
  }

  // The benches themselves. The strip under each seat is hidden from above; the polished floor shows it. A cushion of black leather on four steel legs has none: it is as large as the photoreal look's (`BENCH` in `solid.ts`), and drawn simply.
  const seat = cushioned ? seatShape(0.5, 0.19, 1.6, 0.03) : seatShape(0.42, 0.05, 1.6, 0.006);
  for (const group of benches.length > 0 ? [shell, below] : []) {
    const seats = instanced(seat, cushioned ? benchLegMat : benchTopMat, benches.length);
    const legs = instanced(unitBox, cushioned ? trackMat : benchLegMat, benches.length * (cushioned ? 4 : 6));
    group.add(seats, legs);
    if (cushioned) {
      benches.forEach((bench, n) => {
        placed.compose(spot.set(bench.x, 0, bench.z), bench.turned ? quarterRound : noTurn, size.set(1, 1, 1));
        seats.setMatrixAt(n, at(0, 0.295, 0, 1, 1, 1));
        [-1, 1].forEach((side, i) => [-1, 1].forEach((end, j) => legs.setMatrixAt(n * 4 + i * 2 + j, at(side * 0.205, 0.1, end * 0.735, 0.031, 0.2, 0.031))));
      });
      continue;
    }
    const strips = instanced(unitBox, stripMat, benches.length);
    benches.forEach((bench, n) => {
      placed.compose(spot.set(bench.x, 0, bench.z), bench.turned ? quarterRound : noTurn, size.set(1, 1, 1));
      seats.setMatrixAt(n, at(0, 0.425, 0, 1, 1, 1));
      strips.setMatrixAt(n, at(0, 0.397, 0, 0.07, 0.006, 1.48));
      [-0.6, 0.6].forEach((end, e) => {
        const leg = n * 6 + e * 3;
        legs.setMatrixAt(leg, at(-0.175, 0.2, end, 0.026, 0.4, 0.026));
        legs.setMatrixAt(leg + 1, at(0.175, 0.2, end, 0.026, 0.4, 0.026));
        legs.setMatrixAt(leg + 2, at(0, 0.013, end, 0.376, 0.026, 0.026));
      });
    });
    group.add(strips);
  }
  return { benches, blindRows, floorMesh: floor, overCeiling, slatMap, passagePicture, pictureCamera };
}

/** Hangs the works. Gives back the glare of the lamps' lenses, the stickers of the works that are sold (null where the room has no sticker), each work with its frame as it was hung, and how wide and high its plaque is. */
export function buildHanging(kit: Building, plan: HangingPlan, shown: RoomWork[], benches: RoomBench[], items: Work[], frame: Frame) {
  const { at, band, below, frameBars, frameMat, gathered, glareMat, hanging, headMat, headShape, instanced, keep, letterMat, local, mountMat, noTurn, options, pictureOf, placed, plaqueMat, quarterRound, setup, shadowMat, sharp, size, spot, stickerMat, stickerPicture, stretched, textureOf, trackMat, turn, unitBox, unitPlane } = kit;

  const { rooms, placements } = plan;
  const first = rooms[0];
  const count = placements.length;
  const hungSouth = placements.some((p) => p.room === first.index && p.run === "south");
  const lampsFirst = 8 * rooms.length; // each room's four rails and their slots come before what the lamps hang by

  const bars = gathered({ aMitre: 2, aLit: 1 });
  // Every mount's card is one shape of painted card.
  const card = gathered({ color: 3 });
  const framedSunk = frame.depth - FRAME_SINK; // how far off the wall a framed work lies, or the face of its mount
  let framed = false; // whether any work has a frame's bars round it
  let mounted = false; // and whether any has a mount
  const toLamp = new THREE.Vector3();
  const glareAt = new Float32Array(count * 3);
  const glareAim = new Float32Array(count * 3);
  // The rails and what hangs from them, all of it boxes drawn in one go: for each room four rails with
  // the slot along their underside, for each lamp the adapter in the rail, the stem down from it and the
  // joint the head turns on. `shade` is how light a part is beside the rail itself.
  const fixtures = instanced(unitBox, trackMat, lampsFirst + 3 * count);
  const heads = instanced(headShape, headMat, count);
  const tone = new THREE.Color();
  const fitted = fittedShade(kit);
  const fixture = (n: number, matrix: THREE.Matrix4, shade: number) => {
    fixtures.setMatrixAt(n, matrix);
    fixtures.setColorAt(n, tone.setScalar(shade * fitted));
  };

  const shadowShape = keep(new THREE.PlaneGeometry(1, 1));
  const shadowQuad = new Float32Array((count + benches.length) * 2);
  const shadowForm = new Float32Array((count + benches.length) * 4);
  const shadows = instanced(shadowShape, shadowMat, count + benches.length);
  shadows.renderOrder = 10;

  const plaqueSheet = paint.plaques(shown.map((work) => ({ title: work.title, lines: work.lines })), setup.fonts);
  const plaqueMap = keep(textureOf(plaqueSheet.canvas, { aniso: Math.min(4, sharp) }));
  plaqueMat.map = plaqueMap;
  plaqueMat.emissiveMap = plaqueMap;
  plaqueMat.needsUpdate = true;
  const plaquePoints = new Float32Array(count * 12);
  const plaqueNormals = new Float32Array(count * 12);
  const plaqueUv = new Float32Array(count * 8);
  const plaqueIndex: number[] = [];
  const corner = new THREE.Vector3();

  const aim = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);

  const onRails: Record<string, number[]> = {};
  placements.forEach((p, i) => {
    const work = shown[i];
    const item = items[i];
    // A canvas: its product is sold without a frame (D1050), or the room hangs every work without one (D1074).
    const canvas = work.bare || !frame.bar;
    const mat = canvas ? 0 : matWidth(work.width, work.height, frame);
    const sunk = !canvas ? framedSunk : frame.bar ? BARE.depth : frame.depth;
    placed.makeRotationY(p.yaw).setPosition(p.x, p.y, p.z);
    const room = rooms[p.room];
    const hy = room.h - 0.21; // the height of the lamp over this work

    // The frame: four bars cut on the mitre, each face shaded by how it lies to the lamp.
    const b = frame.bar;
    toLamp.set(0, hy - p.y, RAIL_OFFSET).normalize();
    if (!canvas) {
      framed = true;
      frameBars(bars, item.w, item.h, frame, sunk, toLamp, i);
    }

    // The mount: card with a window cut on the slant. The frame's lip shades its edge, most along the top;
    // the slant shows the card's white core, lit from above.
    if (mat) {
      mounted = true;
      const opening = { l: -item.w / 2 + b - 0.001, r: item.w / 2 - b + 0.001, b: -item.h / 2 + b - 0.001, t: item.h / 2 - b + 0.001, z: sunk };
      const shade = { l: opening.l + 0.0045, r: opening.r - 0.0045, b: opening.b + 0.003, t: opening.t - 0.013, z: sunk };
      const cut = { l: -work.width / 2 - MOUNT_CARD, r: work.width / 2 + MOUNT_CARD, b: -work.height / 2 - MOUNT_CARD, t: work.height / 2 + MOUNT_CARD, z: sunk };
      const back = { l: -work.width / 2, r: work.width / 2, b: -work.height / 2, t: work.height / 2, z: sunk - MOUNT_CARD };
      band(card, opening, shade, { top: [0.56, 1], side: [0.8, 1], foot: [0.88, 1] });
      band(card, shade, cut, { top: [1, 1], side: [1, 1], foot: [1, 1] });
      band(card, cut, back, { top: [0.74, 0.74], side: [0.9, 0.9], foot: [1, 1] });
    }

    // The picture itself, with a copy under the floor. A canvas is the work as it is on its stretcher: the
    // picture goes on round its four sides (`stretched`).
    const picture = pictureOf(work);
    const face = canvas ? stretched(work.width, work.height, sunk) : unitPlane;
    for (const group of [hanging, below]) {
      const mesh = new THREE.Mesh(face, picture.material);
      at(0, 0, mat ? sunk - MOUNT_CARD : sunk, work.width, work.height, 1).decompose(mesh.position, mesh.quaternion, mesh.scale);
      group.add(mesh);
    }

    // The shadow of the frame on the wall.
    const margin = 0.42;
    shadows.setMatrixAt(i, at(0, 0, 0.004, item.w + margin * 2, item.h + margin * 2, 1));
    shadowQuad.set([item.w + margin * 2, item.h + margin * 2], i * 2);
    shadowForm.set([item.w / 2, item.h / 2, -0.007, -0.045], i * 4);

    // The lamp: an adapter in the rail, a stem down from it and a head turned to the work. (Its pool of
    // light is the wall's own.)
    // Over works that hang above one another the rail has one place: each lamp takes the nearest to it that is free.
    const railed = (onRails[`${p.room} ${p.run}`] ??= []);
    const { along, reach } = onRail(p, rooms[p.room], RAIL_OFFSET);
    const aside = p.rows ? freeOnRail(along, railed, reach) - along : 0;
    railed.push(along + aside);
    const hx = p.x + p.nx * RAIL_OFFSET + p.nz * aside;
    const hz = p.z + p.nz * RAIL_OFFSET - p.nx * aside;
    aim.set(p.x - hx, p.y - hy, p.z - hz).normalize();
    glareAt.set([hx + aim.x * 0.05, hy + aim.y * 0.05, hz + aim.z * 0.05], i * 3);
    glareAim.set([aim.x, aim.y, aim.z], i * 3);
    turn.setFromUnitVectors(down, aim);
    local.compose(spot.set(hx, hy, hz), turn, size.set(1, 1, 1));
    heads.setMatrixAt(i, local);
    heads.setColorAt(i, tone.setScalar(fitted));
    // The stem meets the head where the head is highest: on its side, or on its back when it hangs steeply.
    const steep = -aim.y;
    const joint = hy + Math.min(HEAD_RADIUS / Math.max(Math.sqrt(1 - steep * steep), 1e-3), HEAD_BACK / Math.max(steep, 1e-3));
    const under = room.h - RAIL_HIGH - 0.026; // the underside of the adapter
    fixture(lampsFirst + i * 3, at(aside, under + 0.013 - p.y, RAIL_OFFSET, 0.11, 0.026, RAIL_WIDE - 0.004), 0.9);
    fixture(lampsFirst + i * 3 + 1, at(aside, (under + joint) / 2 - p.y, RAIL_OFFSET, 0.012, under - joint + 0.006, 0.012), 1);
    fixture(lampsFirst + i * 3 + 2, at(aside, joint - p.y, RAIL_OFFSET, 0.04, 0.018, 0.02), 1.15);

    // The plaque beside the work or under it (D1077), all plaques in one shape.
    const cell = plaqueSheet.cells[i];
    const [pw, ph] = cell.size;
    const { x: px, y: py } = cardPlace(options.plaques, plaquePlace(options.plaques, item.w, item.h, p.y, PLAQUE.high, p.rows), cell.size);
    [
      [px - pw / 2, py - ph / 2, cell.u0, cell.v0],
      [px + pw / 2, py - ph / 2, cell.u1, cell.v0],
      [px - pw / 2, py + ph / 2, cell.u0, cell.v1],
      [px + pw / 2, py + ph / 2, cell.u1, cell.v1],
    ].forEach(([x, y, u, v], n) => {
      corner.set(x, y, 0.005).applyMatrix4(placed);
      plaquePoints.set([corner.x, corner.y, corner.z], i * 12 + n * 3);
      plaqueNormals.set([p.nx, 0, p.nz], i * 12 + n * 3);
      plaqueUv.set([u, v], i * 8 + n * 2);
    });
    plaqueIndex.push(i * 4, i * 4 + 1, i * 4 + 3, i * 4, i * 4 + 3, i * 4 + 2);
  });

  // The rails: in each room a rectangle under the ceiling, the same distance from every wall.
  rooms.forEach((room, r) => {
    const rx = room.x / 2 - RAIL_OFFSET;
    const rz = room.z / 2 - RAIL_OFFSET;
    [
      [-rx, 0, RAIL_WIDE, rz * 2 + RAIL_WIDE],
      [rx, 0, RAIL_WIDE, rz * 2 + RAIL_WIDE],
      [0, -rz, rx * 2 + RAIL_WIDE, RAIL_WIDE],
      [0, rz, rx * 2 + RAIL_WIDE, RAIL_WIDE],
    ].forEach(([x, z, sx, sz], n) => {
      // A rail lies against the ceiling, and a hair into it. The slot the adapters go in runs along its underside.
      local.compose(spot.set(room.cx + x, room.h - RAIL_HIGH / 2 + 0.002, room.cz + z), noTurn, size.set(sx, RAIL_HIGH + 0.004, sz));
      fixture(r * 8 + n, local, 1);
      local.compose(spot.set(room.cx + x, room.h - RAIL_HIGH, room.cz + z), noTurn, size.set(sx > sz ? sx : 0.013, 0.0006, sx > sz ? 0.013 : sz));
      fixture(r * 8 + 4 + n, local, 0.22);
    });
  });

  // The shadow under each bench, with the same soft shape laid on the floor.
  const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const flatTurned = quarterRound.clone().multiply(flat);
  benches.forEach((bench, n) => {
    local.compose(spot.set(bench.x, 0.004, bench.z), bench.turned ? flatTurned : flat, size.set(1.5, 2.7, 1));
    shadows.setMatrixAt(count + n, local);
    shadowQuad.set([1.5, 2.7], (count + n) * 2);
    shadowForm.set([0.19, 0.78, 0, 0], (count + n) * 4);
  });

  shadowShape.setAttribute("aQuad", new THREE.InstancedBufferAttribute(shadowQuad, 2));
  shadowShape.setAttribute("aShape", new THREE.InstancedBufferAttribute(shadowForm, 4));

  const plaqueShape = keep(new THREE.BufferGeometry());
  plaqueShape.setAttribute("position", new THREE.BufferAttribute(plaquePoints, 3));
  plaqueShape.setAttribute("normal", new THREE.BufferAttribute(plaqueNormals, 3));
  plaqueShape.setAttribute("uv", new THREE.BufferAttribute(plaqueUv, 2));
  plaqueShape.setIndex(plaqueIndex);

  // Every frame is one shape and all the card another, each drawn once in the room and once under the floor.
  if (framed) {
    const barsShape = bars.shape();
    hanging.add(new THREE.Mesh(barsShape, frameMat));
    below.add(new THREE.Mesh(barsShape, frameMat));
  }
  if (mounted) {
    const cardShape = card.shape();
    hanging.add(new THREE.Mesh(cardShape, mountMat));
    below.add(new THREE.Mesh(cardShape, mountMat));
  }
  // The glare of each lamp's lens: a disc that turns to the visitor.
  const glareShape = keep(new THREE.InstancedBufferGeometry().copy(unitPlane as THREE.BufferGeometry as THREE.InstancedBufferGeometry));
  glareShape.instanceCount = count;
  glareShape.setAttribute("aAt", new THREE.InstancedBufferAttribute(glareAt, 3));
  glareShape.setAttribute("aAim", new THREE.InstancedBufferAttribute(glareAim, 3));
  const glareMesh = new THREE.Mesh(glareShape, glareMat);
  glareMesh.frustumCulled = false;
  glareMesh.renderOrder = 20;
  glareMesh.visible = options.glow;
  hanging.add(shadows, fixtures, heads, new THREE.Mesh(plaqueShape, plaqueMat), glareMesh);

  // The stickers of the works that are sold: one shape, drawn once however many there are.
  const stickers = stickerPicture ? instanced(unitPlane, stickerMat, count) : null;
  if (stickers) {
    stickers.renderOrder = 12;
    hanging.add(stickers);
  }

  // The store's name on the wall a visitor arrives by, unless works hang there.
  let sign: THREE.Mesh | null = null;
  if (!hungSouth) {
    const words = paint.lettering(setup.name, setup.line, setup.fonts);
    const map = keep(textureOf(words.canvas, { aniso: Math.min(4, sharp) }));
    letterMat.map = map;
    letterMat.needsUpdate = true;
    const width = Math.min(first.x * 0.5, 3.6);
    sign = new THREE.Mesh(keep(new THREE.PlaneGeometry(width, width / words.aspect)), letterMat);
    sign.position.set(first.cx, 1.82, first.cz + first.z / 2 - 0.005);
    sign.rotation.y = Math.PI;
    sign.renderOrder = 12;
    hanging.add(sign);
  }
  return { glareMesh, stickers, outer: items, cards: plaqueSheet.cells.map(({ size }) => size), sign };
}
