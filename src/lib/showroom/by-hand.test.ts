import { describe, expect, it } from "vitest";

import { asDrawn, ASIDE, BOARD, BOWS, BY_EYE, byHand, cutCards, cutsOf, DEEPER, FOLDED, GROWS, LEANS, OFF, stuckOn, TOP, TURNED, WIDER } from "./by-hand";
import { HANGING, HUNG_CLOSE, outerSize, planHanging } from "./hanging";
import { litRoom } from "./light-map";
import { FRAMES, PLAQUE, PLAQUES, type Pair, type PlaqueKey, type Triple } from "./options";
import { outerCorners, trianglesOf } from "./seams";
import { dot, long, solidRoom, type HungBox } from "./solid";

const hung = (half: Pair): HungBox => ({ at: [1, 1.5, -3], x: [0.6, 0, 0.8], half, deep: [0.02, 0.05], open: null, card: [0.7, -0.4], cut: [0.085, 0.053], sheet: half });
/** A place on a work: so far to its right, up, and out from its wall. */
const place = ({ at, x }: HungBox, right: number, up: number, out: number): Triple => [at[0] + x[0] * right - x[2] * out, at[1] + up, at[2] + x[2] * right + x[0] * out];
const out = ({ x }: HungBox, [a, , c]: Triple) => -x[2] * a + x[0] * c;
const along = ({ x }: HungBox, [a, , c]: Triple) => x[0] * a + x[2] * c;

describe("a work as somebody hung it (D1080)", () => {
  it("is turned round its own middle, by no more than one sees at a second look, and never into its wall", () => {
    for (const half of [[0.2, 0.3], [0.5, 0.6], [1.4, 1.2]] as Pair[]) {
      const [work, most] = [hung(half), Math.min(2 * half[1] * LEANS, TOP) + OFF];
      for (let i = 0; i < 40; i += 1) {
        for (const [s, t] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          const by = byHand(work, i, "frame", place(work, s * half[0], t * half[1], 0.05));
          expect(out(work, by)).toBeGreaterThanOrEqual(-1e-12);
          expect(out(work, by)).toBeLessThanOrEqual(most + 1e-12);
          expect(Math.hypot(...by)).toBeLessThan(ASIDE + most);
        }
        const [a, b, c] = byHand(work, i, "work", place(work, 0, 0, 0.04));
        expect(Math.hypot(a, b, c)).toBeCloseTo(Math.abs(out(work, [a, b, c])), 9);
      }
    }
  });

  it("hangs otherwise than the next one, and its label by itself", () => {
    const work = hung([0.4, 0.5]);
    const corner = place(work, 0.4, 0.5, 0.05);
    const turned = Array.from({ length: 12 }, (_, i) => byHand(work, i, "frame", corner)[1]);
    expect(new Set(turned.map((v) => v.toFixed(6))).size).toBe(12);
    expect(turned.some((v) => v > 0) && turned.some((v) => v < 0)).toBe(true);
    const labels = Array.from({ length: 12 }, (_, i) => stuckOn(work, i));
    expect(new Set(labels.map(([, up]) => up.toFixed(5))).size).toBe(12);
    labels.forEach(([right, up], i) => {
      expect(Math.max(Math.abs(right - work.card[0]), Math.abs(up - work.card[1]))).toBeLessThanOrEqual(BY_EYE);
      // Its middle is drawn where its shadow is reckoned from.
      const [from, by] = [place(work, ...work.card, 0.003), byHand(work, i, "card", place(work, ...work.card, 0.003))];
      place(work, right, up, 0.003).forEach((v, k) => expect(from[k] + by[k]).toBeCloseTo(v, 9));
    });
  });

  it("has a label that was stuck on straight, but one in three in a hurry", () => {
    const work = hung([0.4, 0.5]);
    // How much higher one end of it is than the other.
    const askew = Array.from({ length: 60 }, (_, i) => {
      const [left, right] = [-0.085, 0.085].map((far) => byHand(work, i, "card", place(work, work.card[0] + far, work.card[1], 0.003))[1]);
      return Math.abs(right - left);
    });
    expect(Math.max(...askew)).toBeLessThan(0.003);
    const seen = askew.filter((high) => high > 0.17 * TURNED.card).length;
    expect(seen).toBeGreaterThan(6);
    expect(seen).toBeLessThan(24);
  });

  it("has a frame of its own size: a little wider and deeper than its light was reckoned with, and never less, or the wall behind would show", () => {
    const { bar } = FRAMES.oak;
    const bare = hung([0.4, 0.5]);
    const framed: HungBox = { ...bare, open: { half: [0.4 - bar, 0.5 - bar], sunk: 0.04 }, sheet: [0.4 - bar - 0.003, 0.5 - bar - 0.003] };
    const own = Array.from({ length: 12 }, (_, i) => {
      // Two outer corners and an inner one, on its face, and the outer one where it meets the wall: without what turns and leans the whole of it.
      const [left, right, inner, back] = ([[-0.4, 0.1, 0.05], [0.4, 0.1, 0.05], [0.4 - bar, 0.1, 0.05], [0.4, 0.1, 0.02]] as Triple[]).map((at) => {
        const [now, plain] = [framed, bare].map((work) => byHand(work, i, "frame", place(work, ...at)));
        return now.map((v, k) => v - plain[k]) as Triple;
      });
      const [wide, deep, more] = [out(framed, right), Math.hypot(...inner), along(framed, right)];
      // Outwards on either side, and as far as its shadow is reckoned from.
      expect(along(framed, left)).toBeCloseTo(-more, 9);
      expect(more).toBeGreaterThanOrEqual(0);
      expect(more).toBeCloseTo(asDrawn(framed, i).half[0] - framed.half[0], 9);
      expect(more).toBeLessThanOrEqual(WIDER * bar * 1.01);
      expect(wide).toBeCloseTo(deep, 9);
      expect(deep).toBeLessThanOrEqual(DEEPER);
      expect(Math.abs(out(framed, back))).toBeLessThan(1e-9);
      return `${(more * 1000).toFixed(1)} ${(deep * 1000).toFixed(1)}`;
    });
    expect(new Set(own).size).toBe(12);
    // With a mount in it no less: how deep that lies in it is told to the shader, which gives it the lip's shade.
    const mounted: HungBox = { ...framed, sheet: [0.29, 0.39] };
    const depths = Array.from({ length: 12 }, (_, i) => {
      const [now, plain] = [mounted, bare].map((work) => byHand(work, i, "frame", place(work, 0.4, 0, 0.05))), drawn = asDrawn(mounted, i), deep = out(mounted, now) - out(mounted, plain);
      expect(drawn.deep[1] - mounted.deep[1] - drawn.moved!).toBeCloseTo(deep, 9);
      expect(along(mounted, now) - along(mounted, plain)).toBeCloseTo(drawn.half[0] - mounted.half[0], 9);
      expect(drawn.half[0]).toBeGreaterThanOrEqual(mounted.half[0]);
      return deep;
    });
    expect(Math.min(...depths)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...depths) - Math.min(...depths)).toBeGreaterThan(0.5 * DEEPER);
  });

  it("has wider bars the larger it is, and throws its shadow from where its frame is drawn", () => {
    const framed = (half: Pair, bar: number): HungBox => ({ ...hung(half), open: { half: [half[0] - bar, half[1] - bar], sunk: 0.04 }, sheet: [half[0] - bar - 0.003, half[1] - bar - 0.003] });
    const wide = (half: Pair, bar: number, i: number) => bar + asDrawn(framed(half, bar), i).half[0] - half[0];
    for (let i = 0; i < 12; i += 1) {
      expect(wide([0.25, 0.3], 0.02, i)).toBeLessThanOrEqual(0.02 * (1 + WIDER));
      expect(wide([0.9, 0.6], 0.02, i)).toBeGreaterThanOrEqual(GROWS.wide);
      expect(wide([0.9, 0.6], 0.034, i)).toBeLessThanOrEqual(0.034 * (1 + WIDER));
      const work = framed([0.9, 0.6], 0.02), drawn = asDrawn(work, i), foot = place(work, 0, -0.6, work.deep[1]), top = place(work, 0, 0.6, work.deep[1]);
      // Its face at its foot is no further out than its shadow is reckoned from, and at its top just as far.
      expect(work.deep[1] + out(work, byHand(work, i, "frame", foot))).toBeLessThanOrEqual(drawn.deep[1] + 1e-9);
      expect(work.deep[1] + out(work, byHand(work, i, "frame", top))).toBeCloseTo(drawn.deep[1], 3);
      expect(drawn.card).toEqual(stuckOn(work, i));
    }
    const thrown = Array.from({ length: 12 }, (_, i) => asDrawn(framed([0.4, 0.5], 0.02), i).deep[1]);
    expect(Math.max(...thrown) - Math.min(...thrown)).toBeGreaterThan(0.006);
  });

  it.each([["side by side", HUNG_CLOSE.between], ["one over the other", HANGING.over]] as const)("keeps clear of the next one %s, however close they hang and however large they are", (how, gap) => {
    const over = how === "one over the other", size = { width: 1.6, height: 0.9, bare: false }, { w, h } = outerSize(size.width, size.height, FRAMES.black);
    const pin = (i: number) => ({ room: 0, wall: "north" as const, s: over ? 0 : i * (w + gap), y: over ? 0.7 + i * (h + gap) : 1.5 });
    const plan = planHanging([0, 1].map((i) => ({ w, h, pin: pin(i) })), { rooms: 1, ...(over ? {} : HUNG_CLOSE) });
    const { works } = solidRoom(plan, [size, size], { frames: "black", passage: "none", plaques: over ? "beside" : "below" });
    const [a, b] = plan.placements;
    expect(over ? b.y - a.y - h : b.s - a.s - w).toBeCloseTo(gap, 6);
    // Whichever frames they were given.
    for (let i = 0; i < 40; i += 1) {
      const [mine, next] = [asDrawn(works[0], i), asDrawn(works[1], i + 1)], k = over ? 1 : 0;
      expect(gap - (mine.half[k] - works[0].half[k]) - (next.half[k] - works[1].half[k])).toBeGreaterThanOrEqual(0.75 * gap - 1e-9);
      expect(mine.half[0]).toBeGreaterThan(works[0].half[0]);
    }
    // And a work with a wall to itself is as wide as it ever was.
    const [alone] = solidRoom(planHanging([{ w, h }], { rooms: 1 }), [size], { frames: "black", passage: "none", plaques: "beside" }).works;
    expect(asDrawn(alone, 0).half[0] - alone.half[0]).toBeGreaterThanOrEqual(GROWS.wide - FRAMES.black.bar);
  });

  it("is no perfect box where it is a canvas: its sides bow in between its corners, those are round, and the picture and what goes on round its edge still meet", () => {
    const sizes = [{ width: 1.2, height: 0.9, bare: false }, { width: 0.3, height: 0.4, bare: false }], solid = solidRoom(planHanging(sizes.map(({ width, height }) => outerSize(width, height, FRAMES.canvas)), { rooms: 1 }), sizes, { frames: "canvas", passage: "none", plaques: "beside" });
    const { works } = solid, { pieces } = litRoom(solid), outer = outerCorners(pieces);
    works.forEach((work, i) => {
      // Where a corner of a triangle is reckoned, and where it is drawn, both told by the work itself.
      const drawn = (stuff: string) => pieces.flatMap((p, k) => (p.work !== i || p.stuff !== stuff ? [] : trianglesOf(p, outer[k], cutsOf(work, p)).corners.map(([s, t]) => {
        const at = p.o.map((v, j) => v + p.u[j] * s + p.v[j] * t) as Triple, moved = byHand(work, i, p.stuff, at), straight = byHand(work, i, "frame", at);
        const by = moved.map((v, j) => v - straight[j]) as Triple, from = at.map((v, j) => v - work.at[j]) as Triple;
        return { share: [dot(from, work.x) / work.half[0], from[1] / work.half[1]], out: out(work, from), by: [dot(by, work.x), by[1]], at: at.map((v, j) => (v + moved[j]).toFixed(6)).join() };
      })));
      const picture = drawn("work"), round = new Set(drawn("side").filter(({ out: far }) => far > work.deep[1] - 1e-6).map(({ at }) => at));
      const edge = picture.filter(({ share }) => Math.max(...share.map(Math.abs)) > 1 - 1e-6), middles = edge.filter(({ share }) => Math.min(...share.map(Math.abs)) < 1e-6), corners = edge.filter(({ share }) => Math.min(...share.map(Math.abs)) > 1 - 1e-6);
      for (const { at } of edge) expect(round.has(at)).toBe(true);
      expect([middles.length, corners.length]).toEqual([4, 4]);
      for (const { share, by } of middles) {
        const k = Math.abs(share[0]) > 0.5 ? 0 : 1, inward = -Math.sign(share[k]) * by[k];
        expect(inward).toBeGreaterThan(0.2 * Math.min(BOWS, 0.008 * work.half[1 - k]));
        expect(inward).toBeLessThanOrEqual(BOWS);
      }
      for (const { by } of corners) expect(Math.hypot(...by)).toBeCloseTo((Math.SQRT2 - 1) * FOLDED, 6);
      for (const { share, by } of picture) if (Math.max(...share.map(Math.abs)) < 1 - 1e-6) expect(Math.hypot(...by)).toBeLessThan(1e-9);
    });
    // All else is drawn as the one sheet it is.
    expect(pieces.filter((p) => cutsOf(works[p.work], p)).every(({ stuff }) => stuff === "work" || stuff === "side")).toBe(true);
  });

  it("shades its own picture from a lip as high as the one that is drawn: what came out from the wall with both of them is no part of it", () => {
    const { bar } = FRAMES.black, sunk = 0.042;
    for (const half of [[0.3, 0.4], [0.9, 0.6]] as Pair[]) {
      const work: HungBox = { ...hung(half), open: { half: [half[0] - bar, half[1] - bar], sunk }, sheet: [half[0] - bar - 0.003, half[1] - bar - 0.003] };
      for (let i = 0; i < 12; i += 1) {
        const drawn = asDrawn(work, i);
        expect(drawn.moved).toBeGreaterThan(0);
        // At the foot, in the middle and at the top of its opening: the face of its frame, and its picture beside that.
        for (const up of [-1, 0, 1]) {
          const [right, high] = [half[0] - bar, up * (half[1] - bar)];
          const [face, picture] = ([["frame", work.deep[1]], ["work", sunk]] as const).map(([stuff, off]) => off + out(work, byHand(work, i, stuff, place(work, right, high, off))));
          expect(drawn.deep[1] - drawn.moved! - sunk).toBeCloseTo(face - picture, 9);
        }
      }
    }
  });

  it("leaves its lamp where it is", () => {
    expect(byHand(hung([0.4, 0.5]), 3, "lens", [2, 3, 1])).toEqual([0, 0, 0]);
  });
});

describe("a label cut to its words (D1080)", () => {
  const works = [0.5, 0.9, 1.3].map((width) => ({ width, height: 0.7, bare: false }));
  const plan = planHanging(works.map(({ width, height }) => outerSize(width, height, FRAMES.black)), { rooms: 1 });
  const sizes: Pair[] = [[0.11, 0.05], [0.13, 0.08], [PLAQUE.wide, PLAQUE.high]];

  it.each(Object.keys(PLAQUES) as PlaqueKey[])("%s its work takes a part of the place its light was traced for, by its upper left corner, and nothing else is moved", (where) => {
    const solid = solidRoom(plan, works, { frames: "black", passage: "black", plaques: where });
    const { pieces } = litRoom(solid), cut = cutCards(pieces, solid.works, sizes, where);
    expect(cut.pieces).toHaveLength(pieces.length);
    pieces.forEach((piece, i) => {
      if (piece.stuff !== "card") return expect(cut.pieces[i]).toBe(piece);
      // The same light on a smaller card, that faces the same way.
      const now = cut.pieces[i], { at, x } = solid.works[piece.work];
      expect(now.rect).toEqual(piece.rect);
      expect(dot(now.u, now.v)).toBeCloseTo(0, 9);
      const [wide, high] = sizes[piece.work], [left, top] = [cut.works[piece.work].card[0] - wide / 2, cut.works[piece.work].card[1] + high / 2];
      for (const [s, t] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const [a, b, c] = [0, 1, 2].map((k) => now.o[k] + now.u[k] * s + now.v[k] * t - at[k]);
        const [right, off] = [a * x[0] + c * x[2], c * x[0] - a * x[2]];
        expect(Math.min(Math.abs(right - left), Math.abs(right - left - wide))).toBeLessThan(1e-9);
        expect(Math.min(Math.abs(b - top), Math.abs(b - top + high))).toBeLessThan(1e-9);
        expect(Math.min(Math.abs(off), Math.abs(off - BOARD))).toBeLessThan(1e-9);
      }
    });
    cut.works.forEach((work, i) => {
      const was = solid.works[i], { card, cut: half } = work;
      expect(half).toEqual([sizes[i][0] / 2, sizes[i][1] / 2]);
      expect({ ...work, card: was.card, cut: was.cut }).toEqual(was);
      // Tops stay in line; and beside a work it hangs nearer to that, but clear of its frame.
      expect(card[1] + half[1]).toBeCloseTo(was.card[1] + was.cut[1], 9);
      expect(card[0] - half[0]).toBeCloseTo(was.card[0] - was.cut[0] - (where === "beside" ? PLAQUE.nearer : 0), 9);
      if (where === "beside") expect(card[0] - half[0] - was.half[0]).toBeGreaterThan(0.06);
    });
  });

  it("has as much of its board to show at every side as it is thick", () => {
    const solid = solidRoom(plan, works, { frames: "black", passage: "black", plaques: "beside" });
    const edges = cutCards(litRoom(solid).pieces, solid.works, sizes, "beside").pieces.filter((piece) => piece.stuff === "card" && Math.min(long(piece.u), long(piece.v)) < 0.01);
    expect(edges).toHaveLength(4 * works.length);
    for (const { u, v } of edges) expect(Math.min(long(u), long(v))).toBeCloseTo(BOARD, 9);
  });
});
