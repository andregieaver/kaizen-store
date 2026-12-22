// The room's glass on the garden, as the room reckons with it: where the garden lies before the house, the
// blinds before a window wall and those before the corner windows (turned, and what they let past), and
// which of the glass is in the picture.
// Used by `room.ts`, which builds the rooms and draws them.
import * as THREE from "three";
import type { Garden } from "./garden";
import type { GardenHouse } from "./garden-layout";
import type { HangingPlan } from "./hanging";
import { BLIND } from "./options";
import type { RoomBase } from "./room-base";
import type { BlindRow } from "./room-build";

const { clamp } = THREE.MathUtils;

/** What the glass asks of the room it is in: the rooms as they are built now, the rows of blinds hung in them, the garden once it is here, and which mirror pictures this frame needs. */
export interface GlassRoom {
  plan: () => HangingPlan | null;
  rows: () => BlindRow[];
  garden: () => Garden | null;
  mirrors: () => { floorCopy: boolean; floorSharp: boolean; ceiling: boolean };
}

/**
 * Where the garden lies before a house built so. Its long axis runs out from the middle of a stretch of the
 * east wall: of the rooms whose east wall is a window, so that a window wall looks down the axis, or, where
 * no room has one, of the rooms that have a corner window. `house` says how the house stands to that stretch
 * where a corner window sees round it (`GardenHouse`), and is null where none does.
 */
export function gardenSite(plan: Pick<HangingPlan, "rooms" | "windows" | "corners">) {
  const { rooms, windows, corners } = plan;
  const first = rooms[0];
  const last = rooms[rooms.length - 1];
  const walled = rooms.filter((room) => windows.some((pane) => pane.room === room.index));
  const before = walled.length > 0 ? walled : rooms.filter((room) => corners.some((corner) => corner.room === room.index));
  const stretch = before.length > 0 ? before : [first];
  const south = Math.max(...stretch.map((room) => room.cz + room.z / 2));
  const north = Math.min(...stretch.map((room) => room.cz - room.z / 2));
  const house: GardenHouse | null =
    corners.length > 0
      ? {
          wide: first.x,
          north: north - (last.cz - last.z / 2),
          south: first.cz + first.z / 2 - south,
          ends: { north: corners.some((corner) => corner.end < 0), south: corners.some((corner) => corner.end > 0) },
        }
      : null;
  return { origin: { x: first.cx + first.x / 2, y: 0, z: (north + south) / 2 }, length: south - north, height: first.h, house, north, south };
}

/** The blinds and the views of one room: made once, of what the room is made of (`room-base.ts`). */
export function roomGlass(base: RoomBase, room: GlassRoom) {
  const { options, camera, hemisphere, blind, blindMat, blindParts, cornerBlindMat, cornerBlindParts, cornerTurn, win, roomGlow, roomGlowFull, windowBoxes, cornerBoxes, gapBox, inView, seenThrough } = base;
  let blindSky = 1;

  // How far the slats are turned from standing square to the glass: a window wall's, and the corner windows' own.
  const turned = (share: number) => ((clamp(share, 0, 1) * 2 - 1) * BLIND.most * Math.PI) / 180;
  const blindAngle = () => turned(options.blindTurn);
  const cornerBlindAngle = () => turned(options.cornerBlindTurn);
  const blindsHung = () => room.rows().length > 0 && options.blinds !== "none";
  const cornerBlindsHung = () => (room.plan()?.corners.length ?? 0) > 0 && options.cornerBlinds !== "none";
  // How much of what comes at a row along a line that leans so (z for each x) gets between its slats.
  const blindOpen = (row: Pick<BlindRow, "pitch">, angle: number, lean: number) => clamp(1 - (BLIND.wide * Math.abs(Math.sin(angle) - Math.cos(angle) * lean)) / row.pitch, 0, 1);
  // The sky is all over the garden: its light comes at a row from every side, most of it squarely.
  const skyPast = (row: Pick<BlindRow, "pitch">, angle: number) => {
    const steps = 48;
    let sum = 0;
    for (let k = 0; k < steps; k += 1) {
      const from = ((k + 0.5) / steps - 0.5) * Math.PI;
      sum += blindOpen(row, angle, Math.tan(from)) * Math.cos(from);
    }
    return (sum * Math.PI) / steps / 2;
  };
  // What does not get between the slats is partly let through by the cloth and partly thrown on into the
  // room by a slat's face, in the cloth's colour.
  const byCloth = (sky: number, angle: number) => (1 - sky) * (0.5 * options.blindSheer + 0.2 * Math.cos(angle));
  const clothTone = () => (blindMat.color.r + blindMat.color.g + blindMat.color.b) / 3;

  // The corner windows' own blinds (D1072): shown or hidden and turned by themselves, in the window wall's
  // cloth. Their rows are all one length or the other (`uCornerRows`, set where they are hung).
  function applyCornerBlinds() {
    const hung = cornerBlindsHung();
    for (const part of cornerBlindParts) part.visible = hung;
    cornerBlindMat.color.set(options.blindColour);
    if (!hung) {
      blind.uCornerBlind.value.set(1, 0, 0, 0);
      blind.uCornerDim.value = 0;
      return;
    }
    const angle = cornerBlindAngle();
    const tone = (cornerBlindMat.color.r + cornerBlindMat.color.g + cornerBlindMat.color.b) / 3;
    const sky = skyPast({ pitch: blind.uCornerRows.value.y }, angle);
    cornerTurn.value.set(Math.cos(angle), Math.sin(angle), options.blindSheer, room.plan()!.corners[0].h - BLIND.rail + 0.002);
    blind.uCornerBlind.value.set(Math.cos(angle), Math.sin(angle), BLIND.wide / 2, 0.26 * options.blindSheer * tone);
    blind.uCornerDim.value = 1 - Math.min(1, sky + byCloth(sky, angle) * tone);
  }

  // Shows or hides the blinds and turns them: the slats themselves, and everything that reckons with them
  // (the stripes of sun on the floor, the light in the room, what the mirrors show). The rooms are the same
  // size, and the second room's row is told as the first room's (`BlindRow`): one row's numbers serve both.
  function applyBlinds() {
    applyCornerBlinds();
    const row = blindsHung() ? room.rows()[0] : null;
    for (const part of blindParts) part.visible = row !== null;
    blindMat.color.set(options.blindColour);
    if (!row) {
      blind.uBlind.value.w = 0;
      blind.uBlindLight.value.set(1, 1, 0, 0);
      win.uGlass2.value.w = 1;
      blind.uBlindTint.value.setRGB(1, 1, 1);
      blindSky = 1;
      blindShares();
      return;
    }
    const angle = blindAngle();
    blind.uBlind.value.set(row.x, row.z, row.pitch, BLIND.wide / 2);
    blind.uBlindTurn.value.set(Math.cos(angle), Math.sin(angle), options.blindSheer, row.top);
    blindSky = skyPast(row, angle);
    blindShares();
  }

  // What gets past the blinds just now. The sun moves with the season and the hour, and the room's own
  // light with its lamps, so this is reckoned again whenever either may have changed.
  function blindShares() {
    const row = blindsHung() ? room.rows()[0] : null;
    const cloth = blindMat.color;
    const sheer = options.blindSheer;
    if (row || cornerBlindsHung()) {
      // The slats as a mirror shows them: the room's light on them, and the garden's through them.
      const inside = hemisphere.intensity / Math.PI;
      const outside = 0.25 * (0.3 + 0.7 * sheer);
      blind.uBlindSeen.value.setRGB(
        cloth.r * (0.5 * (hemisphere.color.r + hemisphere.groundColor.r) * inside * 0.7 + (win.uWinSky.value.r + win.uWinGround.value.r) * outside),
        cloth.g * (0.5 * (hemisphere.color.g + hemisphere.groundColor.g) * inside * 0.7 + (win.uWinSky.value.g + win.uWinGround.value.g) * outside),
        cloth.b * (0.5 * (hemisphere.color.b + hemisphere.groundColor.b) * inside * 0.7 + (win.uWinSky.value.b + win.uWinGround.value.b) * outside),
      );
    }
    if (!row) {
      roomGlow.value.copy(roomGlowFull);
      return;
    }
    const angle = blindAngle();
    const tone = clothTone();
    const cast = byCloth(blindSky, angle);
    const way = win.uWinSunWay.value;
    const sunByCloth = 0.26 * sheer * tone;
    // The sun meets the second room's slats as in a mirror: turned the other way to it (`turn`).
    const sunPast = (turn: number) => {
      const between = way.x > 0.03 ? blindOpen(row, angle, (turn * way.z) / way.x) : 0;
      return between + (1 - between) * (sunByCloth + 0.12 * tone * Math.cos(angle));
    };
    blind.uBlindLight.value.set(blindSky, sunPast(1), sunByCloth, cast * tone);
    win.uGlass2.value.w = sunPast(-1);
    const all = Math.max(blindSky + cast * tone, 1e-4);
    blind.uBlindTint.value.setRGB((blindSky + cast * cloth.r) / all, (blindSky + cast * cloth.g) / all, (blindSky + cast * cloth.b) / all);
    // The terrace sees as much of the room's lamps as gets out between the slats and through their cloth.
    roomGlow.value.copy(roomGlowFull).multiplyScalar(Math.min(1, blindSky + cast * tone));
  }

  // Whether anything of the garden can be seen between the slats from where the eye is. Shut, or turned away
  // from the eye, they hide all of it, and then the garden is not drawn at all. The eye looks at each gap
  // along a line that leans so; a slat hides the row for half its width times | sin - cos * lean | either
  // side of where it hangs, and a gap is open while the two slats beside it hide less than they hang apart.
  // Each slat is asked with its own small twist, as the slats themselves are turned (SLAT_TURN). Only the
  // gaps in the picture are asked (windowInView has just set `inView` and each window's height with its
  // mirrors): shut slats do open to an eye that looks along them, far off to one side. A row is asked as it
  // is told, as the first room's: the eye is stood where it would stand there, and a gap is looked for in
  // the picture where it really hangs.
  function blindsLetSee() {
    if (!blindsHung()) return true;
    const angle = blindAngle();
    const loose = 0.25 + 0.75 * Math.cos(angle) ** 2;
    return room.rows().some((row, n) => {
      const reach = row.x - camera.position.x;
      if (reach < 0.02) return true;
      const eyeZ = row.turn > 0 ? camera.position.z : row.across - camera.position.z;
      const box = windowBoxes[n];
      const hides = (k: number, lean: number) => {
        const turned = angle + row.own[k] * loose;
        return (BLIND.wide / 2) * Math.abs(Math.sin(turned) - Math.cos(turned) * lean);
      };
      const last = row.own.length - 1;
      const leanAt = (z: number) => (z - eyeZ) / reach;
      const pictured = (z: number) => {
        const real = row.turn > 0 ? z : row.across - z;
        gapBox.min.set(row.x - 0.05, box.min.y, real - row.pitch);
        gapBox.max.set(row.x + 0.05, box.max.y, real + row.pitch);
        return inView.intersectsBox(gapBox);
      };
      // Between the wall and the slat next to it, at either end.
      if (pictured(row.z0) && hides(0, leanAt(row.z0)) < row.pitch * 0.507) return true;
      if (pictured(row.z1) && hides(last, leanAt(row.z1)) < row.pitch * 0.507) return true;
      for (let k = 0; k < last; k += 1) {
        const z = row.z + (k + 0.5) * row.pitch;
        const lean = leanAt(z);
        if (hides(k, lean) + hides(k + 1, lean) < row.pitch * 1.015 && pictured(z)) return true;
      }
      return false;
    });
  }

  // Whether any of the glass on the garden is in the picture: itself, or in a floor or a ceiling that mirrors.
  function windowInView() {
    const needed = room.mirrors();
    const h = room.plan()!.rooms[0].h;
    const low = needed.floorCopy || needed.floorSharp ? -h : 0;
    const high = needed.ceiling ? 2 * h : h;
    camera.updateMatrixWorld();
    inView.setFromProjectionMatrix(seenThrough.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let seenNow = false;
    for (const box of [...windowBoxes, ...cornerBoxes]) {
      box.min.y = low;
      box.max.y = high;
      seenNow = seenNow || inView.intersectsBox(box);
    }
    return seenNow;
  }
  // Whether any corner window is in the picture. Blinds of their own may hang before those, and the garden
  // is drawn behind them all the same: their slats are drawn first, and hide what they hide.
  const cornerInView = () => cornerBoxes.some((box) => inView.intersectsBox(box));

  // Which parts of the garden the glass in view looks at, and so which are drawn (the garden's `parts`). A
  // wall of glass and an east pane look at what lies before them; a west pane at what lies round the house; a
  // pane in an end wall at that and, for an eye far enough to its side, at that end of what lies before the
  // east wall. Asked after windowInView(), which says what is in view.
  function gardenParts() {
    const garden = room.garden();
    const plan = room.plan();
    if (!garden || !plan) return;
    const first = plan.rooms[0];
    const eastWall = first.cx + first.x / 2;
    const middle = gardenSite(plan).origin.z;
    const at = camera.position;
    let east = windowBoxes.some((box) => inView.intersectsBox(box));
    let round = false;
    for (const box of cornerBoxes) {
      if (!inView.intersectsBox(box)) continue;
      if (box.faces === "east") east = true;
      else if (box.faces === "west") round = true;
      else {
        round = true;
        // The line from the eye past the pane's east edge, followed out to the hedge at that end.
        const end = box.faces === "south" ? 1 : -1;
        const wall = (box.min.z + box.max.z) / 2;
        const far = middle + end * garden.reach(end);
        const edge = box.max.x;
        if (edge >= eastWall - 0.01 || (at.x < edge && at.x + (edge - at.x) * (((far - at.z) * end) / Math.max(0.05, (wall - at.z) * end)) >= eastWall)) east = true;
      }
    }
    camera.layers.set(0);
    if (east) camera.layers.enable(garden.parts.east);
    if (round) camera.layers.enable(garden.parts.round);
  }

  return { applyBlinds, blindAngle, blindShares, blindsHung, blindsLetSee, cornerBlindAngle, cornerBlindsHung, cornerInView, gardenParts, windowInView };
}
