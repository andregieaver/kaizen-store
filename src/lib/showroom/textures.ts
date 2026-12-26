// Every surface of the room is painted here on a canvas: no picture files besides the works themselves.
// Each function returns a canvas; the room turns it into a texture. Nothing here needs three.js.

import type { Segment } from "./hanging";
import { hasNoType, LABEL_FACE, lacksBold } from "./label-type";
import { openingIn, PLAQUE, STICKER } from "./options";
import type { Pair } from "./options";
/** Kept in the page's own memory: on the graphics card a picture that is read back (`grain`) would wait for every program that is being made there, and the page with it. */
function canvasOf(width: number, height = width): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d", { willReadFrequently: true });
  return canvas;
}

// The same numbers on every visit, so a wall looks the same each time.
function random(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (low: number, high: number, value: number): number => {
  const t = Math.min(1, Math.max(0, (value - low) / (high - low)));
  return t * t * (3 - 2 * t);
};
export type Random = () => number;
export type Read2D = (u: number, v: number) => number;
export interface Skylight { x0: number; x1: number; z0: number; z1: number; y: number }
export interface WallSkylight { s0: number; s1: number; out0: number; out1: number }
export interface ShadeRoom { cx: number; cz: number; x: number; z: number; h?: number }
/** `strips`: whether LED strips run along the foot of its two walls. */
export interface ShadePassage { x: number; south: number; north: number; strips: boolean }
export interface Bench { x: number; z: number; turned: boolean }
export interface LampedWork { s: number; y: number; w: number; h: number }
export interface PlaqueEntry { title: string; lines: string[] }
export interface Fonts { body: string; display: string }
export interface PlaqueCell { u0: number; u1: number; v0: number; v1: number; /** How wide and how high its card is, in metres. */ size: Pair }
export interface PlaqueSheet { canvas: HTMLCanvasElement; cells: PlaqueCell[] }
export interface Lettering { canvas: HTMLCanvasElement; aspect: number }
interface LightGrid { at(u: number, v: number): number }
interface Layer { read: Read2D; weight: number }

// A soft round patch, drawn again across the edges so the canvas can repeat without a seam.
function patch(g: CanvasRenderingContext2D, size: number, x: number, y: number, radius: number, colour: string): void {
  for (const ox of [-size, 0, size]) {
    for (const oy of [-size, 0, size]) {
      const cx = x + ox;
      const cy = y + oy;
      if (cx + radius < 0 || cx - radius > size || cy + radius < 0 || cy - radius > size) continue;
      const fill = g.createRadialGradient(cx, cy, 0, cx, cy, radius);
      fill.addColorStop(0, colour);
      fill.addColorStop(1, colour.replace(/[\d.]+\)$/, "0)"));
      g.fillStyle = fill;
      g.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
    }
  }
}

// Fine grain: every pixel a little lighter or darker.
function grain(g: CanvasRenderingContext2D, width: number, height: number, amount: number, rnd: Random): void {
  const image = g.getImageData(0, 0, width, height);
  const data = image.data;
  for (let i = 0; i < data.length; i += 4) {
    const shift = (rnd() - 0.5) * amount;
    data[i] += shift;
    data[i + 1] += shift;
    data[i + 2] += shift;
  }
  g.putImageData(image, 0, 0);
}

/** Painted plaster, near white: the wall's own colour is laid over it. Repeats. */
export function plaster(size = 512): HTMLCanvasElement {
  const canvas = canvasOf(size);
  const g = canvas.getContext("2d")!;
  const rnd = random(11);
  g.fillStyle = "#f1f1f0";
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i += 1) {
    const light = rnd() > 0.45;
    patch(g, size, rnd() * size, rnd() * size, size * (0.1 + rnd() * 0.22), light ? "rgba(255,255,255,0.03)" : "rgba(110,104,96,0.012)");
  }
  grain(g, size, size, 4, rnd);
  return canvas;
}

// How much light a window in the ceiling throws on one point of a room: every part of the glass counts by
// how squarely it faces the point, how squarely the point faces it, and how far off it is. The window lies
// in the plane y = `sky.y`, from x0 to x1 and z0 to z1; the point is at (px, py, pz) and faces (nx, ny, nz).
function fromSkylight(sky: Skylight, px: number, py: number, pz: number, nx: number, ny: number, nz: number): number {
  const across = 5;
  const along = 9;
  const dy = sky.y - py;
  if (dy <= 0) return 0;
  let sum = 0;
  for (let i = 0; i < across; i += 1) {
    const dx = sky.x0 + ((i + 0.5) / across) * (sky.x1 - sky.x0) - px;
    for (let j = 0; j < along; j += 1) {
      const dz = sky.z0 + ((j + 0.5) / along) * (sky.z1 - sky.z0) - pz;
      const facing = nx * dx + ny * dy + nz * dz;
      if (facing <= 0) continue;
      const r2 = dx * dx + dy * dy + dz * dz;
      sum += (facing * dy) / (r2 * r2);
    }
  }
  return sum / (across * along);
}

// A light worked out at a few points of a surface and read smoothly in between: `at(u, v)` (each 0 to 1) is
// how much more or less than the surface's average falls there, from -1 (none) to 1 (twice as much or more).
function lightGrid(columns: number, rows: number, lightAt: Read2D): LightGrid {
  const values = new Float32Array(columns * rows);
  let total = 0;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const value = lightAt(column / (columns - 1), row / (rows - 1));
      values[row * columns + column] = value;
      total += value;
    }
  }
  const mean = total / values.length || 1;
  return {
    at(u: number, v: number) {
      const x = Math.min(1, Math.max(0, u)) * (columns - 1);
      const y = Math.min(1, Math.max(0, v)) * (rows - 1);
      const x0 = Math.min(columns - 2, Math.floor(x));
      const y0 = Math.min(rows - 2, Math.floor(y));
      const fx = x - x0;
      const fy = y - y0;
      const a = values[y0 * columns + x0];
      const b = values[y0 * columns + x0 + 1];
      const c = values[(y0 + 1) * columns + x0];
      const d = values[(y0 + 1) * columns + x0 + 1];
      const value = a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
      return Math.min(1, Math.max(-1, value / mean - 1));
    },
  };
}

// The same as one colour of a canvas: 128 is the surface's average.
const asByte = (share: number) => Math.round(255 * (0.5 + 0.5 * share));

/**
 * How much of the room's light reaches each part of one wall. Red is the light from all round: darker into
 * the corners, under the ceiling and down at the floor. Green is the daylight that comes straight from the
 * skylight, more or less than the wall's average (128 is the average): most where the wall faces the glass
 * squarely, none right under the ceiling, where the glass is seen edge on.
 * @param sky {{s0: number, s1: number, out0: number, out1: number} | null} where the skylight is, seen from
 *   this wall: from s0 to s1 metres along it and from out0 to out1 metres out from it
 */
export function wallShade(length: number, height: number, sky: WallSkylight | null = null): HTMLCanvasElement {
  const width = 256;
  const tall = 512;
  const canvas = canvasOf(width, tall);
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(width, tall);
  const data = image.data;
  const glass = sky ? { x0: sky.s0, x1: sky.s1, z0: sky.out0, z1: sky.out1, y: height } : null;
  const day = glass ? lightGrid(25, 25, (u, v) => fromSkylight(glass, u * length, v * height, 0, 0, 0, 1)) : null;
  for (let py = 0; py < tall; py += 1) {
    const up = (1 - (py + 0.5) / tall) * height;
    const base = 0.66 + 0.34 * smooth(0.02, 0.85, up);
    const top = 1 - 0.2 * smooth(height - 1.0, height, up);
    for (let px = 0; px < width; px += 1) {
      const along = ((px + 0.5) / width) * length;
      const corner = 0.74 + 0.26 * smooth(0, 1.0, Math.min(along, length - along));
      const value = Math.round(255 * base * top * corner);
      const i = (py * width + px) * 4;
      data[i] = value;
      data[i + 1] = day ? asByte(day.at(along / length, up / height)) : 128;
      data[i + 2] = value;
      data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

/** The same for the floor or the ceiling: darker along the walls, a touch lighter under the skylight. */
export function slabShade(roomX: number, roomZ: number, edge = 0.58, reach = 1.5): HTMLCanvasElement {
  const size = 256;
  const canvas = canvasOf(size);
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(size, size);
  const data = image.data;
  for (let py = 0; py < size; py += 1) {
    const z = ((py + 0.5) / size) * roomZ;
    for (let px = 0; px < size; px += 1) {
      const x = ((px + 0.5) / size) * roomX;
      const toWall = Math.min(x, roomX - x, z, roomZ - z);
      const middle = Math.exp(-(((x - roomX / 2) / (roomX * 0.24)) ** 2));
      const value = Math.round(255 * (edge + (1 - edge) * smooth(0, reach, toWall)) * (0.9 + 0.1 * middle));
      const i = (py * size + px) * 4;
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
      data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

/**
 * The same for one floor under every room and the passage between them: darker along each wall, lighter
 * under the skylights, and dim inside the passage, where light only falls in from the two ends.
 * The canvas covers the rectangle around all the rooms, north at the top and west on the left.
 * @param rooms {{cx: number, cz: number, x: number, z: number}[]}
 * @param passage {{x: number, south: number, north: number} | null}
 * @param walls {{x0: number, z0: number, x1: number, z1: number}[]} every wall as a line on the plan
 * @param benches {{x: number, z: number, turned: boolean}[]} the benches, each with an LED strip under its seat
 *
 * The green of the canvas is what the LED strips throw on the floor, as the square root of its strength (which
 * keeps the faint end smooth): a glow under every bench, and along the foot of both walls of the passage where strips run there.
 * The blue is the daylight that falls straight from each room's skylight, more or less than the floor's
 * average (128 is the average): a soft pool under the glass that fades into the corners. The passage carries
 * on from what its two mouths have.
 */
export function floorShade(rooms: readonly ShadeRoom[], passage: ShadePassage | null, walls: readonly Segment[], edge = 0.56, reach = 1.6, benches: readonly Bench[] = []): HTMLCanvasElement {
  const west = Math.min(...rooms.map((room) => room.cx - room.x / 2));
  const east = Math.max(...rooms.map((room) => room.cx + room.x / 2));
  const north = Math.min(...rooms.map((room) => room.cz - room.z / 2));
  const south = Math.max(...rooms.map((room) => room.cz + room.z / 2));
  const width = 256;
  const tall = Math.min(1024, Math.max(64, Math.round((width * (south - north)) / (east - west))));
  const canvas = canvasOf(width, tall);
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(width, tall);
  const data = image.data;
  const toLine = (x: number, z: number, wall: Segment) => {
    const dx = wall.x1 - wall.x0;
    const dz = wall.z1 - wall.z0;
    const along = Math.min(1, Math.max(0, ((x - wall.x0) * dx + (z - wall.z0) * dz) / (dx * dx + dz * dz || 1)));
    return Math.hypot(x - wall.x0 - dx * along, z - wall.z0 - dz * along);
  };
  // The rooms are all one size, so one pool of daylight serves each of them.
  const lit = rooms[0];
  const [glassX, glassZ] = openingIn(lit);
  const glass = { x0: -glassX, x1: glassX, z0: -glassZ, z1: glassZ, y: lit.h ?? 3.6 };
  const day = lightGrid(27, 31, (u, v) => fromSkylight(glass, (u - 0.5) * lit.x, 0, (v - 0.5) * lit.z, 0, 1, 0));
  for (let py = 0; py < tall; py += 1) {
    const z = north + ((py + 0.5) / tall) * (south - north);
    for (let px = 0; px < width; px += 1) {
      const x = west + ((px + 0.5) / width) * (east - west);
      // Whatever is in no room is the passage or the unseen floor behind its walls. That floor is shaded as
      // the passage is: the picture is read blurred, and a white patch behind a wall would shine out under it.
      const room = rooms.find((r) => Math.abs(x - r.cx) <= r.x / 2 && Math.abs(z - r.cz) <= r.z / 2);
      let toWall = Infinity;
      for (const wall of walls) toWall = Math.min(toWall, toLine(x, z, wall));
      let light = edge + (1 - edge) * smooth(0, reach, toWall);
      light *= room ? 0.9 + 0.1 * Math.exp(-(((x - room.cx) / (room.x * 0.24)) ** 2)) : 0.9;
      if (passage) {
        // How far inside the passage this is: counted back from its mouth out in a room.
        let inside: number;
        if (room) {
          const mouth = Math.abs(room.cz - passage.south) < Math.abs(room.cz - passage.north) ? passage.south : passage.north;
          inside = -toLine(x, z, { x0: -passage.x / 2, z0: mouth, x1: passage.x / 2, z1: mouth });
        } else {
          inside = Math.min(passage.south - z, z - passage.north);
        }
        // Painted walls throw the rooms' light on: with no lamp of its own such a passage is not as dark as one lined with lacquer or slats.
        light *= 1 - (passage.strips ? 0.55 : 0.4) * smooth(-0.9, 1.3, inside);
      }
      // The LED strips. Under a bench: brightest below the seat, gone half a metre out.
      let led = 0;
      for (const bench of benches) {
        const ox = Math.abs(x - bench.x) - (bench.turned ? 0.8 : 0.21);
        const oz = Math.abs(z - bench.z) - (bench.turned ? 0.21 : 0.8);
        const out = Math.hypot(Math.max(ox, 0), Math.max(oz, 0));
        led += 1 / (1 + (out / 0.2) ** 2);
      }
      if (passage?.strips) {
        // Along the foot of the passage's walls. Beyond a mouth the light falls only on the floor in front of
        // the wall it comes from, so it spills out of the doorway and not along the room's own wall. Behind the
        // lining (never seen) it carries on as it is in front, so no dark edge is read in under the wall.
        const inside = Math.min(passage.south - z, z - passage.north);
        const off = Math.abs(x) - passage.x / 2;
        const far = inside >= 0 ? Math.abs(off) : Math.hypot(off, inside);
        let line = 0.85 / (1 + (far / 0.2) ** 2) + 0.15 * Math.exp(-far / 0.8);
        const across = Math.abs(x) + passage.x / 2; // the strip along the other wall
        if (inside >= 0) line += 0.15 * Math.exp(-across / 0.8);
        if (inside < 0) line *= 1 - smooth(-0.08, 0.08, off);
        else if (off > 0) line *= smooth(0, 0.1, inside);
        led += line;
      }
      // The daylight of the room this is in, or of the nearest room at the place nearest to this.
      const near = room ?? rooms.reduce((best, r) => (Math.abs(z - r.cz) < Math.abs(z - best.cz) ? r : best));
      const i = (py * width + px) * 4;
      data[i] = Math.round(255 * light);
      data[i + 1] = Math.round(255 * Math.sqrt(Math.min(1, led)));
      data[i + 2] = asByte(day.at((x - near.cx) / near.x + 0.5, (z - near.cz) / near.z + 0.5));
      data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

/**
 * What the lamps throw on one wall, for the room to dim and colour as it likes. Red is the pool of the
 * ceiling spot over each work, sharper above it and trailing away below. Green is the glow from behind each
 * frame: bright where it comes out round the edge, fading over half a metre. Blue is the LED strip under a
 * bench that stands against the wall. Each is kept as the square root of its strength, which leaves the faint
 * end of a glow smooth. The canvas covers the wall as a visitor faces it, left to right and top to bottom.
 * @param works {{s: number, y: number, w: number, h: number}[]} the middle of each work (`s` metres along the
 *   wall, `y` up) and its size with the frame
 * @param benches {number[]} how far along the wall each bench against it stands
 */
export function wallLamps(length: number, height: number, works: readonly LampedWork[], benches: readonly number[] = []): HTMLCanvasElement {
  const perMetre = Math.min(60, 1024 / length);
  const width = Math.max(16, Math.round(length * perMetre));
  const tall = Math.max(16, Math.round(height * perMetre));
  const canvas = canvasOf(width, tall);
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(width, tall);
  const data = image.data;
  const lit = [new Float32Array(width * tall), new Float32Array(width * tall), new Float32Array(width * tall)];
  // Every pixel of the wall between two heights and two places along it, with where its middle is in metres.
  const over = (left: number, right: number, low: number, high: number, each: (i: number, along: number, up: number) => void) => {
    const px0 = Math.max(0, Math.floor(left * perMetre));
    const px1 = Math.min(width - 1, Math.ceil(right * perMetre));
    const py0 = Math.max(0, Math.floor((height - high) * perMetre));
    const py1 = Math.min(tall - 1, Math.ceil((height - low) * perMetre));
    for (let py = py0; py <= py1; py += 1) {
      const up = height - (py + 0.5) / perMetre;
      for (let px = px0; px <= px1; px += 1) each(py * width + px, (px + 0.5) / perMetre, up);
    }
  };
  for (const work of works) {
    const wide = work.w * 0.5 + 0.3;
    const above = work.h * 0.5 + 0.22;
    const under = work.h * 0.8 + 0.6;
    const middle = work.y + work.h * 0.08;
    over(work.s - wide * 2.7, work.s + wide * 2.7, middle - under * 2.7, middle + above * 2.7, (i, along, up) => {
      const dx = (along - work.s) / wide;
      const dy = (up - middle) / (up > middle ? above : under);
      lit[0][i] += Math.exp(-dx * dx - dy * dy);
    });
    over(work.s - work.w / 2 - 1.6, work.s + work.w / 2 + 1.6, work.y - work.h / 2 - 1.6, work.y + work.h / 2 + 1.6, (i, along, up) => {
      const ox = Math.abs(along - work.s) - work.w / 2;
      const oy = Math.abs(up - work.y) - work.h / 2;
      const out = Math.hypot(Math.max(ox, 0), Math.max(oy, 0));
      lit[1][i] += out <= 0 ? 1 : 0.74 / (1 + (out / 0.075) ** 2) + 0.26 * Math.exp(-out / 0.3);
    });
  }
  for (const s of benches) {
    over(s - 2.4, s + 2.4, 0, 1.4, (i, along, up) => {
      const out = Math.max(0, Math.abs(along - s) - 0.72);
      lit[2][i] += (0.5 / (1 + (out / 0.22) ** 2)) * Math.exp(-up / 0.24);
    });
  }
  for (let i = 0; i < width * tall; i += 1) {
    data[i * 4] = Math.round(255 * Math.sqrt(Math.min(1, lit[0][i])));
    data[i * 4 + 1] = Math.round(255 * Math.sqrt(Math.min(1, lit[1][i])));
    data[i * 4 + 2] = Math.round(255 * Math.sqrt(Math.min(1, lit[2][i])));
    data[i * 4 + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

/**
 * The light on the lining of the passage, for its two walls and its ceiling alike: the canvas runs the
 * length of the passage from left to right, brightest at the two mouths, a little darker along both edges.
 */
export function liningShade(length: number): HTMLCanvasElement {
  const width = 128;
  const tall = 64;
  const canvas = canvasOf(width, tall);
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(width, tall);
  const data = image.data;
  for (let py = 0; py < tall; py += 1) {
    const across = (py + 0.5) / tall;
    const rim = 0.8 + 0.2 * smooth(0, 0.22, Math.min(across, 1 - across));
    for (let px = 0; px < width; px += 1) {
      const along = ((px + 0.5) / width) * length;
      const inside = Math.min(along, length - along);
      const value = Math.round(255 * rim * (0.42 + 0.58 * Math.exp(-inside / 0.9)));
      const i = (py * width + px) * 4;
      data[i] = value;
      data[i + 1] = value;
      data[i + 2] = value;
      data[i + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Oak slats for the lining of the passage: eight upright battens with a dark gap between each, 48 cm of
 * wall by 96 cm. Repeats.
 */
export function slats(size = 512): HTMLCanvasElement {
  const canvas = canvasOf(size);
  const g = canvas.getContext("2d")!;
  const rnd = random(93);
  const count = 8;
  const pitch = size / count;
  const batten = Math.round(pitch * 0.72);
  g.fillStyle = "#15120f";
  g.fillRect(0, 0, size, size);
  for (let n = 0; n < count; n += 1) {
    // Each batten sits in the middle of its share, so the pattern reads the same from either end of the passage.
    const x = n * pitch + (pitch - batten) / 2;
    g.fillStyle = `hsl(${29 + rnd() * 4}, ${30 + rnd() * 8}%, ${54 + rnd() * 7}%)`;
    g.fillRect(x, 0, batten, size);
    // The grain runs up the batten.
    for (let s = 0; s < 22; s += 1) {
      const sx = x + 1 + rnd() * (batten - 2);
      const start = rnd() * size;
      const run = (0.2 + rnd() * 0.7) * size;
      g.strokeStyle = rnd() > 0.35 ? `rgba(92,62,32,${0.06 + rnd() * 0.12})` : `rgba(240,214,170,${0.05 + rnd() * 0.09})`;
      g.lineWidth = 0.6 + rnd() * 1.3;
      for (const oy of [-size, 0, size]) {
        g.beginPath();
        g.moveTo(sx, start + oy);
        g.lineTo(sx + (rnd() - 0.5) * 2, start + run + oy);
        g.stroke();
      }
    }
    // Each batten is rounded: brightest down its middle, in its own shade at both edges.
    const round = g.createLinearGradient(x, 0, x + batten, 0);
    round.addColorStop(0, "rgba(30,20,10,0.4)");
    round.addColorStop(0.22, "rgba(30,20,10,0)");
    round.addColorStop(0.78, "rgba(30,20,10,0)");
    round.addColorStop(1, "rgba(30,20,10,0.4)");
    g.fillStyle = round;
    g.fillRect(x, 0, batten, size);
    const lit = g.createLinearGradient(x, 0, x + batten, 0);
    lit.addColorStop(0.25, "rgba(255,240,214,0)");
    lit.addColorStop(0.5, "rgba(255,240,214,0.16)");
    lit.addColorStop(0.75, "rgba(255,240,214,0)");
    g.fillStyle = lit;
    g.fillRect(x, 0, batten, size);
  }
  grain(g, size, size, 5, rnd);
  return canvas;
}

/** Polished concrete, 4 m by 4 m, with the saw cuts of the slab on its edges. Repeats. */
export function concrete(size = 1024): HTMLCanvasElement {
  const canvas = canvasOf(size);
  const g = canvas.getContext("2d")!;
  const rnd = random(23);
  g.fillStyle = "#a9a59e";
  g.fillRect(0, 0, size, size);
  for (let i = 0; i < 260; i += 1) {
    const light = rnd() > 0.5;
    patch(g, size, rnd() * size, rnd() * size, size * (0.03 + rnd() * 0.16), light ? "rgba(214,210,203,0.09)" : "rgba(98,94,88,0.07)");
  }
  for (let i = 0; i < 520; i += 1) {
    patch(g, size, rnd() * size, rnd() * size, 1.5 + rnd() * 5, rnd() > 0.5 ? "rgba(70,67,62,0.14)" : "rgba(232,229,223,0.14)");
  }
  grain(g, size, size, 9, rnd);
  g.fillStyle = "rgba(60,57,53,0.5)";
  g.fillRect(0, 0, size, 2);
  g.fillRect(0, 0, 2, size);
  g.fillStyle = "rgba(240,238,233,0.16)";
  g.fillRect(0, 2, size, 1);
  g.fillRect(2, 0, 1, size);
  return canvas;
}

/** Oak boards 15 cm wide running up the canvas, 2.4 m by 2.4 m. Repeats. */
export function oak(size = 1024): HTMLCanvasElement {
  const canvas = canvasOf(size);
  const g = canvas.getContext("2d")!;
  const rnd = random(41);
  const boards = 16;
  const board = size / boards;
  for (let b = 0; b < boards; b += 1) {
    const x = b * board;
    // Two or three boards end to end in each row, with the cuts staggered.
    const cuts = [rnd() * size, rnd() * size, rnd() * size].slice(0, 2 + (rnd() > 0.6 ? 1 : 0)).sort((p, q) => p - q);
    cuts.forEach((from, n) => {
      const to = n + 1 < cuts.length ? cuts[n + 1] : cuts[0] + size;
      const lightness = 59 + rnd() * 6;
      g.fillStyle = `hsl(${30 + rnd() * 4}, ${30 + rnd() * 7}%, ${lightness}%)`;
      for (const oy of [-size, 0]) {
        g.fillRect(x, from + oy, board, to - from);
      }
      // The grain: long thin streaks down the board.
      for (let s = 0; s < 34; s += 1) {
        const sx = x + 1 + rnd() * (board - 2);
        const start = from + rnd() * (to - from);
        const run = (0.15 + rnd() * 0.6) * (to - from);
        const bend = (rnd() - 0.5) * 5;
        g.strokeStyle = rnd() > 0.3 ? `rgba(92,62,32,${0.05 + rnd() * 0.1})` : `rgba(240,214,170,${0.05 + rnd() * 0.08})`;
        g.lineWidth = 0.6 + rnd() * 1.4;
        for (const oy of [-size, 0, size]) {
          g.beginPath();
          g.moveTo(sx, start + oy);
          g.quadraticCurveTo(Math.min(x + board - 1, Math.max(x + 1, sx + bend)), start + run / 2 + oy, sx, start + run + oy);
          g.stroke();
        }
      }
      // The cut across the end of the board.
      g.fillStyle = "rgba(58,38,20,0.5)";
      for (const oy of [-size, 0, size]) g.fillRect(x, from + oy, board, 1.5);
    });
    g.fillStyle = "rgba(52,34,18,0.55)";
    g.fillRect(x, 0, 1.5, size);
    g.fillStyle = "rgba(250,232,200,0.12)";
    g.fillRect(x + 1.5, 0, 1, size);
  }
  grain(g, size, size, 6, rnd);
  return canvas;
}

/** Dark stone in slabs of 1.2 m, 2.4 m by 2.4 m. Repeats. */
export function stone(size = 1024): HTMLCanvasElement {
  const canvas = canvasOf(size);
  const g = canvas.getContext("2d")!;
  const rnd = random(59);
  const slab = size / 2;
  for (let sx = 0; sx < 2; sx += 1) {
    for (let sy = 0; sy < 2; sy += 1) {
      const tone = 50 + rnd() * 10;
      g.fillStyle = `rgb(${tone + 3},${tone + 1},${tone - 1})`;
      g.fillRect(sx * slab, sy * slab, slab, slab);
      g.save();
      g.beginPath();
      g.rect(sx * slab, sy * slab, slab, slab);
      g.clip();
      for (let i = 0; i < 44; i += 1) {
        const light = rnd() > 0.5;
        const radius = slab * (0.08 + rnd() * 0.3);
        const cx = sx * slab + rnd() * slab;
        const cy = sy * slab + rnd() * slab;
        const fill = g.createRadialGradient(cx, cy, 0, cx, cy, radius);
        fill.addColorStop(0, light ? "rgba(122,118,112,0.10)" : "rgba(18,17,16,0.14)");
        fill.addColorStop(1, light ? "rgba(122,118,112,0)" : "rgba(18,17,16,0)");
        g.fillStyle = fill;
        g.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      }
      // A few pale veins wandering across the slab.
      for (let v = 0; v < 5; v += 1) {
        let x = sx * slab + rnd() * slab;
        let y = sy * slab + rnd() * slab;
        let heading = rnd() * Math.PI * 2;
        g.strokeStyle = `rgba(206,200,190,${0.05 + rnd() * 0.09})`;
        g.lineWidth = 0.6 + rnd() * 1.2;
        g.beginPath();
        g.moveTo(x, y);
        for (let step = 0; step < 26; step += 1) {
          heading += (rnd() - 0.5) * 0.7;
          x += Math.cos(heading) * 14;
          y += Math.sin(heading) * 14;
          g.lineTo(x, y);
        }
        g.stroke();
      }
      g.restore();
    }
  }
  grain(g, size, size, 7, rnd);
  g.fillStyle = "rgba(14,13,12,0.75)";
  for (const at of [0, slab]) {
    g.fillRect(at, 0, 2, size);
    g.fillRect(0, at, size, 2);
  }
  return canvas;
}

// Smooth random numbers on a grid of `columns` by `rows` cells that repeats: read with a place from 0 to 1
// each way (or beyond: it comes round again).
function lattice(rnd: Random, columns: number, rows = columns): Read2D {
  const values = new Float32Array(columns * rows);
  for (let i = 0; i < values.length; i += 1) values[i] = rnd();
  return (u, v) => {
    const x = (u - Math.floor(u)) * columns;
    const y = (v - Math.floor(v)) * rows;
    const x0 = Math.floor(x) % columns;
    const y0 = Math.floor(y) % rows;
    const x1 = (x0 + 1) % columns;
    const y1 = (y0 + 1) % rows;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = values[y0 * columns + x0];
    const b = values[y0 * columns + x1];
    const c = values[y1 * columns + x0];
    const d = values[y1 * columns + x1];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

// Several of those laid over each other, each finer and fainter than the last, worked out once on a grid
// and read smoothly between its points: quick enough to ask at every pixel of a floor. From 0 to 1, 0.5 in
// the middle; it repeats after 1 each way.
function clouds(rnd: Random, cells = 4, layers = 4, grid = 128): Read2D {
  const table = new Float32Array(grid * grid);
  let weight = 1;
  let total = 0;
  for (let n = 0; n < layers; n += 1) {
    const read = lattice(rnd, cells * 2 ** n);
    for (let y = 0; y < grid; y += 1) {
      for (let x = 0; x < grid; x += 1) table[y * grid + x] += weight * read(x / grid, y / grid);
    }
    total += weight;
    weight *= 0.5;
  }
  for (let i = 0; i < table.length; i += 1) table[i] /= total;
  const last = grid - 1; // the grid is a power of two across
  return (u, v) => {
    const x = (u - Math.floor(u)) * grid;
    const y = (v - Math.floor(v)) * grid;
    const x0 = Math.floor(x) & last;
    const y0 = Math.floor(y) & last;
    const x1 = (x0 + 1) & last;
    const y1 = (y0 + 1) & last;
    const fx = x - Math.floor(x);
    const fy = y - Math.floor(y);
    const a = table[y0 * grid + x0];
    const b = table[y0 * grid + x1];
    const c = table[y1 * grid + x0];
    const d = table[y1 * grid + x1];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}

// The veins of a marble at one place in the block, counted in metres: 0 where there is none, 1 in the
// middle of a bold one. The stone is streaked one way: long soft grey clouds, and in them veins some 60 cm
// apart that waver gently as they run, each a thin line in a wider haze, coming and going along its length.
// Thinner ones branch off at a small angle here and there.
function veining(rnd: Random): Read2D {
  const cloud = clouds(rnd, 4, 4);
  // What turns a vein has to be smooth: a wander with fine detail in it makes scribbles, not veins.
  const drift = clouds(rnd, 3, 2);
  const c = 0.82;
  const s = 0.57;
  const c2 = 0.5;
  const s2 = 0.87;
  const gap = 0.62;
  const gap2 = 0.31;
  return (x, y) => {
    const u = x * c + y * s; // along the veins
    const v = y * c - x * s; // across them
    const streak = cloud(u / 3.6 + 0.11, v / 0.8 + 0.37);
    const there = smooth(0.4, 0.62, cloud(u / 2.6 + 0.31, v / 1.1 + 0.17));
    const bold = Math.abs(Math.sin(Math.PI * (v / gap + 1.5 * (drift(u / 2.7, v / 2.7) - 0.5)))) * (gap / Math.PI);
    const wide = 0.004 + 0.012 * there * streak;
    const core = bold < 0.05 ? Math.exp(-((bold / wide) ** 2)) * (0.12 + 0.6 * there) : 0;
    const haze = Math.exp(-((bold / 0.07) ** 2)) * 0.26 * smooth(0.3, 0.7, streak) * (0.35 + 0.65 * there);
    const u2 = x * c2 + y * s2;
    const v2 = y * c2 - x * s2;
    const fine = Math.abs(Math.sin(Math.PI * (v2 / gap2 + 1.2 * (drift(u2 / 1.9 + 0.6, v2 / 1.9 + 0.2) - 0.5)))) * (gap2 / Math.PI);
    const hair = fine < 0.03 ? Math.exp(-((fine / 0.005) ** 2)) * 0.3 * smooth(0.52, 0.7, cloud(u2 / 1.7 + 0.73, v2 / 0.9 + 0.41)) : 0;
    return Math.min(1, core + haze + hair + 0.16 * smooth(0.5, 0.85, streak));
  };
}

// A stone is worked out at half the canvas's size and drawn up to it: its veins are soft anyway, and a
// phone takes a quarter of the time over it. `fill` is handed the pixels to set and how many there are across.
function drawnUp(size: number, fill: (data: ImageDataArray, side: number) => void): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const half = size / 2;
  const small = canvasOf(half);
  const sg = small.getContext("2d")!;
  const image = sg.createImageData(half, half);
  fill(image.data, half);
  sg.putImageData(image, 0, 0);
  const canvas = canvasOf(size);
  const g = canvas.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(small, 0, 0, size, size);
  return [canvas, g];
}

/** White marble in slabs of 1.2 m by 0.6 m, each row half a slab along from the last; 2.4 m by 2.4 m. Repeats. */
export function marble(size = 1024): HTMLCanvasElement {
  const rnd = random(87);
  const vein = veining(rnd);
  const cloud = clouds(rnd, 6, 3);
  const across = 2;
  const rows = 4;
  // Every slab was cut from another place in the block, and is a touch lighter or darker than its neighbour.
  const slabs = Array.from({ length: across * rows }, () => ({ x: rnd() * 40, y: rnd() * 40, tone: (rnd() - 0.5) * 0.03, flip: rnd() > 0.5 ? 1 : -1 }));
  const [canvas, g] = drawnUp(size, (data, side) => {
    const wide = side / across;
    const tall = side / rows;
    const metres = 2.4 / side;
    for (let y = 0; y < side; y += 1) {
      const row = Math.floor(y / tall);
      const shift = (row % 2) * (wide / 2);
      for (let x = 0; x < side; x += 1) {
        const sx = (x + shift) % side;
        const slab = slabs[row * across + Math.floor(sx / wide)];
        const px = slab.x + slab.flip * (sx % wide) * metres;
        const py = slab.y + (y % tall) * metres;
        const veined = vein(px, py);
        const light = 1 + slab.tone + (cloud(px / 1.4, py / 1.4) - 0.5) * 0.09;
        const i = (y * side + x) * 4;
        data[i] = (236 - 96 * veined) * light;
        data[i + 1] = (235 - 91 * veined) * light;
        data[i + 2] = (231 - 80 * veined) * light;
        data[i + 3] = 255;
      }
    }
  });
  grain(g, size, size, 5, rnd);
  // The joints: a hairline between slabs.
  const wide = size / across;
  const tall = size / rows;
  g.fillStyle = "rgba(96,94,90,0.55)";
  for (let row = 0; row < rows; row += 1) {
    g.fillRect(0, row * tall, size, 1.5);
    for (let n = 0; n < across; n += 1) g.fillRect((n * wide + (row % 2) * (wide / 2)) % size, row * tall, 1.5, tall);
  }
  return canvas;
}

/** Stone tiles of 40 cm, pale and dark turn about; 3.2 m by 3.2 m. Repeats. Laid on the slant by the room. */
export function tiles(size = 1024): HTMLCanvasElement {
  const rnd = random(131);
  const vein = veining(rnd);
  const cloud = clouds(rnd, 6, 3);
  const count = 8;
  const cut = Array.from({ length: count * count }, () => ({ x: rnd() * 40, y: rnd() * 40, tone: (rnd() - 0.5) * 0.05, turned: rnd() > 0.5 }));
  const [canvas, g] = drawnUp(size, (data, side) => {
    const each = side / count;
    const metres = 3.2 / side;
    for (let y = 0; y < side; y += 1) {
      const ty = Math.floor(y / each);
      for (let x = 0; x < side; x += 1) {
        const tx = Math.floor(x / each);
        const tile = cut[ty * count + tx];
        const lx = (x % each) * metres;
        const ly = (y % each) * metres;
        const px = tile.x + (tile.turned ? ly : lx);
        const py = tile.y + (tile.turned ? lx : ly);
        const veined = vein(px, py);
        const light = 1 + tile.tone + (cloud(px / 1.1, py / 1.1) - 0.5) * 0.1;
        const i = (y * side + x) * 4;
        if ((tx + ty) % 2 === 0) {
          // A pale tile with faint grey veins.
          data[i] = (234 - 62 * veined) * light;
          data[i + 1] = (231 - 60 * veined) * light;
          data[i + 2] = (224 - 54 * veined) * light;
        } else {
          // A dark one with pale veins.
          data[i] = (43 + 110 * veined * veined) * light;
          data[i + 1] = (42 + 108 * veined * veined) * light;
          data[i + 2] = (43 + 104 * veined * veined) * light;
        }
        data[i + 3] = 255;
      }
    }
  });
  grain(g, size, size, 5, rnd);
  const each = size / count;
  g.fillStyle = "rgba(120,117,112,0.9)";
  for (let n = 0; n < count; n += 1) {
    g.fillRect(n * each - 1, 0, 2, size);
    g.fillRect(0, n * each - 1, size, 2);
  }
  g.fillRect(size - 1, 0, 1, size);
  g.fillRect(0, size - 1, size, 1);
  return canvas;
}

/**
 * Oak blocks of 12 cm by 60 cm laid in a herringbone: the end of each block against the side of the next;
 * 2.4 m by 2.4 m. Repeats. Laid on the slant by the room, so its points run down the room.
 */
export function parquet(size = 1024): HTMLCanvasElement {
  const canvas = canvasOf(size);
  const g = canvas.getContext("2d")!;
  const cells = 20; // across the canvas, each a block's width
  const long = 5; // a block is this many cells long
  const cell = size / cells;
  const block = (i: number, j: number, lying: boolean) => {
    // The same block wherever it is drawn again across an edge of the canvas.
    const rnd = random(1009 + ((((i % cells) + cells) % cells) * cells + (((j % cells) + cells) % cells)) * 2 + (lying ? 1 : 0));
    const x = i * cell;
    const y = j * cell;
    const w = (lying ? long : 1) * cell;
    const h = (lying ? 1 : long) * cell;
    if (x >= size || y >= size || x + w <= 0 || y + h <= 0) return;
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    // The grain of the two ways catches the light differently: one way is a shade lighter than the other.
    g.fillStyle = `hsl(${29 + rnd() * 5}, ${32 + rnd() * 8}%, ${(lying ? 57 : 53) + rnd() * 8}%)`;
    g.fillRect(x, y, w, h);
    const length = lying ? w : h;
    const width = lying ? h : w;
    for (let s = 0; s < 26; s += 1) {
      const across = 1 + rnd() * (width - 2);
      const start = rnd() * length * 0.8;
      const run = (0.2 + rnd() * 0.7) * length;
      const bend = (rnd() - 0.5) * 4;
      g.strokeStyle = rnd() > 0.3 ? `rgba(92,62,32,${0.05 + rnd() * 0.11})` : `rgba(240,214,170,${0.05 + rnd() * 0.08})`;
      g.lineWidth = 0.6 + rnd() * 1.3;
      g.beginPath();
      if (lying) {
        g.moveTo(x + start, y + across);
        g.quadraticCurveTo(x + start + run / 2, y + across + bend, x + start + run, y + across);
      } else {
        g.moveTo(x + across, y + start);
        g.quadraticCurveTo(x + across + bend, y + start + run / 2, x + across, y + start + run);
      }
      g.stroke();
    }
    g.restore();
    // The joint round the block: dark, with a light arris inside it on two sides.
    g.strokeStyle = "rgba(50,32,16,0.6)";
    g.lineWidth = 1.3;
    g.strokeRect(x, y, w, h);
    g.fillStyle = "rgba(250,232,200,0.1)";
    g.fillRect(x + 1.2, y + 1.2, w - 2.4, 1);
    g.fillRect(x + 1.2, y + 1.2, 1, h - 2.4);
  };
  // A cell belongs to a lying block where its column less its row, counted round twice a block's length,
  // is under one length, and to a standing block otherwise: that is the whole of a herringbone.
  const round = 2 * long;
  for (let j = -round; j < cells + round; j += 1) {
    for (let i = -round; i < cells + round; i += 1) {
      const d = (((i - j) % round) + round) % round;
      if (d === 0) block(i, j, true);
      if (d === round - 1) block(i, j, false);
    }
  }
  const rnd = random(1008);
  grain(g, size, size, 6, rnd);
  return canvas;
}

/** One plain colour: a floor that is all mirror has nothing of its own to show. */
export function flat(colour = "#b8b8b4"): HTMLCanvasElement {
  const canvas = canvasOf(4);
  const g = canvas.getContext("2d")!;
  g.fillStyle = colour;
  g.fillRect(0, 0, 4, 4);
  return canvas;
}

/**
 * What makes a surface uneven, one thing in each colour of a canvas that repeats; 128 is even. Red and green
 * are the slopes of a trowelled wall as light along the wall shows them: red the slopes that face up (lit
 * from above, dark from below), green the slopes that face one side. Blue is slow cloudiness, for the polish
 * of a floor. On a wall the canvas covers 1.6 m each way.
 */
export function detail(size = 512): HTMLCanvasElement {
  const rnd = random(301);
  // Random numbers on a grid that repeats, read smoothly in between.
  const lattice = (columns: number, rows: number): Read2D => {
    const values = new Float32Array(columns * rows);
    for (let i = 0; i < values.length; i += 1) values[i] = rnd();
    return (u, v) => {
      const x = u * columns;
      const y = v * rows;
      const x0 = Math.floor(x);
      const y0 = Math.floor(y);
      const fx = x - x0;
      const fy = y - y0;
      const sx = fx * fx * (3 - 2 * fx);
      const sy = fy * fy * (3 - 2 * fy);
      const a = values[(y0 % rows) * columns + (x0 % columns)];
      const b = values[(y0 % rows) * columns + ((x0 + 1) % columns)];
      const c = values[((y0 + 1) % rows) * columns + (x0 % columns)];
      const d = values[((y0 + 1) % rows) * columns + ((x0 + 1) % columns)];
      return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
    };
  };
  const layers = (list: [number, number, number][]): Layer[] => list.map(([columns, rows, weight]) => ({ read: lattice(columns, rows), weight }));
  // A trowel is drawn along the wall, so its marks are long and lie flat; the finest layer is the sand in the plaster.
  const strokes = layers([[5, 16, 1], [11, 38, 0.62], [26, 76, 0.4], [70, 128, 0.24], [200, 200, 0.1]]);
  const clouds = layers([[3, 3, 1], [7, 7, 0.55], [15, 15, 0.3]]);
  const sumOf = (list: readonly Layer[], u: number, v: number) => list.reduce((sum, layer) => sum + layer.weight * layer.read(u, v), 0);
  const height = new Float32Array(size * size);
  const cloud = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      height[y * size + x] = sumOf(strokes, x / size, y / size);
      cloud[y * size + x] = sumOf(clouds, x / size, y / size);
    }
  }
  const up = new Float32Array(size * size);
  const sideways = new Float32Array(size * size);
  let spread = 0;
  let cloudMean = 0;
  let cloudSpread = 0;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const i = y * size + x;
      // The canvas is laid on the wall with its first row at the top: the row below is lower on the wall.
      up[i] = height[((y + 1) % size) * size + x] - height[((y + size - 1) % size) * size + x];
      sideways[i] = height[y * size + ((x + 1) % size)] - height[y * size + ((x + size - 1) % size)];
      spread += up[i] * up[i] + sideways[i] * sideways[i];
      cloudMean += cloud[i];
    }
  }
  spread = Math.sqrt(spread / (2 * size * size)) || 1;
  cloudMean /= size * size;
  for (let i = 0; i < size * size; i += 1) cloudSpread += (cloud[i] - cloudMean) ** 2;
  cloudSpread = Math.sqrt(cloudSpread / (size * size)) || 1;
  const canvas = canvasOf(size);
  const g = canvas.getContext("2d")!;
  const image = g.createImageData(size, size);
  const data = image.data;
  const byte = (value: number) => Math.round(255 * Math.min(1, Math.max(0, 0.5 + value / 6)));
  for (let i = 0; i < size * size; i += 1) {
    data[i * 4] = byte(up[i] / spread);
    data[i * 4 + 1] = byte(sideways[i] / spread);
    data[i * 4 + 2] = byte((cloud[i] - cloudMean) / cloudSpread);
    data[i * 4 + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

/** The seat of a bench: three staves of dark oiled oak side by side, the grain running along the canvas. */
export function plank(): HTMLCanvasElement {
  const width = 512;
  const height = 192;
  const staves = 3;
  const canvas = canvasOf(width, height);
  const g = canvas.getContext("2d")!;
  const rnd = random(143);
  const tall = height / staves;
  for (let n = 0; n < staves; n += 1) {
    const top = n * tall;
    g.save();
    g.beginPath();
    g.rect(0, top, width, tall);
    g.clip();
    g.fillStyle = `hsl(${25 + rnd() * 3}, ${40 + rnd() * 4}%, ${21.5 + rnd() * 2}%)`;
    g.fillRect(0, top, width, tall);
    // Broad slow figure first, then the fine lines of the grain.
    for (let i = 0; i < 4; i += 1) {
      const y = top + rnd() * tall;
      const band = g.createLinearGradient(0, y - 9, 0, y + 9);
      const tone = rnd() > 0.5 ? "20,11,5" : "150,104,62";
      band.addColorStop(0, `rgba(${tone},0)`);
      band.addColorStop(0.5, `rgba(${tone},${0.04 + rnd() * 0.06})`);
      band.addColorStop(1, `rgba(${tone},0)`);
      g.fillStyle = band;
      g.fillRect(0, y - 9, width, 18);
    }
    for (let i = 0; i < 60; i += 1) {
      const y = top + rnd() * tall;
      const lift = (rnd() - 0.5) * 5;
      g.strokeStyle = rnd() > 0.42 ? `rgba(24,13,6,${0.05 + rnd() * 0.12})` : `rgba(176,128,82,${0.03 + rnd() * 0.07})`;
      g.lineWidth = 0.4 + rnd() * 0.9;
      g.beginPath();
      g.moveTo(-2, y);
      g.bezierCurveTo(width * 0.3, y + lift, width * 0.65, y - lift, width + 2, y + (rnd() - 0.5) * 3);
      g.stroke();
    }
    g.restore();
    // The joint to the next stave.
    if (n > 0) {
      g.fillStyle = "rgba(10,6,3,0.5)";
      g.fillRect(0, top - 0.6, width, 1.2);
    }
  }
  grain(g, width, height, 7, rnd);
  return canvas;
}

/** Oak for a frame or a bench: the grain runs along the canvas, so it may be stretched along a bar. */
export function oakStrip(): HTMLCanvasElement {
  const width = 256;
  const height = 64;
  const canvas = canvasOf(width, height);
  const g = canvas.getContext("2d")!;
  const rnd = random(77);
  g.fillStyle = "#b39a7c";
  g.fillRect(0, 0, width, height);
  for (let i = 0; i < 70; i += 1) {
    const y = rnd() * height;
    g.strokeStyle = rnd() > 0.35 ? `rgba(92,70,46,${0.06 + rnd() * 0.15})` : `rgba(232,214,184,${0.06 + rnd() * 0.12})`;
    g.lineWidth = 0.5 + rnd() * 1.6;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(width * 0.3, y + (rnd() - 0.5) * 3, width * 0.7, y + (rnd() - 0.5) * 3, width, y);
    g.stroke();
  }
  return canvas;
}

function wrapLines(g: Pick<CanvasRenderingContext2D, "measureText">, text: string, most: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (line && g.measureText(next).width > most) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** A line that ends on "of", "on" or "og" leaves it hanging: a small word belongs to what follows. */
const hangs = (line: string) => /(^|\s)\p{Ll}{1,3}$/u.test(line);
/**
 * Lines as a typesetter breaks them, and no more of them than it takes: about as long as each other, but for the last, which may be shorter; ended after a comma or before a small word
 * rather than within a phrase; and with no small word left hanging. A line broken where the card ends, with a single word under it, is seen at once for a machine's.
 */
function setLines(g: Pick<CanvasRenderingContext2D, "measureText">, text: string, most: number): string[] {
  const words = text.split(" "), { length } = wrapLines(g, text, most);
  if (length < 2) return [text];
  const even = g.measureText(text).width / length;
  const found = new Map<number, { cost: number; lines: string[] }>();
  const from = (start: number, left: number): { cost: number; lines: string[] } => {
    const key = start * length + left, known = found.get(key);
    if (known) return known;
    let best: { cost: number; lines: string[] } = { cost: Infinity, lines: [] };
    for (let end = left ? start + 1 : words.length; end <= words.length - left; end++) {
      const line = words.slice(start, end).join(" "), wide = g.measureText(line).width;
      if (wide > most && end > start + 1) break;
      const rest = left ? from(end, left - 1) : { cost: 0, lines: [] }, ends = !left ? 0 : hangs(line) ? 0.2 : /[,;:)\u2013]$/.test(line) ? -0.1 : hangs(words[end]) ? -0.06 : 0;
      const cost = ((wide - even) / most) ** 2 * (left || wide > even ? 1 : 0.4) + ends + rest.cost;
      if (cost < best.cost) best = { cost, lines: [line, ...rest.lines] };
    }
    found.set(key, best);
    return best;
  };
  return from(0, length - 1).lines;
}

/** How a label is painted: so many dots across a card, its paper, a line round it, the ink of what comes first, of the rest and of a price, how far that ink spreads, whether our own typeface is there, and whether it is for the ordinary look. */
export interface PlaqueStyle { wide: number; paper: string; rim: string | null; inks: readonly [string, string, string]; spreads: number; ours: boolean; ordinary?: boolean }
const PAINTED: PlaqueStyle = { wide: 320, paper: "#f6f3ec", rim: "rgba(60,52,44,0.25)", inks: ["#1f1c18", "#4a433b", "#4a433b"], spreads: 0, ours: false, ordinary: true };
/** In a room whose owner has the photoreal look on they are set as that has them from the start: no word changes its place when it comes in. */
export const painted = (photoreal: boolean): PlaqueStyle => (photoreal ? { ...PAINTED, inks: ["#1f1c18", "#4a433b", "#5e564c"], ordinary: false } : PAINTED);
/** For the photoreal look (D1080). Finer the fewer there are; the light gives the card its edge. Its white is not the wall's, and a printer's black on it is a dark grey. */
export const printed = (count: number, ours: boolean): PlaqueStyle => ({ wide: count > 40 ? 320 : count > 16 ? 480 : 640, paper: "#f8f6f1", rim: null, inks: ["#2a2623", "#322e2a", "#4d4741"], spreads: 0.55, ours });

/** The plain grotesque that every device has, or its twin. */
const PLAIN = '"Helvetica Neue", Helvetica, Arial, sans-serif';
/**
 * What a room's labels are set in. `heavy`: how heavy the line is that comes first, and `inked`: how much more ink it has, in sizes of its type, where the typeface has one weight only, in which a
 * title that comes first is in italics instead; `slants`: whether it has these; `grows`: how much larger it is set than a grotesque, to be read from as far, where its small letters are lower;
 * `ordinary`: for the ordinary look, whose labels are set as they always were (`setOrdinary()`).
 */
export interface LabelType { family: string; heavy: number; inked: number; slants: boolean; grows: number; ordinary?: boolean }
/**
 * A store's own typeface, or without one the photoreal look's (`ours`, `label-type.ts`): a museum's face that no computer has as its default, by which every other label is known for a computer's.
 * Where that is not there, `PLAIN`. `light`: the store's has no bold.
 */
export const labelType = (body: string, ours = false, light = false): LabelType =>
  hasNoType(body)
    ? ours
      ? { family: `"${LABEL_FACE}", Georgia, serif`, heavy: 400, inked: 0.016, slants: true, grows: 1.2 }
      : { family: PLAIN, heavy: 600, inked: 0, slants: true, grows: 1 }
    : { family: body, heavy: light ? 400 : 600, inked: light ? 0.016 : 0, slants: false, grows: 1 };
/** The ordinary look's, which owners were promised stays as it is: the store's own typeface, its title in whatever stands for a bold, or the plain grotesque. */
export const ordinaryType = (body: string): LabelType =>
  ({ family: /^\s*["']?(sans-serif|system-ui|ui-sans-serif|-apple-system|arial|helvetica)["']?\s*(,|$)/i.test(body) ? PLAIN : body, heavy: 600, inked: 0, slants: false, grows: 1, ordinary: true });

/**
 * A label's card, in parts of which 320 make the widest (`PLAQUE.wide`): the widths a house cuts its cards in, how high one may be, and how low for its width; and how far in from its edge the
 * words stand.
 */
const CARD = { wides: [210, 246, 283, 320], high: 200, least: 0.4, edge: 21 };
/**
 * Its type, in the same parts: that of a title alone, of a maker's name and the title under it, of the rest and of a price; how far one line lies under the last, in sizes of its type, for the first
 * two and for the rest; and how far one group of lines stands off another, in sizes of the third: a price that has nothing but the title over it stands a whole line off that. It is no less than
 * `least` as large where a card would be too full; and `dear` is what a line broken in all of a room's labels costs, as a share of the widest card.
 */
const TYPE = { title: 21, named: 19, line: 16, price: 14, leads: [1.16, 1.28], air: 0.62, least: 0.6, dear: 0.7 } as const;

/** Words of one line of a label that are set alike: their type and its size, which of its inks they are in, how far in they begin and how low they stand. */
export interface PlaqueLine { text: string; font: string; size: number; ink: 0 | 1 | 2; from: number; at: number }
type Pen = Pick<CanvasRenderingContext2D, "measureText" | "font">;

const MONEY = /\p{Sc}|(^|[\s\d])([Kk][Rr]|z\u0142|K\u010d|Ft|lei|\u043b\u0432)\.?($|[\s\d])|(^|\s)[A-Z]{3}\s?\d|\d\s?[A-Z]{3}$/u;
/** Whether a line says what a thing costs. */
export const costs = (line: string) => /\d/.test(line) && MONEY.test(line);

/** A year, or what is said of one, at the end of a line that says what a work is made of. */
const YEAR = /, (?=[^,]{0,12}\d{4}(?:s|[\u2013/-]\d{2,4})?$)/;
/** A label's words in a museum's order: who made the work, where a name comes first, and when; what it is; and what it costs. */
function plaqueGroups(lines: readonly string[]): { name: string[]; year: string; facts: string[]; price: string[] } {
  const facts = lines.filter((line) => !costs(line)), dated = facts.findIndex((line) => YEAR.test(line));
  const [fact, year = ""] = dated < 0 ? [""] : facts[dated].split(YEAR);
  if (year) facts[dated] = fact;
  return { name: facts.length > 1 && !/\d/.test(facts[0]) ? facts.splice(0, 1) : [], year, facts, price: lines.filter(costs) };
}

/** What a label set on a card comes to: `setPlaque()`. */
interface PlaqueSet { rows: PlaqueLine[]; high: number; broken: number; fits: boolean }
/** Its type in the ordinary look, as in `TYPE`; `name`: how far a name stands off the title. */
const ORDINARY = { title: 21, line: 16, leads: [1.16, 1.3], name: 0.12, air: 0.65 } as const;
/** The same for the ordinary look: the title first, heavy, then a maker's name, what the work is with its year by itself, and what it costs, all of one size and ink. */
function setOrdinary(g: Pen, { title, lines }: PlaqueEntry, { family, heavy }: LabelType, wide: number, share: number): PlaqueSet {
  const rows: PlaqueLine[] = [], most = wide - 2 * CARD.edge, small = ORDINARY.line * share;
  let at = CARD.edge, broken = 0, fits = true;
  const write = (words: string[], ink: 0 | 1) => {
    const size = ink ? small : ORDINARY.title * share, font = `${ink ? 400 : heavy} ${size.toFixed(2)}px ${family}`;
    g.font = font;
    // A number, such as a price, stays with the word before it.
    const parts = words.flatMap((line) => setLines(g, line.trim().replace(/\s+/g, " ").replace(/ (?=[\d.,\u2013/-]+$)/, "\u00a0"), most)).map((part) => part.replaceAll("\u00a0", " "));
    broken += parts.length - words.length;
    for (const text of parts) {
      // A mark that opens a line stands in the margin, and its letters under the others.
      const mark = /^["'(\u00ab\u2018\u201c\u201e\u2039]+/.exec(text)?.[0];
      at += size * (rows.length ? ORDINARY.leads[ink] : 0.72);
      rows.push({ text, font, size, ink, from: CARD.edge - (mark ? g.measureText(mark).width : 0), at });
      fits &&= g.measureText(text).width <= most;
    }
  };
  const facts = lines.filter((line) => !costs(line)).flatMap((line) => line.split(YEAR)), price = lines.filter(costs);
  const name = facts.length > 1 && !/\d/.test(facts[0]) ? facts.splice(0, 1) : [];
  write([title], 0);
  at += ORDINARY.name * small;
  write(name, 1);
  if (facts.length > 0) at += ORDINARY.air * small;
  write(facts, 1);
  const last = rows.length;
  if (price.length > 0) at += ORDINARY.air * small;
  write(price, 1);
  const foot = CARD.edge + 0.1 * small, high = Math.max(at + foot, CARD.least * wide);
  for (const row of rows.slice(last)) row.at += high - at - foot;
  return { rows, high: Math.min(high, CARD.high), broken, fits: fits && high <= CARD.high };
}

/** A label set in type of one size on a card so wide: its words, how high the card is cut for them, how many lines there are only because one was broken, and whether the card holds them all. */
function setPlaque(g: Pen, { title, lines }: PlaqueEntry, type: LabelType, wide: number, share: number): PlaqueSet {
  if (type.ordinary) return setOrdinary(g, { title, lines }, type, wide, share);
  const { name, year, facts, price } = plaqueGroups(lines);
  const rows: PlaqueLine[] = [], most = wide - 2 * CARD.edge, small = TYPE.line * share * type.grows;
  let at = CARD.edge, broken = 0, fits = true;
  // `last`: what ends the last of these lines and is set upright.
  const write = (words: string[], look: "name" | "title" | "line" | "price", last = "") => {
    const heads = look === "name" || look === "title", first = heads && !rows.length, size = share * type.grows * (heads ? (name.length ? TYPE.named : TYPE.title) : TYPE[look]);
    const upright = `400 ${size.toFixed(2)}px ${type.family}`, slanted = look === "title" && type.slants && (!first || type.inked > 0);
    const font = slanted ? `italic ${upright}` : first ? `${type.heavy}${upright.slice(3)}` : upright;
    g.font = font;
    // A number stays with the word before it, in "Plate 7" as in a price, and what is said of a year with that.
    const parts = words.flatMap((line, i) => setLines(g, (line.trim().replace(/\s+/g, " ") + (last && i === words.length - 1 ? `, ${last.replaceAll(" ", "\u00a0")}` : "")).replace(/ (?=\d[\d.,\u2013/-]*(?: |$))/g, "\u00a0"), most));
    broken += parts.length - words.length;
    for (const [i, part] of parts.entries()) {
      const text = part.replaceAll("\u00a0", " "), set = last && i === parts.length - 1 ? text.slice(0, -last.length) : text;
      g.font = font;
      // A small mark that opens a line stands in the margin, and its letters under the others; a bracket is as high as a letter, and stands under them itself.
      const mark = /^["'\u00ab\u2018\u201c\u201e\u2039]+/.exec(text)?.[0], from = CARD.edge - (mark ? g.measureText(mark).width : 0);
      let long = g.measureText(set).width;
      at += size * (rows.length ? TYPE.leads[heads ? 0 : 1] : 0.72);
      if (set) rows.push({ text: set, font, size, ink: first ? 0 : look === "price" ? 2 : 1, from, at });
      if (set !== text) {
        g.font = upright;
        rows.push({ text: last, font: upright, size, ink: 1, from: from + long, at });
        long += g.measureText(last).width;
      }
      fits &&= long <= most;
    }
  };
  write(name, "name");
  write([title], "title", year);
  if (facts.length > 0) at += TYPE.air * small;
  write(facts, "line");
  const last = rows.length;
  if (price.length > 0) at += (facts.length > 0 ? TYPE.air : 1) * small;
  write(price, "price");
  // A card with few words is still a card: its price then stands at its foot.
  const foot = CARD.edge + 0.1 * small, high = Math.max(at + foot, CARD.least * wide);
  for (const row of rows.slice(last)) row.at += high - at - foot;
  return { rows, high: Math.min(high, CARD.high), broken, fits: fits && high <= CARD.high };
}

/**
 * How wide the cards of a room are: one width for them all, as one house cuts them, and no wider than their words need, a few lines broken here and there. A label with too many words for its
 * card is set smaller by itself (`plaqueWords`), which costs as much as two lines broken.
 */
export function plaqueWide(g: Pen, entries: readonly PlaqueEntry[], type: LabelType): number {
  const costOf = (wide: number) => entries.reduce((sum, entry) => ((set) => sum + set.broken + (set.fits ? 0 : 2))(setPlaque(g, entry, type, wide, 1)), 0);
  const all = CARD.wides.map((wide) => ({ wide, cost: wide / CARD.high + (TYPE.dear * costOf(wide)) / entries.length }));
  return all.reduce((best, one) => (one.cost < best.cost ? one : best), { wide: CARD.wides.at(-1)!, cost: Infinity }).wide;
}

/** A label's words line by line, and how high its card is cut for them; set smaller than the room's others where they would be too many for it. */
export function plaqueWords(g: Pen, entry: PlaqueEntry, type: LabelType, wide = CARD.wides.at(-1)!): { rows: PlaqueLine[]; high: number } {
  let share = 1, set = setPlaque(g, entry, type, wide, share);
  while (!set.fits && share > TYPE.least) set = setPlaque(g, entry, type, wide, (share -= 0.05));
  return { high: set.high, rows: set.rows.filter(({ at }) => at < CARD.high - 6) };
}

/**
 * One sheet with every wall plaque on it. Returns the canvas and, for each plaque, the part of the sheet it takes (u0, v0, u1, v1 with v upward) so one flat shape can show them all, and its
 * card's own size in metres.
 * @param entries {{title: string, lines: string[]}[]}
 */
export function plaques(entries: readonly PlaqueEntry[], fonts: Pick<Fonts, "body">, style = PAINTED): PlaqueSheet {
  const [cellW, cellH] = [CARD.wides.at(-1)!, CARD.high];
  const fine = style.wide / cellW;
  const columns = Math.min(4, Math.max(1, entries.length));
  const rows = Math.ceil(entries.length / columns);
  const canvas = canvasOf(columns * cellW * fine, rows * cellH * fine);
  const g = canvas.getContext("2d")!, type = style.ordinary ? ordinaryType(fonts.body) : labelType(fonts.body, style.ours, lacksBold(fonts.body)), wide = plaqueWide(g, entries, type);
  g.scale(fine, fine);
  const cells = entries.map((entry, i): PlaqueCell => {
    const x = (i % columns) * cellW;
    const y = Math.floor(i / columns) * cellH;
    const { rows: words, high } = plaqueWords(g, entry, type, wide);
    // What is cut off is painted as well: seen from afar the sheet is read coarsely, and nothing dark may come in over a card's edge.
    g.fillStyle = style.paper;
    g.fillRect(x, y, cellW, cellH);
    if (style.rim) {
      g.strokeStyle = style.rim;
      g.lineWidth = 2;
      g.strokeRect(x + 1, y + 1, wide - 2, high - 2);
    }
    g.textBaseline = "alphabetic";
    // Ink spreads in paper: print is a hair bolder than its type, and from across a room still told as writing.
    g.lineJoin = "round";
    for (const { text, font, size, ink, from, at } of words) {
      g.font = font;
      g.fillStyle = g.strokeStyle = style.inks[ink];
      g.fillText(text, x + from, y + at);
      g.lineWidth = style.spreads + (ink ? 0 : type.inked * size);
      if (g.lineWidth) g.strokeText(text, x + from, y + at);
    }
    const metres = PLAQUE.wide / cellW;
    return {
      u0: x / (columns * cellW),
      u1: (x + wide) / (columns * cellW),
      v0: 1 - (y + high) / (rows * cellH),
      v1: 1 - y / (rows * cellH),
      size: [wide * metres, high * metres],
    };
  });
  return { canvas, cells };
}

/**
 * The sticker on a sold work (D1052): the owner's words in white on a pill of the sticker's colour, clear around it. As wide as its
 * words need, so a long word is not squeezed.
 */
export function sticker(text: string, colour: string, fonts: Pick<Fonts, "body">): { canvas: HTMLCanvasElement; aspect: number } {
  const height = 128;
  const font = `500 60px ${fonts.body}`;
  const probe = canvasOf(8).getContext("2d")!;
  probe.font = font;
  const width = Math.min(1536, Math.ceil(probe.measureText(text).width) + 124);
  const canvas = canvasOf(width, height);
  const g = canvas.getContext("2d")!;
  const radius = height * (0.5 - STICKER.clear);
  g.fillStyle = colour;
  g.beginPath();
  g.arc(height / 2, height / 2, radius, Math.PI / 2, Math.PI * 1.5);
  g.arc(width - height / 2, height / 2, radius, -Math.PI / 2, Math.PI / 2);
  g.closePath();
  g.fill();
  g.fillStyle = "#ffffff";
  g.font = font;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, width / 2, height / 2 + 3, width - 64);
  return { canvas, aspect: width / height };
}

/** The same for a wall's lettering: so large, a browser's own serif or sans-serif is known at once for what it is. A sign-maker without other orders cuts this one, and every system has it or its twin. */
export const signType = (font: string) => (hasNoType(font) ? PLAIN : font);

/** Letters that stand each by itself, as those of many scripts do not. */
const standsAlone = (words: string) => /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\P{L}]*$/u.test(words);

/** The line under it: in capitals, its letters apart, and in cut film further still. There the letters of a script that joins them, or has no capitals, are left as they are. */
export const spread = (line: string, cut: boolean) => (cut && !standsAlone(line) ? line : line.toUpperCase().split("").join("\u200a".repeat(cut ? 5 : 3)));

/**
 * The store's name as lettering for the wall a visitor arrives by: white on clear, to be tinted. `cut`: for the photoreal look (D1080), as a sign-maker sets it, a large line's letters closer
 * together than a page has them, and the small one's lighter and further apart. Letters that join are left as they are.
 */
export function lettering(name: string, line: string | undefined, fonts: Fonts, cut = false): Lettering {
  const width = 1536;
  const height = 420;
  const canvas = canvasOf(width, height);
  const g = canvas.getContext("2d")!;
  g.fillStyle = "#ffffff";
  g.textAlign = "center";
  g.textBaseline = "alphabetic";
  let size = cut ? 190 : 210;
  const large = () => {
    g.font = `500 ${size}px ${cut ? signType(fonts.display) : fonts.display}`;
    if (cut && standsAlone(name)) g.letterSpacing = `${(-0.022 * size).toFixed(1)}px`;
  };
  large();
  while (g.measureText(name).width > width - 80 && size > 60) {
    size -= 10;
    large();
  }
  g.fillText(name, width / 2, 250);
  if (line) {
    if (cut) g.letterSpacing = "0px";
    g.font = cut ? `300 42px ${signType(fonts.body)}` : `400 46px ${fonts.body}`;
    g.fillText(spread(line, cut), width / 2, cut ? 354 : 350);
  }
  return { canvas, aspect: width / height };
}

/** The ring that shows where a tap on the floor will take the visitor. */
export function ring(): HTMLCanvasElement {
  const size = 128;
  const canvas = canvasOf(size);
  const g = canvas.getContext("2d")!;
  g.strokeStyle = "rgba(255,255,255,0.95)";
  g.lineWidth = 5;
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2 - 10, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = "rgba(255,255,255,0.22)";
  g.beginPath();
  g.arc(size / 2, size / 2, size / 2 - 13, 0, Math.PI * 2);
  g.fill();
  return canvas;
}
