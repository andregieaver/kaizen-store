// The room's sheets (`solid.ts`) laid out on one square sheet of light: every wall, frame and lamp is cut into plain rectangles, and each
// has a rectangle of its own on that sheet, whose samples say how much light falls there. The tracer fills it, the browser reads it.
//
// The outermost samples of a rectangle lie exactly on its edges, and rectangles cut from one wall share those on the edge between them, so no
// seam shows and nothing is ever read from a neighbour. Round a work the samples stand closer: it is where a visitor stands close.

import { cross, long, times } from "./solid";
import type { Sheet, Solid, SpotLamp, StripLamp, Stuff } from "./solid";
import { STUFFS } from "./solid";
import type { Pair, Triple } from "./options";

/** A rectangle of the room with its place on the sheet of light: `rect` is where its samples start and how many there are each way (none for a piece that is not lit). */
export interface Piece {
  stuff: Stuff;
  o: Triple;
  u: Triple;
  v: Triple;
  at: [number, number, number, number];
  work: number;
  /** For a disc or a ring: how much of its middle is missing, as a share of its radius. Else -1. */
  hole: number;
  rect: [number, number, number, number] | null;
}

/** All a visitor's browser needs beside the light itself, and all the tracer needs beside the sky: kept with the light, so a later change of the room's measures never meets an older light. */
export interface LitRoom {
  version: number;
  size: number;
  pieces: Piece[];
  shut: Pick<Piece, "o" | "u" | "v">[];
  touches: Solid["touches"];
  spots: SpotLamp[];
  strips: StripLamp[];
}

/** The number of this way of laying the room out. A light traced for another is asked for again. */
export const LAYOUT = 2;
/** The side of the sheet of light, in samples. */
export const LIGHT_SIZE = 2048;
/** Clear samples between two rectangles, so the picture format's smearing stays off them. */
const GUTTER = 2;

const along = (o: Triple, u: Triple, s: number): Triple => [o[0] + u[0] * s, o[1] + u[1] * s, o[2] + u[2] * s];

/** A stretch of a sheet's edge, and how many samples a metre of it is given. */
interface Stretch { from: number; to: number; fine: number }

/** An edge cut where the closer samples start and end, and at the sides of an opening. */
function stretches(near: readonly Pair[], opening: Pair | null, base: number, fine: number): Stretch[] {
  const marks = [0, 1, ...near.flat(), ...(opening ?? [])].filter((mark) => mark >= 0 && mark <= 1).sort((a, b) => a - b);
  const made: Stretch[] = [];
  for (let i = 1; i < marks.length; i += 1) {
    const [from, to] = [marks[i - 1], marks[i]];
    if (to - from < 1e-6) continue;
    const middle = (from + to) / 2;
    made.push({ from, to, fine: near.some(([a, b]) => middle > a && middle < b) ? fine : base });
  }
  return made;
}

/** A sheet's own rectangle on the sheet of light, and the pieces it is cut into: each a part of it that shares its outermost samples with the piece beside it. */
interface Chart { columns: Stretch[]; rows: Stretch[]; size: Pair; cells: { piece: Piece; column: number; row: number }[] }

function chartOf(sheet: Sheet): Chart {
  const disc = sheet.cut?.kind === "disc" ? sheet.cut.hole : -1;
  const hole = sheet.cut?.kind === "hole" ? sheet.cut : null;
  const near = sheet.near ?? { s: [], t: [], fine: sheet.fine };
  const [across, up]: [Pair | null, Pair | null] = hole ? [[hole.from[0], hole.to[0]], [hole.from[1], hole.to[1]]] : [null, null];
  const [columns, rows] = [stretches(near.s, across, sheet.fine, near.fine), stretches(near.t, up, sheet.fine, near.fine)];
  const within = (part: Stretch, [a, b]: Pair) => (part.from + part.to) / 2 > a && (part.from + part.to) / 2 < b;
  const cells = rows.flatMap((t, row) =>
    columns.flatMap((s, column) => {
      if (across && up && within(s, across) && within(t, up)) return [];
      const [ds, dt] = [s.to - s.from, t.to - t.from];
      const piece: Piece = {
        stuff: sheet.stuff,
        o: along(along(sheet.o, sheet.u, s.from), sheet.v, t.from),
        u: times(sheet.u, ds),
        v: times(sheet.v, dt),
        at: [sheet.at[0] + sheet.at[2] * s.from, sheet.at[1] + sheet.at[3] * t.from, sheet.at[2] * ds, sheet.at[3] * dt],
        work: sheet.work,
        hole: disc,
        rect: null,
      };
      return [{ piece, column, row }];
    }),
  );
  return { columns, rows, size: [long(sheet.u), long(sheet.v)], cells };
}

/** The sample each stretch of an edge starts on, and the one the last ends on: there is one on every seam. */
function marks(parts: readonly Stretch[], metres: number, share: number): number[] {
  const made = [0];
  for (const { from, to, fine } of parts) made.push(made[made.length - 1] + Math.max(1, Math.round((to - from) * metres * fine * share)));
  return made;
}

/** Rectangles set down on a square, each as low and then as far left as it goes (the skyline way); null where they do not all fit. */
function packed(boxes: readonly Pair[], size: number): Pair[] | null {
  const order = boxes.map((_, i) => i).sort((a, b) => boxes[b][1] - boxes[a][1] || boxes[b][0] - boxes[a][0] || a - b);
  let line: { x: number; y: number; w: number }[] = [{ x: 0, y: 0, w: size }];
  const at: Pair[] = new Array(boxes.length);
  for (const i of order) {
    const [w, h] = boxes[i];
    let best: { x: number; y: number } | null = null;
    for (let k = 0; k < line.length; k += 1) {
      const x = line[k].x;
      if (x + w > size) break;
      let y = 0;
      for (let j = k; j < line.length && line[j].x < x + w; j += 1) y = Math.max(y, line[j].y);
      if (y + h <= size && (!best || y < best.y)) best = { x, y };
    }
    if (!best) return null;
    at[i] = [best.x, best.y];
    const [x0, x1, top] = [best.x, best.x + w, best.y + h];
    const next: typeof line = [];
    for (const part of line) {
      const end = part.x + part.w;
      if (end <= x0 || part.x >= x1) next.push(part);
      else {
        if (part.x < x0) next.push({ x: part.x, y: part.y, w: x0 - part.x });
        if (end > x1) next.push({ x: x1, y: part.y, w: end - x1 });
      }
    }
    next.push({ x: x0, y: top, w });
    next.sort((a, b) => a.x - b.x);
    line = next.reduce<typeof line>((kept, part) => {
      const last = kept[kept.length - 1];
      if (last && last.y === part.y) last.w += part.w;
      else kept.push({ ...part });
      return kept;
    }, []);
  }
  return at;
}

/** The room cut up and laid out: as fine as asked where it fits, and evenly coarser where many works fill the sheet. */
export function litRoom(solid: Solid, size = LIGHT_SIZE): LitRoom {
  const charts = solid.sheets.map(chartOf);
  const lit = charts.filter((_, i) => solid.sheets[i].fine > 0);
  const laid = (share: number) => lit.map((chart) => [marks(chart.columns, chart.size[0], share), marks(chart.rows, chart.size[1], share)] as const);
  const fit = (share: number) => {
    const edges = laid(share);
    const places = packed(edges.map(([s, t]): Pair => [s[s.length - 1] + 1 + GUTTER, t[t.length - 1] + 1 + GUTTER]), size);
    return places && { edges, places };
  };
  let made = fit(1);
  if (!made) {
    let [low, high] = [0, 1];
    for (let step = 0; step < 9 || (!made && step < 24); step += 1) {
      const middle = (low + high) / 2;
      const tried = fit(middle);
      if (tried) [low, made] = [middle, tried];
      else high = middle;
    }
  }
  if (!made) throw new Error("The room does not fit its light.");
  const { edges, places } = made;
  lit.forEach((chart, i) => {
    const [s, t] = edges[i];
    const [x, y] = [places[i][0] + GUTTER / 2, places[i][1] + GUTTER / 2];
    for (const { piece, column, row } of chart.cells) piece.rect = [x + s[column], y + t[row], s[column + 1] - s[column] + 1, t[row + 1] - t[row] + 1];
  });
  return {
    version: LAYOUT,
    size,
    pieces: charts.flatMap((chart) => chart.cells.map((cell) => cell.piece)),
    shut: solid.shut.flatMap((sheet) => chartOf(sheet).cells).map(({ piece: { o, u, v } }) => ({ o, u, v })),
    touches: solid.touches,
    spots: solid.spots,
    strips: solid.strips,
  };
}

const round = (value: number) => Math.round(value * 1e5) / 1e5 || 0;
const flat = (...parts: (Triple | number)[]) => parts.flat().map(round);

/** The stuffs every room was written with before one could have glass on the garden: a room without any is still written so, and keeps the light it has. */
const FIRST_STUFFS = STUFFS.slice(0, STUFFS.indexOf("window"));
/** And those before the bars in a roof could be white. */
const EARLY_STUFFS = [FIRST_STUFFS, STUFFS.slice(0, STUFFS.indexOf("sash"))];

/** The room as it is written down: rows of numbers, a hundredth of a millimetre fine. */
export function writeRoom(room: LitRoom) {
  return {
    version: room.version,
    size: room.size,
    stuffs: EARLY_STUFFS.find((stuffs) => room.pieces.every((p) => stuffs.includes(p.stuff))) ?? [...STUFFS],
    pieces: room.pieces.map((p) => [STUFFS.indexOf(p.stuff), p.work, round(p.hole), ...flat(p.o, p.u, p.v, ...p.at), ...(p.rect ?? [])]),
    shut: room.shut.map(({ o, u, v }) => flat(o, u, v)),
    touches: room.touches.map(({ o, u, v }) => flat(o, u, v)),
    spots: room.spots.map(({ at, aim, side, wide, power, work, cut, warm }) => [...flat(at, aim, side, wide[0], wide[1], power), work, ...flat(cut, warm)]),
    strips: room.strips.map(({ at, half, wide, way, spread, power, group }) => [...flat(at, half, wide, way, spread, power), group === "halo" ? 1 : 0]),
  };
}
export type WrittenRoom = ReturnType<typeof writeRoom>;

const three = (row: readonly number[], from: number): Triple => [row[from], row[from + 1], row[from + 2]];

const sideOf = (row: readonly number[]) => ({ o: three(row, 0), u: three(row, 3), v: three(row, 6) });

/** And read again. */
export function readRoom(written: WrittenRoom): LitRoom {
  return {
    version: written.version,
    size: written.size,
    pieces: written.pieces.map((row) => ({
      stuff: written.stuffs[row[0]],
      work: row[1],
      hole: row[2],
      o: three(row, 3),
      u: three(row, 6),
      v: three(row, 9),
      at: [row[12], row[13], row[14], row[15]],
      rect: row.length > 16 ? [row[16], row[17], row[18], row[19]] : null,
    })),
    shut: written.shut.map(sideOf),
    touches: written.touches.map(sideOf),
    spots: written.spots.map((row) => ({ at: three(row, 0), aim: three(row, 3), side: three(row, 6), wide: [row[9], row[10]], power: row[11], work: row[12], cut: row[13] ?? 0, warm: row[14] ?? 0 })),
    strips: written.strips.map((row) => ({ at: three(row, 0), half: three(row, 3), wide: row[6], way: three(row, 7), spread: row[10], power: row[11], group: row[12] ? "halo" : "strips" })),
  };
}

/** Which way a piece faces. */
export function facing(piece: Pick<Piece, "u" | "v">): Triple {
  const n = cross(piece.u, piece.v);
  return times(n, 1 / long(n));
}
