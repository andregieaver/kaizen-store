// The sign over the service door is lit from within (D1080). Its pane's own light, and what of that lies on the wall close round it, is added to the sheet of light whenever that is mixed (`mixLights` in
// `photo.ts`, `glsl/sign.ts`): so it costs nothing a picture, every mirror shows it, and no light is traced again to make it brighter. Pure arithmetic, no three.js.

import { facing } from "./light-map";
import type { Piece } from "./light-map";
import type { Triple } from "./options";
import { dot, LEAF, long, PLATES, SIGN, times } from "./solid";
import { cellsOf } from "./straight";
import type { Cell } from "./straight";

/**
 * How much light its pane gives, as a share of what a well lit white wall is given. By day its white is then about twice as bright as the white wall round it, as that of a panel on the mains is; with less
 * it is a plate and no lamp. In the evening the camera is open further, and it looks brighter still.
 */
export const SHINES = { day: 0.9, evening: 1.6 } as const;
/** What of that lies on the wall close round it, as a share of its own: under it, where most of the light ends up, and over it; and after how many metres a third of that is left. */
export const HALO = { under: 0.13, over: 0.08, falls: 0.05 } as const;
/** So far round it that is drawn: by there it has long ended. */
export const REACH = 0.28;

const middleOf = ({ o, u, v }: Pick<Piece, "o" | "u" | "v">): Triple => [0, 1, 2].map((c) => o[c] + (u[c] + v[c]) / 2) as Triple;

/** What lies in that light: the sign itself, the wall round it and the frame of the door under it. `middle`: that of its pane's front; `along`: the way along the wall. None where there is no sign. */
export function signOf(pieces: readonly Piece[]): { middle: Triple; along: Triple; cells: Cell[] } | null {
  const own = 10 * PLATES.wayOut;
  // Its front has the picture on it, told from the middle; its edges say only that they are of it, and its box, which is not lit, says the same on the other side (`wayOut` in `solid.ts`).
  const pane = pieces.find(({ stuff, at, u }) => stuff === "plate" && Math.abs(at[0] + long(u) / 2 - own) < 0.01);
  if (!pane) return null;
  const [middle, along, out] = [middleOf(pane), times(pane.u, 1 / long(pane.u)), facing(pane)];
  const cells = cellsOf(pieces, (piece) => {
    if (piece.stuff === "plate") return piece.at[0] > own - 1 && piece.at[0] < own + 5;
    if (piece.stuff !== "wall" || dot(facing(piece), out) < 0.99) return false;
    const to = middleOf(piece).map((c, k) => c - middle[k]) as Triple;
    // Whatever of that wall is near enough: the frame stands a little before it, and the leaf lies a little behind.
    if (Math.abs(dot(to, out)) > SIGN.off + SIGN.thick + LEAF.back + 0.005) return false;
    return ([[along, SIGN.half[0]], [[0, 1, 0], SIGN.half[1]]] as [Triple, number][]).every(([way, half]) => Math.abs(dot(to, way)) - (Math.abs(dot(piece.u, way)) + Math.abs(dot(piece.v, way))) / 2 < half + REACH);
  });
  return { middle, along, cells };
}
