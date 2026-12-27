// Nobody hangs a picture quite straight (D1080). The room is reckoned, and its light traced, with every work plumb and flat to its wall. Drawn,
// it hangs as somebody left it: turned by a hair, and its top a little further off the wall than its foot, and no label is stuck on at quite
// the height of the next. The light on them stays that of the straight ones: what it misses by is a millimetre or two.

import type { Piece } from "./light-map";
import { cardPlace } from "./options";
import type { Pair, PlaqueKey, Triple } from "./options";
import { CARD, dot } from "./solid";
import type { HungBox, Stuff } from "./solid";

/** A work is turned by up to this much either way, and a label, which is stuck on by eye, by a little more: in radians. */
export const TURNED = { work: 0.007, card: 0.0065 };
/** But no corner of a work is further from its place than this, in metres: who hangs a large one uses two hooks and a level. */
export const ASIDE = 0.0035;
/** For each metre of its height a work's top stands so much further off the wall than its foot, at most, and a tall one's no more than `TOP`. And one hangs so much further off its wall than another. */
export const LEANS = 0.0045;
export const TOP = 0.005;
export const OFF = 0.005;
/**
 * No two frames are planed to one size either: a bar is up to this share wider than the light was reckoned with, and its face stands up to so many metres further out. And a large work is given wider
 * bars than a small one: narrow ones begin to grow where its longer side is `from` metres, and are up to `wide` where it is `to`. Never narrower: what lies behind a frame has no light of its own.
 */
export const WIDER = 0.3;
export const DEEPER = 0.009;
export const GROWS = { from: 0.6, to: 1.6, wide: 0.03 };
/** But works that belong together may hang two centimetres apart (`HUNG_CLOSE`): of the wall between it and the next one a frame takes at most this share, so three quarters of it are left. */
const TAKES = 1 / 8;
/** Labels are printed on board so thick, in metres: thinner than the light was reckoned with (`CARD`), which is no less so for a millimetre. */
export const BOARD = 0.0016;
/** Taped to its wall nearer one end, a label's face is so far off that in its middle, and for each centimetre towards the loose end by this many percent more: no shadow under one is an even line. */
export const STANDS = { off: 0.0022, more: 6 };
/** And so far a label is off its place, up or down and to either side, at most. */
export const BY_EYE = 0.004;

/** Cloth pulls the bars it is stretched on towards each other: half way along a side a canvas is narrower than at its corners, by up to so much, in metres. And it is folded over there, so each corner is round. */
export const BOWS = 0.0045;
export const FOLDED = 0.006;

const HANGS: readonly Stuff[] = ["frame", "mount", "work", "side", "card"];
/** A number from 0 to 1, always the same one for this work. `k` tells what it is for. */
const lot = (i: number, k: number): number => {
  const v = Math.sin((i + 1) * 91.7 + k * 47.3) * 43758.5453;
  return v - Math.floor(v);
};

/** Where the label is stuck on, to its work's right and up: its own shadow has to go with it. */
export const stuckOn = ({ card }: Pick<HungBox, "card">, index: number): Pair => [card[0] + BY_EYE * (2 * lot(index, 4) - 1), card[1] + BY_EYE * (2 * lot(index, 5) - 1)];

/**
 * The room is reckoned with the largest label beside every work, on thin card. Drawn, each is cut to its words (`sizes`), so a word more or less needs no new light: it takes a part of that place, the
 * light of the whole card falls on what is left of it, and the wall that comes free has its own, for the tracer trusts no sample under a card and reads those from beside it (`grown` in `trace.py`).
 */
export function cutCards(pieces: readonly Piece[], works: readonly HungBox[], sizes: readonly Pair[], where: PlaqueKey): { pieces: Piece[]; works: HungBox[] } {
  const cut = works.map((work, i): HungBox => {
    const { x, y } = cardPlace(where, { x: work.card[0], y: work.card[1] }, sizes[i]);
    return { ...work, card: [x, y], cut: [sizes[i][0] / 2, sizes[i][1] / 2] };
  });
  return {
    works: cut,
    pieces: pieces.map((piece) => {
      if (piece.stuff !== "card") return piece;
      const { at, x, card, cut: half } = works[piece.work], to = cut[piece.work];
      // Its place, or the way along an edge, by how far that goes to the right, up and out from the wall.
      const moved = (v: Triple, from: Pair, goal: Pair): Triple => {
        const [right, up, out] = [goal[0] + ((dot(v, x) - from[0]) * to.cut[0]) / half[0], goal[1] + ((v[1] - from[1]) * to.cut[1]) / half[1], ((x[0] * v[2] - x[2] * v[0]) * BOARD) / CARD.thick];
        return [x[0] * right - x[2] * out, up, x[2] * right + x[0] * out];
      };
      const o = moved([piece.o[0] - at[0], piece.o[1] - at[1], piece.o[2] - at[2]], card, to.card);
      return { ...piece, o: [o[0] + at[0], o[1] + at[1], o[2] + at[2]], u: moved(piece.u, [0, 0], [0, 0]), v: moved(piece.v, [0, 0], [0, 0]) };
    }),
  };
}

const stretched = (work: HungBox | undefined, stuff: Stuff): work is HungBox => work?.open === null && (stuff === "work" || stuff === "side");

/** Where a sheet of a canvas is cut along its two sides, as shares of them, so that its outline can bow: the same places for the picture and for what goes on round its edge, or a gap would open there. */
export function cutsOf(work: HungBox | undefined, { stuff, o, u, v }: Pick<Piece, "stuff" | "o" | "u" | "v">): readonly [number[], number[]] | undefined {
  if (!stretched(work, stuff)) return undefined;
  const from: Triple = [o[0] - work.at[0], o[1] - work.at[1], o[2] - work.at[2]];
  const cuts = [u, v].map((way) => {
    const [right, up] = [dot(way, work.x), way[1]], k = Math.abs(right) > Math.abs(up) ? 0 : 1, runs = k === 0 ? right : up;
    if (Math.abs(runs) < 0.01) return [0, 1];
    const [half, start] = [work.half[k], k === 0 ? dot(from, work.x) : from[1]], corner = 1 - FOLDED / half;
    const inside = [-corner, -0.76, -0.4, 0, 0.4, 0.76, corner].map((share) => (share * half - start) / runs).filter((s) => s > 1e-3 && s < 1 - 1e-3);
    return [0, ...inside.sort((a, b) => a - b), 1];
  });
  return [cuts[0], cuts[1]];
}

/** How far a place on a canvas's outline lies further in than on the straight one, to its right and up. */
function bowed({ half, deep }: HungBox, index: number, right: number, high: number, out: number): Pair {
  const shares: Pair = [right / half[0], high / half[1]], on = shares.map((share) => Math.abs(share) > 1 - 1e-4);
  return [0, 1].map((k) => {
    if (!on[k]) return 0;
    if (on[1 - k]) return -Math.sign(shares[k]) * FOLDED * (1 - Math.SQRT1_2);
    // A bar gives less at its back than the cloth does over its front, and a short one hardly at all.
    const most = Math.min(BOWS, 0.008 * half[1 - k]) * (0.3 + 0.7 * lot(index, 10 + 2 * k + (shares[k] > 0 ? 1 : 0)));
    return -Math.sign(shares[k]) * most * (1 - shares[1 - k] ** 2) * (out > (deep[0] + deep[1]) / 2 ? 1 : 0.6);
  }) as Pair;
}

/** What is wider about its frame than the light was reckoned with, how much further out the frame's face stands, how much further off the wall the work hangs, and its top once more. */
function built({ half, open, own, free = Infinity }: HungBox, index: number) {
  const large = Math.min(Math.max((2 * Math.max(...half) - GROWS.from) / (GROWS.to - GROWS.from), 0), 1), bar = open === null ? 0 : half[0] - open.half[0];
  return {
    // One that was cut for its work stays as it was cut.
    more: open && !own ? Math.min(WIDER * bar * lot(index, 7) + Math.max(GROWS.wide - bar, 0) * large, TAKES * free) : 0,
    face: open && !own ? DEEPER * lot(index, 8) : 0,
    off: OFF * lot(index, 6),
    top: Math.min(2 * half[1] * LEANS, TOP) * (0.3 + 0.7 * lot(index, 3)),
  };
}

/**
 * A work as it is drawn, for the shadows it throws: they are reckoned from its frame as one sees it, so no two are of one length. But they fall on places that are told as they were reckoned: on its
 * own picture, which came out from the wall with its frame, the shader takes off again what they both have `moved`, or the lip would throw as if it were nearly twice as high as one sees it.
 */
export function asDrawn(work: HungBox, index: number): HungBox {
  const { more, face, off, top } = built(work, index);
  return { ...work, half: [work.half[0] + more, work.half[1] + more], deep: [work.deep[0] + off, work.deep[1] + off + top + face], moved: off + top, card: stuckOn(work, index) };
}

/** How far a corner of a piece of a work is drawn from where the room was reckoned with it. */
export function byHand(work: HungBox, index: number, stuff: Stuff, corner: Triple): Triple {
  if (!HANGS.includes(stuff)) return [0, 0, 0];
  const { at, x, half, card, deep } = work, label = stuff === "card", own = built(work, index);
  const [mx, my] = label ? card : [0, 0], [bx, by] = label ? stuckOn(work, index) : [0, 0];
  const from: Triple = [corner[0] - at[0], corner[1] - at[1], corner[2] - at[2]];
  const [right, high] = [dot(from, x), from[1]];
  const [dx, dy] = stretched(work, stuff) ? bowed(work, index, right, high, x[0] * from[2] - x[2] * from[0]) : [right, high].map((far, i) => (stuff === "frame" && Math.abs(far) > half[i] - 1e-4 ? Math.sign(far) * own.more : 0));
  const face = stuff === "frame" && x[0] * from[2] - x[2] * from[0] > deep[1] - 1e-4 ? own.face : 0;
  const [along, up] = [right + dx - mx, high + dy - my];
  // One label in three was stuck on in a hurry.
  const turn = (2 * lot(index, label ? 2 : 1) - 1) * (label ? TURNED.card * (lot(index, 9) > 0.66 ? 2.5 : 1) : Math.min(TURNED.work, ASIDE / Math.hypot(...half)));
  const lean = label ? 0 : ((up + half[1]) / (2 * half[1])) * own.top + own.off;
  const [aside, out] = [dx + bx - mx - up * turn, face + lean];
  return [x[0] * aside - x[2] * out, dy + by - my + along * turn, x[2] * aside + x[0] * out];
}
