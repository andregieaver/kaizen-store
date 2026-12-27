// What a room is before anything is drawn: the choices it opens with, and where its works hang. Apart from the drawing, for the server works
// out the same room to have its light traced (`light-job.ts`, D1080): the two must agree to the millimetre, so both ask here. No three.js.

import { FRAMES, HUNG_CLOSE, outerSize, planHanging } from "./hanging";
import type { Glazing, HangingPlan, Work } from "./hanging";
import { BLIND_LOOK, blindChoices, CEILING_FINISH, CEILINGS, finishChoices, FLOOR_GRAIN, FLOORS, frameFor, gardenChoices, hangChoices, LAMP_NAMES, lampChoices, LAMPS, MOODS, PASSAGES, WALL_FINISH, WALLS } from "./options";
import type { Choice, HungFrame, LampColourKey, LampKey, OpeningKey, RoomOptions, RoomSetup, RoomWork } from "./options";

/** The choices a room opens with: its own, and over them those it is handed. */
export function openingOptions(setup: { works: readonly unknown[]; options?: RoomSetup["options"] }): RoomOptions {
  const options = {
    mood: "daylight",
    walls: "chalk",
    wallColour: WALLS.chalk.colour,
    wallShine: WALL_FINISH.shine,
    wallGrain: WALL_FINISH.grain,
    worn: 1,
    building: true,
    ceiling: "white",
    ceilingColour: CEILINGS.white.colour,
    ceilingShine: CEILING_FINISH.shine,
    ceilingGrain: CEILING_FINISH.grain,
    ceilingTint: "clear",
    skylight: "clear",
    roof: "large",
    bench: "none",
    floor: "concrete",
    floorColour: FLOORS.concrete.tone,
    floorShine: FLOORS.concrete.shine,
    floorGrain: FLOOR_GRAIN,
    floorTint: "clear",
    frames: "black",
    workFrames: [] as RoomOptions["workFrames"],
    surface: "suits",
    canvasEdge: "picture",
    passage: "black",
    count: setup.works.length,
    quality: "auto",
    stats: false,
    glow: true,
    lens: true,
    hang: [] as RoomOptions["hang"],
    plaques: "beside",
    hanging: "even",
    atLeast: 0,
    side: 0,
    garden: false,
    cornerWest: false,
    cornerEast: false,
    garden2: false,
    corner2West: false,
    corner2East: false,
    season: "summer",
    outside: "drawn",
    blinds: "none",
    blindTurn: BLIND_LOOK.turn,
    blindColour: BLIND_LOOK.colour,
    blindSheer: BLIND_LOOK.sheer,
    cornerBlinds: "none",
    cornerBlindTurn: BLIND_LOOK.turn,
  } satisfies Omit<RoomOptions, LampKey | LampColourKey> as RoomOptions;
  // Each lamp's dimmer under its own name ("strips") and its colour beside it ("stripsColour").
  for (const name of LAMP_NAMES) {
    options[name] = LAMPS[name].level;
    options[`${name}Colour`] = LAMPS[name].colour;
  }
  // The choices to open with, when the page remembers some. Whatever it does not know keeps its default,
  // so choices saved by an older version of the page can never break the room.
  const asked = setup.options ?? {};
  for (const [key, table] of Object.entries({ mood: MOODS, frames: FRAMES, passage: PASSAGES }) as [OpeningKey, Record<string, Choice>][]) {
    if (typeof asked[key] === "string" && Object.hasOwn(table, asked[key])) (options as Record<OpeningKey, string>)[key] = asked[key];
  }
  Object.assign(options, finishChoices(asked));
  if (Number.isInteger(asked.count) && asked.count! >= 1 && asked.count! <= 60) options.count = asked.count!;
  if (["auto", "high", "low"].includes(asked.quality!)) options.quality = asked.quality!;
  if (typeof asked.stats === "boolean") options.stats = asked.stats;
  Object.assign(options, lampChoices(asked), hangChoices(asked), gardenChoices(asked), blindChoices(asked));
  return options;
}

/** The longest side of a work nobody gave a size, in metres (D1080): as it comes (`hungSize()`), and the larger ones it may hang at, the largest first. */
export const UNSIZED = { comes: 0.7, larger: [1.1, 1.05, 1, 0.95, 0.9, 0.85, 0.8, 0.75] };

/**
 * The works as a room hangs them, one by one, each in its frame, and what each takes of its wall. A work the owner made larger or smaller (D1068) is that size from here on.
 *
 * Works nobody gave a size (`unsized`) all hang at one size that suits the walls (D1080): the largest that leaves the rooms as small as they are with the works as
 * they come. So a few hold a long wall, where 0.7 m is lost on it, and on full walls they are as they come. Works hung by hand keep the size they had then (`side`).
 */
export function hungWorks<W extends Pick<RoomWork, "width" | "height" | "bare" | "unsized">>(works: readonly W[], options: RoomOptions): { shown: (W & { frame: HungFrame })[]; items: Work[] } {
  const hungBy = (i: number) => options.hang[i % works.length] ?? null;
  const at = (side: number) => {
    const shown = Array.from({ length: options.count }, (_, i) => {
      const work = works[i % works.length];
      const scale = (hungBy(i)?.scale ?? 1) * (work.unsized ? side / UNSIZED.comes : 1);
      return { ...work, width: work.width * scale, height: work.height * scale, frame: frameFor(options, i % works.length, work.bare) };
    });
    return { shown, items: shown.map((work, i) => ({ ...outerSize(work.width, work.height, work.frame), pin: hungBy(i)?.pin })) };
  };
  const comes = at(options.side || UNSIZED.comes);
  const byHand = options.atLeast > 0 || options.hang.some(Boolean);
  if (byHand || !works.some((work) => work.unsized)) return comes;
  const across = ({ items }: { items: Work[] }) => hangingOf(items, options, glazingOf(options)).rooms[0].x;
  const least = across(comes);
  for (const side of UNSIZED.larger) {
    const larger = at(side);
    if (across(larger) <= least) return larger;
  }
  return comes;
}

/** The glass on the garden an owner asked for, room by room. */
export const glazingOf = ({ garden, cornerWest, cornerEast, garden2, corner2West, corner2East }: RoomOptions): Glazing => ({ garden, corners: { west: cornerWest, east: cornerEast }, second: { garden: garden2, corners: { west: corner2West, east: corner2East } } });

/** Where they hang. `glass`: the garden's windows, where the room has them. The plan says too when the owner wants none of a real building's details: all that draws them asks it. */
export const hangingOf = (items: readonly Work[], options: RoomOptions, glass: Glazing = {}): HangingPlan => ({
  // With every plaque under its work, works hung by hand may hang close (D1077).
  ...planHanging(items, { rooms: PASSAGES[options.passage].rooms, atLeast: options.atLeast, ...glass, ...(options.plaques === "below" ? HUNG_CLOSE : {}), inGroups: options.hanging === "groups" }),
  ...(options.building ? {} : { building: false }),
});

/**
 * The measures a showroom has its own numbers from (`ownNumber()`): its rooms', and those of what hangs in them with its frame. They say which boards lie on its floor, where its walls are worn, and
 * how warm its camera leaves the lamplight. Where each work has the frame that suits it, they are what they were with the room's one frame round all: other frames are no other room, and its walls
 * would turn from white to cream with them.
 */
export function measuresOf(plan: HangingPlan, works: readonly Pick<RoomWork, "width" | "height" | "bare" | "unsized">[], options: RoomOptions): number[] {
  const plain = { ...options, workFrames: [] };
  const { rooms, placements } = options.workFrames.some(Boolean) ? hangingOf(hungWorks(works, plain).items, plain, glazingOf(plain)) : plan;
  return [...rooms.flatMap(({ x, z, h }) => [x, z, h]), ...placements.flatMap(({ w, h }) => [w, h])];
}
