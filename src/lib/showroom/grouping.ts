// Works hung in groups, as a gallery hangs them (D1080): two to four neighbours of the collection a quarter to half a metre apart, in a row or two over two; a large work alone, where a
// visitor looks first; and a step and a half of bare wall or more between the groups. The works keep the order they come in. Every way to share them over the walls in that order is
// weighed by what a curator looks at (`Group.cost`, `hung()`, `bare()`), and the best one is taken: so any collection, of equal prints or of small and large works, gets a hanging of its own.
// Pure arithmetic in metres, like the plan that asks for it (`hanging.ts`).

import type { HangingSettings, Work } from "./hanging";

/** The wall between two works of a group: the least between small ones, and this share of what they are wider than `small`. */
const CLOSE = { small: 0.45, share: 0.35, min: 0.25, max: 0.5 };
/** The least wall between a group and a corner or a work hung by hand (`end`), and the least and the most between two groups. */
const APART = { end: 0.7, min: 1.5, max: 2.4 };
/** On a wall that is not looked at straight on, the groups hang this far right of its middle: nobody centres them to the centimetre on every wall. */
const ASIDE = 0.25;
/** Beside the passage the wall is short: a work there keeps this far from its two ends. */
const BESIDE = 0.35;
/** The wall between the two rows of a block, above and below the line the middles of the other works hang on. */
const ROWS = 0.3;
/** No larger work hangs in a block, or its rows would leave the height of the eyes. */
const SMALL = { w: 1, h: 0.8 };
/** The most works in a group, and the most groups on one wall. */
const GROUP_MOST = 4;
const GROUPS_MOST = 3;
/** What a group costs by how many hang in it, in a row; and in a block of two over two, which is for a wall that has many. */
const ROW_COST = [0, 0, 0.05, 0, 0.1];
const BLOCK_COST = 0.15;
/** A work this large, by its longer side, holds a wall by itself; one that is `lone` smaller looks lost there. */
const LARGE = { side: 1.2, lone: 0.6 };
/** How much of a wall that is hung its groups may cover before it looks bare, or crowded. */
const FULL = { least: 0.45, most: 0.65 };

/**
 * A stretch of wall that is free, in metres. `place`: `faced`, the wall a visitor sees first, in one room or through the passage; `first`, where the walk through two rooms starts;
 * `beside`, one side of the passage; `behind`, the wall by the door. `middle`: where its line of sight meets it, when that is not its middle. `begun`: works hung by hand hang on the same wall.
 */
export interface Stretch { room: number; length: number; place?: "faced" | "first" | "beside" | "behind"; middle?: number; begun?: boolean }
/** Where a work hangs: its stretch, its middle from the stretch's left end, and how high. */
export interface Hung { stretch: number; s: number; y: number }

interface Group { count: number; wide: number; works: { s: number; y: number }[]; cost: number; lone: number; side: number }
interface Way { count: number; wide: number; cost: number; groups: Group[] }
interface Found { cost: number; before: Found | null; stretch: number; way: Way | null }

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const sum = (list: readonly number[]) => list.reduce((total, value) => total + value, 0);
/** How unlike some lengths are: nothing for the same, 0.7 where one is twice another. */
const unlike = (list: readonly number[]) => Math.log(Math.max(...list) / Math.min(...list));

/** The ways some works can hang as one group: in a row, in a block of two rows, or not at all. */
function groupsOf(works: readonly Work[], o: Pick<HangingSettings, "centre" | "minBottom">): Group[] {
  const n = works.length;
  const sides = works.map(({ w, h }) => Math.max(w, h));
  const heights = works.map(({ h }) => h);
  const gap = clamp(CLOSE.min + CLOSE.share * (sum(works.map(({ w }) => w)) / n - CLOSE.small), CLOSE.min, CLOSE.max);
  const side = Math.max(...sides);
  const unlikeness = unlike(sides) + 0.3 * unlike(heights);
  const row = (part: readonly Work[], y: (h: number) => number) => {
    let at = 0;
    const hung = part.map(({ w, h }) => ({ s: (at += w + gap) - gap - w / 2, y: y(h) }));
    return { wide: at - gap, hung };
  };
  const group = (rows: ReturnType<typeof row>[], cost: number): Group => {
    const wide = Math.max(...rows.map((one) => one.wide));
    const lone = n === 1 ? 0.6 * clamp((LARGE.side - side) / LARGE.lone, 0, 1) : 0;
    return { count: n, wide, works: rows.flatMap((one) => one.hung.map(({ s, y }) => ({ s: s + (wide - one.wide) / 2, y }))), cost: cost + unlikeness, lone, side };
  };
  const found = [group([row(works, (h) => Math.max(o.centre, h / 2 + o.minBottom))], ROW_COST[n])];
  if (n === GROUP_MOST && works.every(({ w, h }) => w <= SMALL.w && h <= SMALL.h))
    found.push(group([row(works.slice(0, 2), (h) => o.centre + (ROWS + h) / 2), row(works.slice(2), (h) => o.centre - (ROWS + h) / 2)], BLOCK_COST));
  return found;
}

/** What it costs to hang groups on a stretch, or null where they do not fit. `largest`: the longest side of all the works; `most`: how much of a wall they may cover. */
function hung({ groups, wide, cost }: Way, { length, place }: Stretch, largest: number, most: number): number | null {
  const n = groups.length;
  // Beside the passage hangs one work, or two small ones, and none looks lost there.
  if (place === "beside") return n === 1 && groups[0].count < 3 && wide <= length - 2 * BESIDE ? cost + 0.15 : null;
  const full = wide / length;
  if (full > most || wide > length - 2 * APART.end - (n - 1) * APART.min) return null;
  // Two works that each hang alone on one wall are no groups any more, but one by one.
  const alone = groups.filter(({ count }) => count === 1).length;
  const total = cost + sum(groups.map((group) => group.lone)) + 0.1 * (n - 1) + 0.35 * Math.max(0, alone - 1) + 1.2 * Math.max(0, FULL.least - full) + 4 * Math.max(0, full - FULL.most);
  // The wall that is seen first has one group in its middle, with the largest work of the show, the more so when that hangs alone.
  if (place === "faced") return total + 0.3 * (n - 1) + (alone > 0 ? 0.8 : 0.3) * (1 - Math.max(...groups.map(({ side }) => side)) / largest);
  return place === "behind" ? total + 0.2 : total;
}

/**
 * And to leave it as it is: dear where everyone looks first, and where the walk starts once there are three works; nothing beside the passage, by the door or where something hangs.
 * The others may well stay bare while there are few works, and in the second room a little sooner than where a visitor comes in.
 */
const bare = ({ room, place, begun }: Stretch, n: number): number =>
  begun || place === "beside" || place === "behind" ? 0 : place === "faced" ? 3 : place === "first" ? (n < 3 ? 0 : 0.6) : (room === 0 ? 0.4 : 0.35) * Math.min(1, (n - 1) / 5);

/**
 * Hangs works in groups on the free stretches of wall, in the order the stretches are walked. No room stays empty while there are works for it, the first least of all: a visitor
 * never walks into an empty room. `begun`: the rooms where something hangs already. `airy`: no wall may look crowded. `cost`: how
 * far it is from what a curator would like, to weigh one room against another. Null when the walls are too short.
 */
export function inGroups(works: readonly Work[], stretches: readonly Stretch[], o: Pick<HangingSettings, "centre" | "minBottom">, begun: readonly number[] = [], airy = false): { places: Hung[]; cost: number } | null {
  const n = works.length;
  const largest = Math.max(...works.map(({ w, h }) => Math.max(w, h)));
  const groups = works.map((_, i) => Array.from({ length: Math.min(GROUP_MOST, n - i) }, (_, k) => groupsOf(works.slice(i, i + k + 1), o)).flat());
  // Every way to hang the works that come next as one to three groups, on the longest stretch at least.
  const longest = Math.max(...stretches.map(({ length }) => length));
  const ways = works.map((_, i) => {
    const list: Way[] = [];
    const add = (way: Way) => {
      if (way.count > 0) list.push(way);
      if (way.groups.length === GROUPS_MOST) return;
      for (const group of groups[i + way.count] ?? []) if (way.wide + group.wide < longest) add({ count: way.count + group.count, wide: way.wide + group.wide, cost: way.cost + group.cost, groups: [...way.groups, group] });
    };
    add({ count: 0, wide: 0, cost: 0, groups: [] });
    return list;
  });
  // The best way to hang the first works on the first stretches, by how many hang and in which rooms: stretch by stretch.
  let best = new Map<string, Found>([[`0 ${sum(begun.map((room) => 1 << room))}`, { cost: 0, before: null, stretch: -1, way: null }]]);
  stretches.forEach((stretch, k) => {
    const next = new Map<string, Found>();
    const offer = (key: string, found: Found) => {
      const other = next.get(key);
      if (!other || found.cost < other.cost - 1e-9) next.set(key, found);
    };
    for (const [key, found] of best) {
      const [done, rooms] = key.split(" ").map(Number);
      offer(key, { ...found, cost: found.cost + bare(stretch, n) });
      for (const way of ways[done] ?? []) {
        const cost = hung(way, stretch, largest, airy ? FULL.most : 1);
        // Of two ways as good, the one that begins the walk.
        if (cost !== null) offer(`${done + way.count} ${rooms | (1 << stretch.room)}`, { cost: found.cost + cost + k * 1e-4, before: found, stretch: k, way });
      }
    }
    best = next;
  });
  const all = new Set(stretches.map(({ room }) => room));
  let chosen: Found | null = null;
  let least = Infinity;
  for (const [key, found] of best) {
    const [done, rooms] = key.split(" ").map(Number);
    const cost = found.cost + (rooms & 1 ? 0 : 10) + (all.size > 1 && !(rooms & 2) ? 5 : 0);
    if (done === n && cost < least - 1e-9) [chosen, least] = [found, cost];
  }
  if (!chosen) return null;
  const places: Hung[] = [];
  for (let found: Found | null = chosen; found; found = found.before) {
    if (!found.way) continue;
    const { length, place, middle = length / 2 } = stretches[found.stretch];
    const { groups: hang, wide } = found.way;
    const end = place === "beside" ? BESIDE : APART.end;
    const between = clamp((length - wide) / (hang.length + 1), APART.min, APART.max);
    const whole = wide + between * (hang.length - 1);
    const aside = place === "faced" || place === "beside" ? 0 : ASIDE;
    let at = clamp(middle - whole / 2 + aside, end, Math.max(end, length - end - whole));
    const here = hang.flatMap((group) => {
      const from = at;
      at += group.wide + between;
      return group.works.map(({ s, y }) => ({ stretch: found!.stretch, s: from + s, y }));
    });
    places.unshift(...here);
  }
  return { places, cost: least };
}
