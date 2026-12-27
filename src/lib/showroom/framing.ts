// A frame for each work (D1080, "As it suits each work"): as a curator hangs them who has borrowed from several places. One frame round every picture is what gives a hung room away
// before anything else about the works does. What suits a work goes by what it is made of, how old and how large it is (`made.ts`), so the server decides it once: the room whose light
// is traced and every browser are handed the same frames. Pure arithmetic in metres.

import type { Frame } from "./hanging";
import { shortName, type Made } from "./made";
import { YELLOW } from "./options";

type Triple = [number, number, number];
/**
 * How it is cut, which is how it is drawn: `plain` is a flat bar with a lip inside, `floating` the same round a canvas that stands free in it with a dark gap all round, `moulded` a profile of
 * rounds and a hollow, and `metal` a thin bar of aluminium.
 */
export type Make = "plain" | "floating" | "moulded" | "metal";
/**
 * One work's own frame. `tone`: what it throws back, as amounts of light; of wood it is the mean of its grain. `leaf`: it is gilded, and mirrors in this colour. `gap`: how wide the dark is between a
 * floating frame and its canvas, which is part of `bar`; `slip`: how wide the gilded edge is inside a dark moulding. `sunk`: how far behind its face the work lies. `lot`: a number from 0 to 1 of its
 * own. `glass`: a pane lies over the work, where the room leaves that to what suits it.
 */
export interface OwnFrame extends Frame { make: Make; tone: Triple; wood?: true; rough: number; leaf?: Triple; gap?: number; slip?: number; sunk: number; lot: number; glass?: true }

/** A work as its frame is chosen: its product, what that says of it, and how large it comes. `unsized`: nobody gave it a size, as no work of art goes without. */
export interface Framed { id: string; made?: Made; width: number; height: number; unsized?: true }

type Range = readonly [number, number];
/** What a frame is to the eye from across the room. */
type Family = "gold" | "dark" | "light" | "black" | "cool";
/** A sort of frame: how wide its bars and how deep it is round a small work and round a large one. */
interface Sort extends Pick<OwnFrame, "make" | "rough"> { of: Family; tone: Triple; bar: Range; depth: Range; wood?: true; leaf?: Triple; gap?: Range; slip?: Range; sunk?: number }

/** The colour that pale gold mirrors in. */
const PALE: Triple = [0.95, 0.83, 0.6];
const SORTS = {
  // Water gilding on a moulding, toned by its years; and the narrow ones round a sheet of paper.
  gilded: { of: "gold", make: "moulded", tone: [0.2, 0.115, 0.04], rough: 0.36, leaf: YELLOW, bar: [0.054, 0.09], depth: [0.044, 0.064], sunk: 0.012 },
  dark: { of: "dark", make: "moulded", tone: [0.052, 0.027, 0.0155], wood: true, rough: 0.34, slip: [0.005, 0.009], bar: [0.046, 0.078], depth: [0.036, 0.054], sunk: 0.012 },
  narrowGilded: { of: "gold", make: "moulded", tone: [0.2, 0.125, 0.05], rough: 0.36, leaf: YELLOW, bar: [0.016, 0.026], depth: [0.026, 0.036] },
  narrowDark: { of: "dark", make: "plain", tone: [0.052, 0.029, 0.018], wood: true, rough: 0.34, bar: [0.015, 0.024], depth: [0.026, 0.036] },
  // What painters had made for themselves early in the last century: flat, with silver or pale gold leaf, or of plain wood.
  pale: { of: "gold", make: "moulded", tone: [0.24, 0.185, 0.115], rough: 0.38, leaf: PALE, bar: [0.034, 0.058], depth: [0.032, 0.046], sunk: 0.01 },
  walnut: { of: "dark", make: "plain", tone: [0.098, 0.054, 0.032], wood: true, rough: 0.36, bar: [0.03, 0.052], depth: [0.03, 0.045] },
  oak: { of: "light", make: "plain", tone: [0.3, 0.2, 0.118], wood: true, rough: 0.45, bar: [0.026, 0.044], depth: [0.03, 0.044] },
  // Floating frames: a canvas stands free in a tray.
  floatingPale: { of: "light", make: "floating", tone: [0.45, 0.335, 0.215], wood: true, rough: 0.45, bar: [0.008, 0.013], gap: [0.005, 0.009], depth: [0.042, 0.056], sunk: 0.004 },
  floatingDark: { of: "dark", make: "floating", tone: [0.085, 0.047, 0.029], wood: true, rough: 0.36, bar: [0.008, 0.013], gap: [0.005, 0.009], depth: [0.042, 0.056], sunk: 0.004 },
  // Thin ones round prints and photographs.
  black: { of: "black", make: "plain", tone: [0.0081, 0.0075, 0.007], rough: 0.336, bar: [0.01, 0.018], depth: [0.024, 0.036] },
  maple: { of: "light", make: "plain", tone: [0.56, 0.42, 0.265], wood: true, rough: 0.45, bar: [0.013, 0.022], depth: [0.026, 0.037] },
  white: { of: "cool", make: "plain", tone: [0.88, 0.855, 0.807], rough: 0.4, bar: [0.014, 0.023], depth: [0.026, 0.037] },
  metal: { of: "cool", make: "metal", tone: [0.05, 0.05, 0.051], rough: 0.3, leaf: [0.9, 0.915, 0.93], bar: [0.006, 0.01], depth: [0.024, 0.034] },
} satisfies Record<string, Sort>;
type SortKey = keyof typeof SORTS;
type Choice = SortKey | "none";
type Shares = readonly (readonly [Choice, number])[];

/** What hangs in what, and how often: old and early paintings, those of our own time, paper of either age. `none`: a canvas without a frame. */
const SUITS = {
  old: [["gilded", 0.55], ["dark", 0.45]],
  early: [["pale", 0.32], ["walnut", 0.22], ["dark", 0.16], ["oak", 0.3]],
  new: [["floatingPale", 0.4], ["floatingDark", 0.3], ["none", 0.3]],
  oldPaper: [["narrowGilded", 0.4], ["narrowDark", 0.35], ["oak", 0.25]],
  paper: [["black", 0.38], ["maple", 0.34], ["white", 0.16], ["metal", 0.12]],
} satisfies Record<string, Shares>;
type Kind = keyof typeof SUITS;
/** What a product that names its own frame comes in, by what it is: such a work hangs in no other. */
const NAMED = {
  none: { old: ["none"], early: ["none"], new: ["none"], oldPaper: ["maple"], paper: ["maple"] },
  floating: { old: ["floatingDark"], early: ["floatingPale", "floatingDark"], new: ["floatingPale", "floatingDark"], oldPaper: ["maple"], paper: ["maple"] },
  gold: { old: ["gilded"], early: ["pale"], new: ["pale"], oldPaper: ["narrowGilded"], paper: ["narrowGilded"] },
  metal: { old: ["metal"], early: ["metal"], new: ["metal"], oldPaper: ["metal"], paper: ["metal"] },
  wood: { old: ["dark", "walnut"], early: ["walnut", "oak"], new: ["walnut", "oak"], oldPaper: ["narrowDark", "oak"], paper: ["maple", "narrowDark"] },
} satisfies Record<NonNullable<Made["frame"]>, Record<Kind, readonly Choice[]>>;
/** The mounts' widths, as matWidth() has them: some sheets have none, and a wide one is as usual as a narrow one. */
const MOUNTS = [0, 0.042, 0.058, 0.075, 0.095] as const;

/** Numbers from 0 to 1 that are always the same ones for these words. */
function lotsOf(words: string): (k: number) => number {
  const hash = parseInt(shortName(words), 36);
  return (k) => {
    let v = Math.imul(hash ^ Math.imul(k + 1, 0x9e3779b1), 0x85ebca6b);
    v = Math.imul(v ^ (v >>> 13), 0xc2b2ae35);
    return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
  };
}
const between = ([from, to]: Range, share: number): number => from + (to - from) * share;
const whole = (value: number): number => Math.round(value * 1000) / 1000;
const familyOf = (sort: Choice): Family | "none" => (sort === "none" ? sort : SORTS[sort].of);

/** A long side from which a work of which nothing is told but its size is taken for a canvas; under it for a sheet of paper, as a poster or the picture of a thing is. */
const LARGE = 0.9;
/** What it is hung as. */
function kindOf({ made = {}, width, height, unsized }: Framed): Kind {
  const { on, year } = made;
  if (on === "paper" || (!on && (unsized || Math.max(width, height) < LARGE))) return year && year < 1915 ? "oldPaper" : "paper";
  return !year ? "new" : year < 1900 ? "old" : "early";
}
/** The same words for the works of a set that are of one shape: they hang in the same frame. */
const keyOf = ({ id, made, width, height }: Framed): string => (made?.set ? `${made.set} ${Math.round((100 * width) / height)}` : id);

/** No more families than this hang in one showroom, beside canvases without a frame: with more of them it is a frame-maker's window. */
const FAMILIES = 3;
/** And of one group of works no more than this share is in one family. */
const MOST = 0.55;

/**
 * The frames that suit the works of a showroom, one for each; null where it is a canvas that hangs best without one. What a work gets is its own, by what it is made of and how large it is, and the
 * works of a set get the same. The others of the show count only for what a curator would see to: that there are three families of frames at most, that not all come out in one, and that no two
 * side by side are alike. What a product says of its own frame goes before all of that.
 */
export function framesFor(works: readonly Framed[]): (OwnFrame | null)[] {
  const all = works.map((work) => {
    const kind = kindOf(work), its = work.made?.frame, short = Math.min(work.width, work.height), key = keyOf(work);
    // Only a canvas can do without a frame, and a small one hardly ever does.
    const may: Shares = its ? NAMED[its][kind].map((sort) => [sort, 1] as const) : SUITS[kind].filter(([sort]) => sort !== "none" || (Math.max(work.width, work.height) >= 0.5 && work.made?.on !== "board"));
    return { work, kind, key, own: lotsOf(key), short, may, told: its !== undefined };
  });
  const weights = new Map<Family | "none", number>();
  for (const { may } of all) for (const [sort, much] of may) weights.set(familyOf(sort), (weights.get(familyOf(sort)) ?? 0) + much);
  const there = new Set<Family | "none">(["none", ...[...weights].filter(([of]) => of !== "none").sort((a, b) => b[1] - a[1]).slice(0, FAMILIES).map(([of]) => of)]);
  const chosen = new Map<string, { kind: Kind; own: (k: number) => number; may: Shares; sort: Choice; told: boolean }>();
  const pick = (may: Shares, share: number): Choice => {
    let left = share * may.reduce((sum, [, much]) => sum + much, 0);
    return may.find(([, much]) => (left -= much) < 0)?.[0] ?? may[0][0];
  };
  for (const { key, kind, own, may, told } of all) {
    if (chosen.has(key)) continue;
    const some = may.some(([sort]) => there.has(familyOf(sort))) ? may.filter(([sort]) => there.has(familyOf(sort))) : may;
    chosen.set(key, { kind, own, may: some, told, sort: pick(some, own(1)) });
  }
  const free = [...chosen.values()].filter(({ told }) => !told);
  // Where chance has put too many of a kind into one family, those that were nearest to another go over to it.
  for (const kind of Object.keys(SUITS) as Kind[]) {
    const group = free.filter((one) => one.kind === kind).sort((a, b) => a.own(10) - b.own(10));
    const many = (of: Family | "none") => group.filter(({ sort }) => familyOf(sort) === of).length;
    for (const one of group) {
      if (many(familyOf(one.sort)) <= Math.ceil(MOST * group.length)) continue;
      const others = one.may.filter(([sort]) => familyOf(sort) !== familyOf(one.sort)).sort((a, b) => many(familyOf(a[0])) - many(familyOf(b[0])) || b[1] - a[1]);
      if (others.length > 0) one.sort = others[0][0];
    }
  }
  // Two side by side in one sort of frame are read as one frame round everything, whatever hangs further on, and so are three of one colour: such a work takes what suits it next best.
  const row = [...chosen.values()];
  row.forEach((one, i) => {
    const [last, first] = [row[i - 1], row[i - 2]], of = familyOf(one.sort);
    if (!last || one.told || one.sort === "none" || (one.sort !== last.sort && !(first && familyOf(last.sort) === of && familyOf(first.sort) === of))) return;
    const others = one.may.filter(([sort]) => familyOf(sort) !== of && sort !== row[i + 1]?.sort);
    if (others.length > 0) one.sort = pick(others, one.own(11));
  });
  return all.map(({ work, key, kind, own, short }) => cut(chosen.get(key)!.sort, kind, own, short, work.made));
}

/** One frame of a sort, cut for a work whose short side is so long. */
function cut(sort: Choice, kind: Kind, own: (k: number) => number, short: number, told: Made | undefined): OwnFrame | null {
  if (sort === "none") return null;
  const { bar, depth, gap, slip, make, tone, wood, rough, leaf, sunk }: Sort = SORTS[sort];
  // A larger work has more of a frame; and of two of one size one has a little more than the other.
  const grows = Math.min(1, Math.max(0, (short - 0.3) / 0.7)), [face, room] = [whole(between(bar, grows) * (0.8 + 0.44 * own(2))), gap ? whole(between(gap, own(3))) : 0];
  // Paper lies in a mount, narrow or wide, but for one sheet in five, and for those that are as large as a poster: they fill their frame.
  const paper = kind === "paper" || kind === "oldPaper", wide = MOUNTS[2 + Math.floor(3 * own(4))];
  const mat = told?.mount ? wide : kind === "oldPaper" ? wide : paper && short < 0.8 ? MOUNTS[Math.floor(MOUNTS.length * own(4))] : 0;
  const lip = slip && own(8) < 0.65 ? whole(between(slip, own(3))) : 0;
  // No two were stained, or gilded, on one day: of two in walnut one is nearly black, and the other as brown as a chestnut.
  const shade = (v: number, i: number) => v * (wood ? 0.45 + 1.1 * own(6) : 0.8 + 0.45 * own(6)) * (1 + (1 - i) * (wood ? 0.36 : 0.12) * (own(7) - (wood ? 0.3 : 0.5)));
  return {
    bar: whole(face + room),
    depth: whole(between(depth, grows) * (0.9 + 0.2 * own(5))),
    mat,
    make,
    tone: tone.map((v, i) => Math.round(1e4 * shade(v, i)) / 1e4) as Triple,
    ...(wood ? { wood } : {}),
    rough,
    ...(leaf ? { leaf: leaf.map((v, i) => whole(Math.min(1, v * (1 + (i - 1) * 0.26 * (own(7) - 0.5))))) as Triple } : {}),
    ...(room ? { gap: room } : {}),
    ...(lip ? { slip: lip } : {}),
    sunk: sunk ?? 0.008,
    lot: whole(own(9)),
    ...(paper ? { glass: true as const } : {}),
  };
}
