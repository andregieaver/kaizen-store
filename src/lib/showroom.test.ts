import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { DEFAULT_BREAKPOINTS } from "./breakpoints";
import { pageBlockSchema, type PageText, type ShowroomBlock } from "./page-content";
import { findBlock, newBlock, newRow, patchBlock } from "./page-rows";
import { mapBlockTexts } from "./page-translation";
import { gridListStyle, partCss } from "./part-css";
import { WIDTHS, partStyleAt } from "./part-css.testing";
import {
  fillWords,
  hungAnew,
  hungSize,
  SHOWROOM_HUNG_CM,
  isDrawing,
  isSold,
  mixColours,
  photographedOutside,
  pictureSteps,
  plaquePrice,
  roomChoices,
  resized,
  roomSettings,
  SHOWROOM_AS_IT_COMES,
  SHOWROOM_GLASS,
  SHOWROOM_GLASS_BY_ROOM,
  SHOWROOM_LAMPS,
  SHOWROOM_ONE_ROOM_MAX,
  SHOWROOM_ROOMS,
  showroomPassage,
  showroomRoomOf,
  sideChosen,
  setsOf,
  sizeWords,
  startFrom,
  type ShowroomSet,
  stickerWords,
  STILL_FLOORS,
  STILL_WALLS,
  stillFrame,
  stillOf,
  withBlinds,
  withGlass,
  blindsHang,
  hasCornerWindow,
  workInHash,
} from "./showroom";
import {
  SHOWROOM_BENCHES,
  SHOWROOM_BLINDS,
  SHOWROOM_CANVAS_EDGES,
  SHOWROOM_CEILINGS,
  SHOWROOM_FLOORS,
  SHOWROOM_FRAMES,
  SHOWROOM_HANGINGS,
  SHOWROOM_MOODS,
  SHOWROOM_PASSAGES,
  SHOWROOM_PLAQUES,
  SHOWROOM_ROOFS,
  SHOWROOM_OUTSIDES,
  SHOWROOM_SEASONS,
  SHOWROOM_SIDE_CM,
  SHOWROOM_SKYLIGHTS,
  SHOWROOM_STICKER_MAX,
  SHOWROOM_STICKER_RED,
  SHOWROOM_SURFACES,
  SHOWROOM_TINTS,
  SHOWROOM_WALLS,
  SHOWROOM_WORKS_DEFAULT,
  SHOWROOM_WORKS_MAX,
  showroomList,
  borrowedWorks,
  type ShowroomHanging,
  type ShowroomLook,
} from "./showroom-choices";
import { SHOWROOM_CSS } from "./showroom-css";
import { suitedFrames } from "./showroom-frames";
import {
  BENCHES,
  BLIND_LOOK,
  blindChoices,
  BLINDS,
  CEILING_FINISH,
  CANVAS_EDGES,
  CEILINGS,
  finishChoices,
  gardenChoices,
  GARDEN_KEYS,
  hangChoices,
  FLOOR_GRAIN,
  FLOORS,
  FRAMES,
  HANGINGS,
  lampChoices,
  LAMPS,
  MOODS,
  OUTSIDES,
  PASSAGES,
  PLAQUE,
  plaquePlace,
  PLAQUES,
  ROOFS,
  SEASONS,
  SKYLIGHTS,
  STICKER,
  SURFACES,
  TINTS,
  WALL_FINISH,
  WALLS,
  type RoomChoices,
} from "./showroom/options";

const keys = (table: object) => Object.keys(table).sort();
const sorted = (names: readonly string[]) => [...names].sort();

describe("a showroom's names are the room's own (D1047)", () => {
  it("offers every mood, wall, ceiling, floor, tint, frame, surface, passage and lamp the room has, and no other", () => {
    expect(sorted(SHOWROOM_MOODS)).toEqual(keys(MOODS));
    expect(sorted(SHOWROOM_WALLS)).toEqual(keys(WALLS));
    expect(sorted(SHOWROOM_CEILINGS)).toEqual(keys(CEILINGS));
    expect(sorted(SHOWROOM_FLOORS)).toEqual(keys(FLOORS));
    expect(sorted(SHOWROOM_TINTS)).toEqual(keys(TINTS));
    // The room is never told `suited`: each work has a frame of its own then (`suitedFrames()`).
    expect(sorted(SHOWROOM_FRAMES.filter((name) => name !== "suited"))).toEqual(keys(FRAMES));
    expect(roomChoices({ frames: "suited", walls: "ink" }, 4)).toEqual(roomChoices({ walls: "ink" }, 4));
    expect(sorted(SHOWROOM_SURFACES)).toEqual(keys(SURFACES));
    expect(sorted(SHOWROOM_CANVAS_EDGES)).toEqual(keys(CANVAS_EDGES));
    expect(sorted(SHOWROOM_PLAQUES)).toEqual(keys(PLAQUES));
    expect(sorted(SHOWROOM_HANGINGS)).toEqual(keys(HANGINGS));
    expect(sorted(SHOWROOM_PASSAGES)).toEqual(keys(PASSAGES));
    expect(sorted(SHOWROOM_LAMPS)).toEqual(keys(LAMPS));
    // The glass on a garden (D1069): the roof's, the seasons outside, the blinds, and each switch as the room names it.
    expect(sorted(SHOWROOM_SKYLIGHTS)).toEqual(keys(SKYLIGHTS));
    expect(sorted(SHOWROOM_ROOFS)).toEqual(keys(ROOFS));
    expect(sorted(SHOWROOM_BENCHES)).toEqual(keys(BENCHES));
    expect(sorted(SHOWROOM_SEASONS)).toEqual(keys(SEASONS));
    expect(sorted(SHOWROOM_BLINDS)).toEqual(keys(BLINDS));
    expect(sorted(SHOWROOM_OUTSIDES)).toEqual(keys(OUTSIDES));
    expect(sorted([...SHOWROOM_GLASS, "season", "outside"])).toEqual(sorted(GARDEN_KEYS));
  });

  it("paints the still picture's walls and floors in the room's colours", () => {
    for (const wall of SHOWROOM_WALLS) expect(STILL_WALLS[wall]).toBe(WALLS[wall].colour);
    for (const floor of SHOWROOM_FLOORS) expect(STILL_FLOORS[floor]).toBe(FLOORS[floor].tone);
  });

  it("knows the room as it comes: what the settings show for a key nobody set", () => {
    const { ceilings, wall, ceiling, floorShine, floorGrain, lamps, lampColour, blinds } = SHOWROOM_AS_IT_COMES;
    expect(blinds).toEqual(BLIND_LOOK);
    for (const key of ["white", "clay", "ink"] as const) expect(ceilings[key]).toBe(CEILINGS[key].colour);
    expect(wall).toEqual(WALL_FINISH);
    expect(ceiling).toEqual(CEILING_FINISH);
    for (const floor of SHOWROOM_FLOORS) expect(floorShine[floor]).toBe(FLOORS[floor].shine);
    expect(floorGrain).toBe(FLOOR_GRAIN);
    for (const lamp of SHOWROOM_LAMPS) {
      expect(lamps[lamp]).toBe(LAMPS[lamp].level);
      expect(LAMPS[lamp].colour).toBe(lampColour);
    }
  });

  it("hands the room a look it takes: the owner's keys, the way to a second room and every work hung", () => {
    const look: ShowroomLook = { mood: "evening", walls: "clay", wallColour: "#445566", floor: "oak", strips: 0.4, glow: false, lens: false, photo: true };
    // The type is the test: a look's keys are the room's options.
    const choices: RoomChoices = roomChoices(look, 12);
    expect(choices).toEqual({ mood: "evening", walls: "clay", wallColour: "#445566", floor: "oak", strips: 0.4, glow: false, lens: false, passage: "black", count: 12, stats: false });
    // How the room is drawn is told by the light it is handed (D1080), not by a choice.
    expect(choices).not.toHaveProperty("photo");
    expect(roomChoices(undefined, 3)).toEqual({ glow: true, lens: true, passage: "none", count: 3, stats: false });
    // Glass on a garden (D1069) is handed on only where the look has it: a room without it never asks for a garden.
    const glazed: RoomChoices = roomChoices({ garden: true, cornerWest: true, season: "autumn", blinds: "vertical", blindTurn: 0.4, cornerBlinds: "vertical", cornerBlindTurn: 0.9, skylight: "tinted" }, 3);
    expect(glazed).toMatchObject({ garden: true, cornerWest: true, season: "autumn", blinds: "vertical", blindTurn: 0.4, cornerBlinds: "vertical", cornerBlindTurn: 0.9, skylight: "tinted" });
    for (const glass of SHOWROOM_GLASS) expect(roomChoices({ mood: "evening" }, 3)).not.toHaveProperty(glass);
  });

  it("switches each piece of glass by itself, the blinds going with the window wall and the season with the last glass", () => {
    expect(withGlass({}, "cornerWest", true)).toEqual({ cornerWest: true });
    expect(withGlass({ cornerWest: true }, "cornerEast", true)).toMatchObject({ cornerWest: true, cornerEast: true });
    const hung: ShowroomLook = { mood: "evening", garden: true, cornerEast: true, season: "winter", blinds: "vertical", blindTurn: 0.2, blindColour: "#112233", blindSheer: 0.5 };
    const kept = (look: ShowroomLook) => Object.fromEntries(Object.entries(look).filter(([, value]) => value !== undefined));
    // The window wall off: its blinds go, the corner window and its season stay.
    expect(kept(withGlass(hung, "garden", false))).toEqual({ mood: "evening", cornerEast: true, season: "winter" });
    // The last glass off: the season goes too, and the rest of the look is as it was.
    expect(kept(withGlass(withGlass(hung, "garden", false), "cornerEast", false))).toEqual({ mood: "evening" });
    // A second room's glass is its own (D1070): the blinds hang while either room has a window wall, and the season while any glass is left.
    const both = withGlass(hung, "garden2", true);
    expect(kept(withGlass(both, "garden", false))).toEqual({ ...kept(hung), garden: undefined, garden2: true });
    expect(kept(withGlass(withGlass(both, "garden", false), "garden2", false))).toEqual({ mood: "evening", cornerEast: true, season: "winter" });
    expect(kept(withGlass({ corner2West: true, season: "spring" }, "corner2West", false))).toEqual({});
    expect(SHOWROOM_GLASS).toEqual(SHOWROOM_GLASS_BY_ROOM.flat());
    expect(kept(withGlass(hung, "cornerEast", false))).toEqual({ mood: "evening", garden: true, season: "winter", blinds: "vertical", blindTurn: 0.2, blindColour: "#112233", blindSheer: 0.5 });
  });

  it("hangs the corner windows' own blinds by themselves, in the cloth every row shares (D1072)", () => {
    const kept = (look: ShowroomLook) => Object.fromEntries(Object.entries(look).filter(([, value]) => value !== undefined));
    const glazed: ShowroomLook = { garden: true, cornerEast: true, corner2West: true };
    expect(hasCornerWindow(glazed)).toBe(true);
    expect(hasCornerWindow({ garden: true, garden2: true })).toBe(false);
    expect(blindsHang(glazed)).toBe(false);
    // Each kind is its own switch.
    const corner = withBlinds(glazed, "cornerBlinds", true);
    expect(kept(corner)).toEqual({ ...glazed, cornerBlinds: "vertical" });
    expect(blindsHang(corner)).toBe(true);
    const both: ShowroomLook = { ...withBlinds(corner, "blinds", true), blindTurn: 0.3, cornerBlindTurn: 0.9, blindColour: "#112233", blindSheer: 0.5 };
    // One kind taken down takes its own turn with it, and the cloth stays for the other.
    expect(kept(withBlinds(both, "blinds", false))).toEqual({ ...glazed, cornerBlinds: "vertical", cornerBlindTurn: 0.9, blindColour: "#112233", blindSheer: 0.5 });
    expect(kept(withBlinds(both, "cornerBlinds", false))).toEqual({ ...glazed, blinds: "vertical", blindTurn: 0.3, blindColour: "#112233", blindSheer: 0.5 });
    // The cloth goes with the last blinds.
    expect(kept(withBlinds(withBlinds(both, "blinds", false), "cornerBlinds", false))).toEqual(glazed);
    // The corner windows' blinds go with the last corner window, in either room; the window wall's stay.
    const oneLeft = withGlass(both, "cornerEast", false);
    expect(kept(oneLeft)).toMatchObject({ corner2West: true, cornerBlinds: "vertical", cornerBlindTurn: 0.9 });
    expect(kept(withGlass(oneLeft, "corner2West", false))).toEqual({ garden: true, blinds: "vertical", blindTurn: 0.3, blindColour: "#112233", blindSheer: 0.5 });
    // And the window wall's with the last window wall, the corner windows' staying.
    expect(kept(withGlass(both, "garden", false))).toEqual({ cornerEast: true, corner2West: true, cornerBlinds: "vertical", cornerBlindTurn: 0.9, blindColour: "#112233", blindSheer: 0.5 });
  });
});

describe("which garden lies behind the glass (D1080)", () => {
  it("is a photograph only in the photoreal look, and only where there is glass", () => {
    const look: ShowroomLook = { photo: true, garden: true, outside: "court", season: "winter" };
    expect(photographedOutside(look)).toBe("court");
    expect(photographedOutside({ ...look, outside: "drawn" })).toBeNull();
    // The courtyard comes with it, for the light that is worked out as for the open room (D1081); the drawn garden is kept once chosen.
    const unsaid: ShowroomLook = { photo: true, garden: true, season: "winter" };
    expect(photographedOutside(unsaid)).toBe("court");
    expect([roomChoices(unsaid, 3).outside, roomSettings(unsaid, 3).outside]).toEqual(["court", "court"]);
    expect([roomChoices({ ...look, outside: "drawn" }, 3).outside, roomSettings({ ...look, photo: undefined, outside: undefined }, 3).outside]).toEqual(["drawn", "drawn"]);
    expect(roomChoices({ photo: true }, 3)).not.toHaveProperty("outside");
    expect(photographedOutside({ ...look, photo: undefined })).toBeNull();
    expect(photographedOutside({ ...look, garden: undefined })).toBeNull();
    expect(photographedOutside({ ...look, garden: undefined, corner2West: true })).toBe("court");
    expect(photographedOutside(undefined)).toBeNull();
  });

  it("goes with the last piece of glass, and leaves the season as it was saved until then", () => {
    const both = withGlass({ photo: true, outside: "lawn", season: "winter", garden: true, cornerEast: true }, "garden", false);
    expect(both).toMatchObject({ outside: "lawn", season: "winter" });
    const none = withGlass(both, "cornerEast", false);
    expect([none.outside, none.season]).toEqual([undefined, undefined]);
  });
});

describe("an open room set to another look (D1067: Customise inside the room)", () => {
  // A room's settings as `createRoom()` starts them, and what it takes of what it is handed, at its opening and at each `set()`: the
  // names it knows, then the lamps' and the finishes' own checks. A setting it is not handed stays as it was.
  const AS_BUILT = {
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
    surface: "suits",
    canvasEdge: "picture",
    plaques: "beside",
    hanging: "even",
    passage: "black",
    glow: true,
    lens: true,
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
    ...Object.fromEntries(SHOWROOM_LAMPS.flatMap((lamp) => [[lamp, LAMPS[lamp].level], [`${lamp}Colour`, LAMPS[lamp].colour]])),
  };
  const taken = (asked: RoomChoices) => ({
    ...(asked.mood ? { mood: asked.mood } : {}),
    ...(asked.frames ? { frames: asked.frames } : {}),
    ...(asked.passage ? { passage: asked.passage } : {}),
    ...lampChoices(asked),
    ...finishChoices(asked),
    ...gardenChoices(asked),
    ...blindChoices(asked),
    // Where the plaques hang (D1077), and how the works do (D1080), is checked with the hanging.
    ...hangChoices({ plaques: asked.plaques, hanging: asked.hanging }),
  });
  const openedWith = (look: ShowroomLook | undefined) => ({ ...AS_BUILT, ...taken(roomChoices(look, 12)) });

  const looks: (ShowroomLook | undefined)[] = [
    undefined,
    {},
    { ...SHOWROOM_ROOMS.evening },
    { ...SHOWROOM_ROOMS.dark },
    { mood: "evening", walls: "clay", wallColour: "#445566", wallShine: 0.6, wallGrain: 0.1, worn: 0, building: false, frames: "white", surface: "canvas", passage: "slats" },
    { ceiling: "mirror", ceilingTint: "gold", floor: "mirror", floorTint: "smoke", passage: "none" },
    // A room of frameless canvases with their sides left white (D1076), and one with black frames where an unframed work's are black.
    { frames: "canvas", canvasEdge: "white" },
    { canvasEdge: "black" },
    // Every work behind glass, paintings in oil too (D1080).
    { surface: "glass" },
    // The plaques under the works (D1077), alone and in a room with a look of its own.
    { plaques: "below" },
    { mood: "evening", frames: "oak", plaques: "below", passage: "none" },
    // The works in groups (D1080), whose plaques hang under them.
    { hanging: "groups" },
    { mood: "evening", hanging: "groups", plaques: "beside" },
    { ceiling: "ink", ceilingColour: "#102030", ceilingShine: 0.8, ceilingGrain: 1, floor: "oak", floorColour: "#aa8855", floorShine: 0.9, floorGrain: 0 },
    { floor: "marble", strips: 0, stripsColour: "#ff0000", halo: 1, haloColour: "#00ff00", spots: 0.15, spotsColour: "#0000ff", glow: false, lens: false },
    { skylight: "tinted", garden: true, season: "winter", blinds: "vertical", blindTurn: 0.1, blindColour: "#334455", blindSheer: 0.9 },
    { cornerWest: true, cornerEast: true, season: "spring" },
    // Narrow panes in the roof (D1080), alone and under a grey glass.
    { roof: "narrow" },
    { mood: "evening", roof: "narrow", skylight: "tinted" },
    // The bench of the photoreal look (D1080), either of the two there are.
    { photo: true, bench: "leather" },
    { photo: true, floor: "oak", bench: "oak" },
    { garden2: true, corner2West: true, blinds: "vertical", season: "autumn" },
    { garden: true, corner2East: true },
    // A photograph behind the glass (D1080).
    { photo: true, garden: true, season: "winter", outside: "lawn" },
    { photo: true, corner2West: true, outside: "court" },
    { cornerWest: true, corner2East: true, cornerBlinds: "vertical", cornerBlindTurn: 0.35, blindColour: "#223344" },
    { garden: true, cornerEast: true, blinds: "vertical", blindTurn: 0.6, cornerBlinds: "vertical", cornerBlindTurn: 1, blindSheer: 0.1 },
  ];

  it("leaves the room as one opened with that look, whatever look it had: a setting taken away goes back to the room's own", () => {
    for (const from of looks) {
      for (const to of looks) {
        const set: RoomChoices = roomSettings(to, 12);
        // A mirror has no paint: the colour the ceiling had stays kept under it, unseen, until a paint is chosen again.
        const seen = ({ ceilingColour, ...rest }: Record<string, unknown>) => (rest.ceiling === "mirror" ? rest : { ...rest, ceilingColour });
        expect(seen({ ...openedWith(from), ...taken(set) })).toEqual(seen(openedWith(to)));
      }
    }
  });

  it("says every setting of the room's, how it is drawn left to the light it is handed", () => {
    const all = roomSettings(undefined, 3);
    expect(all).toMatchObject({ mood: "daylight", walls: "chalk", ceiling: "white", floor: "concrete", frames: "black", surface: "suits", glow: true, lens: true, passage: "none", count: 3, stats: false });
    expect(roomSettings({ lens: false }, 3)).toMatchObject({ lens: false });
    // The details of a real building are there unless a look says no (D1080), and come back when it says so no longer.
    expect(all).toMatchObject({ building: true });
    expect(roomSettings({ building: false }, 3)).toMatchObject({ building: false });
    expect(roomSettings({ photo: true }, 3)).not.toHaveProperty("photo");
    // A paint's and a floor's own colour, and a floor's own shine and grain, come back with their name: said only where the look has its own.
    for (const key of ["wallColour", "ceilingColour", "floorColour", "floorShine", "floorGrain"]) expect(all).not.toHaveProperty(key);
    expect(roomSettings({ floorShine: 0.2 }, 3)).toMatchObject({ floor: "concrete", floorShine: 0.2 });
  });

  it("hangs the works one by one unless a look says in groups (D1080), where every plaque is under its work, and takes no other name", () => {
    expect(roomSettings(undefined, 3)).toMatchObject({ hanging: "even", plaques: "beside" });
    expect(roomChoices({ hanging: "groups" }, 3)).toMatchObject({ hanging: "groups" });
    expect(hangChoices({ hanging: "groups" })).toEqual({ hanging: "groups", plaques: "below" });
    expect(hangChoices({ hanging: "groups", plaques: "beside" })).toEqual({ hanging: "groups", plaques: "below" });
    expect(hangChoices({ hanging: "even", plaques: "beside" })).toEqual({ hanging: "even", plaques: "beside" });
    expect(hangChoices({ hanging: "clusters" } as unknown as RoomChoices)).toEqual({});
  });

  it("hangs the plaques beside the works unless a look says below (D1077), and takes no other name", () => {
    expect(roomSettings(undefined, 3)).toMatchObject({ plaques: "beside" });
    expect(roomSettings({ plaques: "below" }, 3)).toMatchObject({ plaques: "below" });
    expect(roomChoices({ plaques: "below" }, 3)).toMatchObject({ plaques: "below" });
    expect(hangChoices({ plaques: "below" })).toEqual({ plaques: "below" });
    expect(hangChoices({ plaques: "above" } as unknown as RoomChoices)).toEqual({});
    // Beside: a plaque's middle is to the right of its work, at the height every plaque hangs. Below: under the work's left end.
    const [w, h, y, high] = [0.6, 0.9, 1.5, 0.1];
    expect(plaquePlace("beside", w, h, y, high)).toEqual({ x: w / 2 + PLAQUE.off, y: PLAQUE.y - y });
    const under = plaquePlace("below", w, h, y, high);
    expect(under.x - PLAQUE.wide / 2).toBeCloseTo(-w / 2);
    expect(under.y + high / 2).toBeCloseTo(-h / 2 - PLAQUE.under);
  });

  it("has glass where it suits the work unless a look says every work or none (D1080)", () => {
    // A page says it only where it differs from the room's own: one saved without the key has what suits, one that chose glass keeps it.
    for (const look of [undefined, {}, { frames: "oak" }] satisfies (ShowroomLook | undefined)[]) expect(roomSettings(look, 3)).toMatchObject({ surface: "suits" });
    for (const surface of SHOWROOM_SURFACES) {
      expect(roomSettings({ surface }, 3)).toMatchObject({ surface });
      expect(roomChoices({ surface }, 3)).toMatchObject({ surface });
      expect(finishChoices({ surface })).toEqual({ surface });
    }
    expect(finishChoices({ surface: "ice" } as unknown as RoomChoices)).toEqual({});
  });

  it("takes a canvas's sides by name (D1076): the picture carried round unless a look says white or black", () => {
    expect(roomSettings(undefined, 3)).toMatchObject({ canvasEdge: "picture" });
    expect(roomSettings({ frames: "canvas", canvasEdge: "white" }, 3)).toMatchObject({ frames: "canvas", canvasEdge: "white" });
    expect(finishChoices({ canvasEdge: "black" })).toEqual({ canvasEdge: "black" });
    // A name the room does not know is left out, so the sides stay as they were.
    expect(finishChoices({ canvasEdge: "gold" } as unknown as RoomChoices)).toEqual({});
    // Only a side with a colour of its own is painted; the picture's has none.
    expect(CANVAS_EDGES.picture.colour).toBeNull();
    for (const side of ["white", "black"] as const) expect(CANVAS_EDGES[side].colour).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("the three rooms and the passage", () => {
  it("names a look that is one of the three as it comes, and no other", () => {
    expect(showroomRoomOf(undefined)).toBe("gallery");
    expect(showroomRoomOf({})).toBe("gallery");
    expect(showroomRoomOf({ ...SHOWROOM_ROOMS.evening })).toBe("evening");
    expect(showroomRoomOf({ ...SHOWROOM_ROOMS.dark })).toBe("dark");
    expect(showroomRoomOf({ ...SHOWROOM_ROOMS.dark, frames: "white" })).toBeNull();
    expect(showroomRoomOf({ wallShine: 0.5 })).toBeNull();
    // A key set to undefined is a key left out.
    expect(showroomRoomOf({ mood: undefined })).toBe("gallery");
  });

  it("opens a second room once one is full, unless the owner chose", () => {
    expect(showroomPassage(undefined, SHOWROOM_ONE_ROOM_MAX.even)).toBe("none");
    expect(showroomPassage(undefined, SHOWROOM_ONE_ROOM_MAX.even + 1)).toBe("black");
    // In groups one room holds more (D1080).
    expect(showroomPassage({ hanging: "groups" }, SHOWROOM_ONE_ROOM_MAX.groups)).toBe("none");
    expect(showroomPassage({ hanging: "groups" }, SHOWROOM_ONE_ROOM_MAX.groups + 1)).toBe("black");
    expect(showroomPassage({ hanging: "groups", passage: "slats" }, 2)).toBe("slats");
    expect(showroomPassage({ passage: "slats" }, 2)).toBe("slats");
    expect(showroomPassage({ passage: "none" }, 30)).toBe("none");
  });
});

describe("how a work hangs", () => {
  it("hangs a product's own size, its picture keeping its own shape (D1050)", () => {
    const near = (hung: { width: number; height: number }, width: number, height: number) => {
      expect(hung.width).toBeCloseTo(width, 6);
      expect(hung.height).toBeCloseTo(height, 6);
    };
    // The picture and the size agree: the size as it is, whatever the showroom's usual side.
    near(hungSize({ widthCm: 50, heightCm: 70 }, 50 / 70, 90), 0.5, 0.7);
    // The sides typed the other way round: the picture says which way it hangs, and its longest side is the product's.
    near(hungSize({ widthCm: 70, heightCm: 50 }, 50 / 70), 0.5, 0.7);
    // A picture of another shape is never stretched to the size.
    near(hungSize({ widthCm: 50, heightCm: 70 }, 2), 0.7, 0.35);
    // A picture whose shape nobody knows hangs in the shape of its size.
    near(hungSize({ widthCm: 50, heightCm: 70 }, null), 0.5, 0.7);
  });

  it("keeps a sized work within what a room can take", () => {
    expect(hungSize({ widthCm: 2, heightCm: 3 }, null).height).toBe(SHOWROOM_HUNG_CM.min / 100);
    expect(hungSize({ widthCm: 900, heightCm: 600 }, 1.5)).toEqual({ width: SHOWROOM_HUNG_CM.max / 100, height: SHOWROOM_HUNG_CM.max / 150 });
  });

  it("hangs a work without a size by its picture's shape, its longest side as set", () => {
    // Nobody gave it one, so the room may hang it larger (D1080); what the owner set stands.
    expect(hungSize(null, 2)).toEqual({ width: 0.7, height: 0.35, unsized: true });
    expect(hungSize(null, 0.5)).toEqual({ width: 0.35, height: 0.7, unsized: true });
    expect(hungSize(null, 1, 100)).toEqual({ width: 1, height: 1 });
  });

  it("keeps the side within what an owner may set, and a shape within what a wall can take", () => {
    expect(hungSize(null, 1, 5)).toEqual({ width: SHOWROOM_SIDE_CM.min / 100, height: SHOWROOM_SIDE_CM.min / 100 });
    expect(hungSize(null, 1, 900)).toEqual({ width: SHOWROOM_SIDE_CM.max / 100, height: SHOWROOM_SIDE_CM.max / 100 });
    expect(hungSize(null, 40).height).toBeCloseTo(0.7 / 4);
    // A shape nobody knows hangs upright, four to five.
    expect(hungSize(null, null)).toEqual({ width: 0.7 * 0.8, height: 0.7, unsized: true });
    expect(hungSize({ widthCm: 0, heightCm: 70 }, null)).toEqual({ width: 0.7 * 0.8, height: 0.7, unsized: true });
  });

  it("asks a picture by the widths its files have, and by the library's own where they are not known", () => {
    expect(pictureSteps([{ url: "a", width: 480 }, { url: "b", width: 800 }, { url: "c", width: 1400 }])).toEqual([480, 800, 1400]);
    expect(pictureSteps([{ url: "a", width: null }])).toEqual([480]);
    expect(pictureSteps([{ url: "a", width: 480 }, { url: "c", width: null }])).toEqual([480, 800]);
  });

  it("says a size as a label does, its decimal as the page's language writes it", () => {
    expect(sizeWords({ widthCm: 50, heightCm: 70 }, "en-GB")).toBe("50 × 70 cm");
    expect(sizeWords({ widthCm: 29.7, heightCm: 42.04 }, "en-GB")).toBe("29.7 × 42 cm");
    expect(sizeWords({ widthCm: 29.7, heightCm: 42.04 }, "nb-NO")).toBe("29,7 × 42 cm");
    // No thousands separator in a long side, and a locale nobody knows reads as English.
    expect(sizeWords({ widthCm: 1200, heightCm: 2000 }, "nb-NO")).toBe("1200 × 2000 cm");
    expect(sizeWords({ widthCm: 29.7, heightCm: 42 }, "not a locale")).toBe("29.7 × 42 cm");
    expect(sizeWords(null, "en-GB")).toBe("");
  });

  it("says on its plaque what it costs as every price of the store is written: with the decimals of a whole amount, or without where the store leaves them off (D429)", () => {
    const m = { fromPrice: "From", freeGift: "Free" }, plain = (text: string) => text.replace(/\s/g, " ");
    const says = (amountMinor: number, decimals?: "always" | "hide_whole", from = false) => plain(plaquePrice({ amountMinor, currency: "NOK", decimals }, from, m, "nb-NO"));
    for (const kept of [undefined, "always"] as const) expect(says(79000, kept)).toBe("790,00 kr");
    expect(says(79000, "hide_whole")).toBe("790 kr");
    expect(says(79050, "hide_whole")).toBe("790,50 kr");
    expect(says(79000, "hide_whole", true)).toBe("From 790 kr");
    expect([says(0), says(0, "hide_whole", true)]).toEqual(["Free", "From 0 kr"]);
    expect(plain(plaquePrice({ amountMinor: 0, currency: "NOK", free: false }, false, m, "nb-NO"))).toBe("0,00 kr");
  });
});

describe("the still picture", () => {
  it("is the gallery by day: chalk over concrete, black frames, no lamp's pool", () => {
    expect(stillOf(undefined)).toEqual({ wall: "#eeeae3", floor: "#a9a59e", frame: "#161514", mount: false, frameless: false, pool: 0, lamp: "#ffe6cc" });
  });

  it("darkens with the light and pools a lamp on each work", () => {
    const dark = stillOf({ ...SHOWROOM_ROOMS.dark });
    expect(dark.pool).toBeGreaterThan(0.8);
    expect(parseInt(dark.wall.slice(1, 3), 16)).toBeLessThan(0x2f);
    // The spots turned down take the pool with them.
    expect(stillOf({ mood: "spotlight", spots: 0 }).pool).toBe(0);
  });

  it("takes the owner's own colours, and only colours", () => {
    expect(stillOf({ wallColour: "#102030", floorColour: "#AABBCC", spotsColour: "#ff0000" })).toMatchObject({ wall: "#102030", floor: "#aabbcc", lamp: "#ff0000" });
    expect(stillOf({ wallColour: "red" }).wall).toBe("#eeeae3");
    expect(stillOf({ frames: "white" }).mount).toBe(true);
    // A room of frameless canvases (D1074) paints no frame and no mount round a work.
    expect(stillOf({ frames: "canvas" })).toMatchObject({ frameless: true, mount: false });
    expect(stillOf({ frames: "oak" }).frameless).toBe(false);
    // Each work in the frame that suits it: a few colours in turn until it is known which, and then its own.
    expect(new Set(stillOf({ frames: "suited" }).frames).size).toBeGreaterThan(2);
    expect(stillOf({ frames: "oak" }).frames).toBeUndefined();
    const frames = suitedFrames({ frames: "suited" }, [1, 2, 3].map((n) => ({ id: `w${n}`, size: null, aspect: 0.8, made: { on: "canvas" as const, year: 1850 + 30 * n } })));
    for (const frame of Object.values(frames)) expect(stillFrame(frame) ?? "#000000").toMatch(/^#[0-9a-f]{6}$/);
    expect(stillFrame("canvas")).toBeNull();
  });

  it("mixes two colours by a share", () => {
    expect(mixColours("#000000", "#ffffff", 0)).toBe("#000000");
    expect(mixColours("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(mixColours("#000000", "#ffffff", 0.5)).toBe("#808080");
    expect(mixColours("#102030", "#102030", 7)).toBe("#102030");
  });
});

describe("a link to one work", () => {
  it("reads the work an address names", () => {
    expect(workInHash("#showroom=moon-jar")).toBe("moon-jar");
    expect(workInHash("showroom=bl%C3%A5-time")).toBe("blå-time");
    expect(workInHash("#showroom=")).toBeNull();
    expect(workInHash("#other=moon-jar")).toBeNull();
    expect(workInHash("#showroom=%E0%A4%A")).toBeNull();
    expect(workInHash("")).toBeNull();
  });

  it("fills a sentence's numbers and leaves what it was not given", () => {
    expect(fillWords("{i} of {n}", { i: 2, n: 12 })).toBe("2 of 12");
    expect(fillWords("{n} works, {name}", { n: 3 })).toBe("3 works, {name}");
  });
});

describe("a showroom on a page", () => {
  const nextId = (() => {
    let n = 0;
    return () => `s${(n += 1)}`;
  })();

  it("starts as every product, newest first, in the gallery", () => {
    const block = newBlock("showroom", nextId);
    expect(block).toMatchObject({ type: "showroom", categories: [], tags: [], sort: "newest", limit: SHOWROOM_WORKS_DEFAULT, title: "", text: "" });
    expect(pageBlockSchema.safeParse(block).success).toBe(true);
  });

  it("keeps a look of the room's own names, and refuses any other", () => {
    const block = { ...newBlock("showroom", nextId), look: { mood: "evening", floor: "parquet", floorTint: "gold", wallShine: 0.4, glow: false } };
    expect(pageBlockSchema.safeParse(block).success).toBe(true);
    expect(pageBlockSchema.safeParse({ ...block, look: { mood: "midnight" } }).success).toBe(false);
    // Glass on a garden (D1069): each switch is kept only as on, and the season, the blinds and the roof's glass by their names.
    const glazed = { ...block, look: { garden: true, cornerWest: true, cornerEast: true, garden2: true, corner2West: true, corner2East: true, season: "autumn", blinds: "vertical", blindTurn: 0.4, blindColour: "#aabbcc", blindSheer: 0.2, cornerBlinds: "vertical", cornerBlindTurn: 0.8, skylight: "tinted" } };
    expect(pageBlockSchema.parse(glazed)).toEqual(glazed);
    for (const look of [{ garden: false }, { cornerWest: "yes" }, { garden2: false }, { corner2East: 1 }, { season: "monsoon" }, { blinds: "roller" }, { blindTurn: 1.5 }, { blindColour: "grey" }, { cornerBlinds: "roller" }, { cornerBlindTurn: -0.1 }, { skylight: "frosted" }]) {
      expect(pageBlockSchema.safeParse({ ...block, look }).success).toBe(false);
    }
    expect(pageBlockSchema.safeParse({ ...block, look: { wallShine: 2 } }).success).toBe(false);
    // Which garden lies behind it (D1080): one of three names.
    for (const outside of SHOWROOM_OUTSIDES) expect(pageBlockSchema.parse({ ...block, look: { garden: true, outside } })).toEqual({ ...block, look: { garden: true, outside } });
    expect(pageBlockSchema.safeParse({ ...block, look: { outside: "beach" } }).success).toBe(false);
    // How the roof's glass is divided (D1080) is kept only as one of its two names; a page saved before there were two says none, and has large panes.
    const narrow = { ...block, look: { roof: "narrow" } };
    expect(pageBlockSchema.parse(narrow)).toEqual(narrow);
    expect(pageBlockSchema.safeParse({ ...block, look: { roof: "round" } }).success).toBe(false);
    expect(roomSettings({ skylight: "tinted" }, 3)).toMatchObject({ roof: "large" });
    // The bench of the photoreal look is one of three names; a page that says none, as all did before there was a choice, has none.
    for (const bench of SHOWROOM_BENCHES) expect(pageBlockSchema.parse({ ...block, look: { photo: true, bench } })).toEqual({ ...block, look: { photo: true, bench } });
    expect(pageBlockSchema.safeParse({ ...block, look: { bench: "marble" } }).success).toBe(false);
    expect(roomSettings({ photo: true }, 3)).toMatchObject({ bench: "none" });
    // A canvas's sides (D1076) are one of three names.
    const sided = pageBlockSchema.safeParse({ ...block, look: { frames: "canvas", canvasEdge: "black" } });
    expect(sided.success && sided.data.type === "showroom" && sided.data.look).toEqual({ frames: "canvas", canvasEdge: "black" });
    expect(pageBlockSchema.safeParse({ ...block, look: { canvasEdge: "gold" } }).success).toBe(false);
    // What a work is seen through (D1080) is one of three, and a page that chose glass or none before there were three still opens.
    for (const surface of SHOWROOM_SURFACES) expect(pageBlockSchema.parse({ ...block, look: { surface } })).toEqual({ ...block, look: { surface } });
    expect(pageBlockSchema.safeParse({ ...block, look: { surface: "ice" } }).success).toBe(false);
    // Where the plaques hang (D1077) is one of two names; the list under the door is only ever kept as off.
    const close = pageBlockSchema.safeParse({ ...block, look: { plaques: "below" }, list: false });
    expect(close.success && close.data.type === "showroom" && [close.data.look, close.data.list]).toEqual([{ plaques: "below" }, false]);
    expect(pageBlockSchema.safeParse({ ...block, look: { plaques: "above" } }).success).toBe(false);
    // And how the works hang (D1080).
    const groups = pageBlockSchema.safeParse({ ...block, look: { hanging: "groups" } });
    expect(groups.success && groups.data.type === "showroom" && groups.data.look).toEqual({ hanging: "groups" });
    expect(pageBlockSchema.safeParse({ ...block, look: { hanging: "clusters" } }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, list: true }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, look: { wallColour: "red" } }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, limit: SHOWROOM_WORKS_MAX + 1 }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, sideCm: 5 }).success).toBe(false);
  });

  it("keeps where its works were hung by hand, by product, and refuses a place or a size no room has (D1068)", () => {
    const id = "0b9f6a52-3f1c-4a8e-9d64-2f6f0c1e7a11";
    // Every key there is: the page's schema drops one it does not name without a word.
    const hang: Required<ShowroomHanging> = { width: 700, side: 110, works: { [id]: { at: { room: 0, wall: "north", x: -120, y: 160 }, scale: 1.5 } } };
    const block = { ...newBlock("showroom", nextId), hang };
    const kept = pageBlockSchema.safeParse(block);
    expect(kept.success && kept.data.type === "showroom" ? kept.data.hang : null).toEqual(hang);
    // A hanging that names no work is none: the room hangs them all.
    const none = pageBlockSchema.safeParse({ ...block, hang: { width: 700, works: {} } });
    expect(none.success && none.data.type === "showroom" ? none.data.hang : null).toBeUndefined();
    const refused = [
      { works: { "the-first-work": { scale: 2 } } },
      { works: { [id]: { scale: 9 } } },
      { works: { [id]: { at: { room: 2, wall: "north", x: 0, y: 150 } } } },
      { works: { [id]: { at: { room: 0, wall: "ceiling", x: 0, y: 150 } } } },
      { works: { [id]: { at: { room: 0, wall: "north", x: 0, y: -5 } } } },
      { width: 50, works: { [id]: { scale: 2 } } },
    ];
    expect(refused.map((one) => pageBlockSchema.safeParse({ ...block, hang: one }).success)).toEqual(refused.map(() => false));
    // A work at another size than its own is resized; one only moved, or named by nothing, is not.
    expect(resized(hang, id)).toBe(true);
    expect(resized({ works: { [id]: { at: hang.works[id].at, scale: 1 } } }, id)).toBe(false);
    expect(resized(hang, "constructor")).toBe(false);
    expect(resized(undefined, id)).toBe(false);
  });

  it("lets go of the places given by hand as another way to hang the works is chosen, and gives them back with the former way (D1080)", () => {
    const hang: ShowroomHanging = { width: 700, works: { a: { at: { room: 0, wall: "north", x: -120, y: 160 } } } };
    const groups = hungAnew({ mood: "evening", hanging: "groups" }, { look: { mood: "evening" }, hang }, null);
    expect(groups).toEqual({ hang: null, letGo: { hanging: "even", hang } });
    // Straight back: the works hang where the owner hung them. The same the other way round, and where the whole look changed with it.
    expect(hungAnew({}, { look: { hanging: "groups" }, hang: null }, groups!.letGo)).toEqual({ hang, letGo: null });
    expect(hungAnew({ hanging: "groups" }, { look: {}, hang: null }, { hanging: "groups", hang })).toEqual({ hang, letGo: null });
    // A work was moved since (whoever moves one forgets what was let go of): those are the places to come back to now.
    const moved: ShowroomHanging = { width: 500, works: { a: { at: { room: 0, wall: "west", x: 0, y: 150 } } } };
    expect(hungAnew({}, { look: { hanging: "groups" }, hang: moved }, null)).toEqual({ hang: null, letGo: { hanging: "groups", hang: moved } });
    // Nothing was hung by hand: there is nothing to keep, and nothing comes back.
    expect(hungAnew({ hanging: "groups" }, { look: {}, hang: null }, null)).toEqual({ hang: null, letGo: null });
    // Anything else that is changed leaves every work where it is.
    expect(hungAnew({ frames: "oak", hanging: "groups" }, { look: { hanging: "groups" }, hang }, null)).toBeNull();
    expect(hungAnew({ hanging: "even" }, { look: {}, hang }, null)).toBeNull();
  });

  it("keeps the size the works were hung by hand at as the owner lets the walls choose again (D1080)", () => {
    const hang: ShowroomHanging = { width: 700, works: { a: { scale: 2 } } };
    expect(sideChosen("auto", { sideCm: 120, hang })).toEqual({ sideCm: undefined, hang: { ...hang, side: 120 } });
    expect(sideChosen("own", { hang: { ...hang, side: 120 } })).toEqual({ sideCm: 120 });
    // With none hung by hand there is nothing to keep it for; and a size of one's own starts at the usual one.
    expect(sideChosen("auto", { sideCm: 120 })).toEqual({ sideCm: undefined });
    expect(sideChosen("own", {})).toEqual({ sideCm: SHOWROOM_SIDE_CM.usual });
  });

  it("hands the open room only places on a room's own walls and sizes within its limits", () => {
    const pin = { room: 0 as const, wall: "north" as const, s: 1.2, y: 1.5 };
    const asked = { hang: [{ pin, scale: 9 }, { pin: { ...pin, room: 3 } }, null, { scale: 1 }, { scale: 0.1 }], atLeast: 900 } as unknown as RoomChoices;
    expect(hangChoices(asked)).toEqual({ hang: [{ pin, scale: 4 }, null, null, null, { scale: 0.25 }], atLeast: 60 });
    expect(hangChoices({})).toEqual({});
  });

  it("is listed as a product grid of the same works: the store's own, or the store and market it names", () => {
    const block = { ...newBlock("showroom", nextId), categories: ["c1"], tags: ["t1"], sort: "priceLow", limit: 9 } as ShowroomBlock;
    const own = showroomList(block, true, true);
    expect(own).toMatchObject({ type: "contentGrid", source: { type: "products" }, categories: ["c1"], tags: ["t1"], sort: "priceLow", limit: 9, headingLevel: 4 });
    expect(own.show).toMatchObject({ image: true, heading: true, price: true, button: true });
    const from = { storeId: "0b2f3d0e-6f1c-4b53-9f0e-1c2d3e4f5a6b", market: "NO" };
    expect(showroomList({ ...block, from }, false, false)).toMatchObject({ source: { type: "products", ...from }, headingLevel: 3 });
    // What the builder's canvas asks the works by is a grid the page model takes.
    expect(pageBlockSchema.safeParse(showroomList({ ...block, categories: [], tags: [], from }, false, false)).success).toBe(true);
  });

  it("keeps a sold work's sticker: its words short and the owner's own, its switch only when it is off (D1052)", () => {
    const block = newBlock("showroom", nextId);
    expect(block).not.toHaveProperty("sticker");
    expect(pageBlockSchema.parse({ ...block, sticker: false, stickerText: "  Acquired " })).toMatchObject({ sticker: false, stickerText: "Acquired" });
    expect((pageBlockSchema.parse({ ...block, stickerText: "   " }) as ShowroomBlock).stickerText).toBeUndefined();
    expect(pageBlockSchema.safeParse({ ...block, sticker: true }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, stickerText: "x".repeat(SHOWROOM_STICKER_MAX + 1) }).success).toBe(false);
  });

  it("sells by auction only a store's own category or tag until an end, with hidden limits unless the owner opens the bidding (D1062)", () => {
    const block = { ...newBlock("showroom", nextId), categories: ["2c9e1f4a-5b6d-4e7f-8a9b-0c1d2e3f4a5b"], buyUntil: "2027-01-10T18:00:00.000Z" };
    expect(block).not.toHaveProperty("auction");
    expect(pageBlockSchema.parse({ ...block, auction: true })).toMatchObject({ auction: true });
    expect(pageBlockSchema.parse({ ...block, auction: true })).not.toHaveProperty("bidding");
    expect(pageBlockSchema.parse({ ...block, auction: true, bidding: "open" })).toMatchObject({ auction: true, bidding: "open" });
    expect(pageBlockSchema.safeParse({ ...block, auction: true, bidding: "closed" }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, auction: false }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, auction: true, buyUntil: undefined }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, auction: true, categories: [] }).success).toBe(false);
    const from = { storeId: "0b2f3d0e-6f1c-4b53-9f0e-1c2d3e4f5a6b", market: "NO" };
    expect(pageBlockSchema.safeParse({ ...block, auction: true, from }).success).toBe(false);
  });

  it("keeps the sticker switched off through the builder's merge, and takes the key out when it is switched on again", () => {
    const row = newRow("1", nextId);
    const block = newBlock("showroom", nextId) as ShowroomBlock;
    const rows = [{ ...row, columns: [{ ...row.columns[0], blocks: [block] }] }];
    const off = patchBlock<ShowroomBlock>(rows, block.id, { sticker: false });
    expect(findBlock(off, block.id)?.block).toMatchObject({ sticker: false });
    expect(findBlock(patchBlock<ShowroomBlock>(off, block.id, { sticker: undefined }), block.id)?.block).not.toHaveProperty("sticker");
  });

  it("keeps the dates its works can be bought between as moments in UTC, the last after the first (D1053)", () => {
    const block = newBlock("showroom", nextId) as ShowroomBlock;
    expect(block).not.toHaveProperty("buyFrom");
    // A moment written with an offset is kept as the same moment in UTC: the one form the database compares.
    expect(pageBlockSchema.parse({ ...block, buyFrom: "2026-12-20T18:00:00+01:00", buyUntil: "2026-12-23T17:00:00Z" })).toMatchObject({
      buyFrom: "2026-12-20T17:00:00.000Z",
      buyUntil: "2026-12-23T17:00:00.000Z",
    });
    expect(pageBlockSchema.safeParse({ ...block, buyUntil: "2026-12-23T17:00:00.000Z" }).success).toBe(true);
    const same = pageBlockSchema.safeParse({ ...block, buyFrom: "2026-12-23T17:00:00.000Z", buyUntil: "2026-12-23T17:00:00.000Z" });
    expect(same.success ? [] : same.error.issues.map((issue) => issue.message)).toEqual(["The last moment the works can be bought must come after the first."]);
    // A day without a time, and a time on nobody's clock, are not moments.
    expect(pageBlockSchema.safeParse({ ...block, buyFrom: "2026-12-20" }).success).toBe(false);
    expect(pageBlockSchema.safeParse({ ...block, buyFrom: "2026-12-20T18:00" }).success).toBe(false);
    // The builder takes a date out again by its key.
    const row = newRow("1", nextId);
    const rows = [{ ...row, columns: [{ ...row.columns[0], blocks: [{ ...block, buyFrom: "2026-12-20T17:00:00.000Z" }] }] }];
    expect(findBlock(patchBlock<ShowroomBlock>(rows, block.id, { buyFrom: undefined }), block.id)?.block).not.toHaveProperty("buyFrom");
  });

  it("has the sticker's own words translated with the page's, and none to translate where the owner wrote none", () => {
    const seen: string[] = [];
    const visit = (key: string, value: PageText): PageText => {
      seen.push(key.split(".").pop() ?? key);
      return typeof value === "string" ? `${value}!` : value;
    };
    const block = { ...newBlock("showroom", nextId), title: "Winter", stickerText: "Acquired" } as ShowroomBlock;
    expect(mapBlockTexts(block, visit)).toMatchObject({ title: "Winter!", stickerText: "Acquired!" });
    expect(seen).toContain("stickerText");
    seen.length = 0;
    expect(mapBlockTexts({ ...block, stickerText: undefined }, visit)).not.toHaveProperty("stickerText", expect.any(String));
    expect(seen).not.toContain("stickerText");
  });

  it("has its list's columns written by the page's stylesheet, as a product grid's are: three across, two on a tablet and a phone", () => {
    const block = newBlock("showroom", nextId) as ShowroomBlock;
    const css = partCss([], "site", DEFAULT_BREAKPOINTS, "media", [block]);
    // Under the door and alone, on a store's page and on Kaizena Flow's, the list is the one class.
    const lists = [showroomList(block, true, true), showroomList(block, true, false), showroomList(block, false, false)].map((list) => gridListStyle(list).className);
    expect(new Set(lists).size).toBe(1);
    expect(lists[0]).not.toBe("");
    const columns = (width: number) => partStyleAt(css, lists[0].split(" "), width)["--grid-cols"];
    expect([columns(WIDTHS.xl), columns(WIDTHS.md), columns(WIDTHS.sm)]).toEqual(["3", "2", "2"]);
  });
});

describe("the room over the page", () => {
  it("has the camera's darker corners and nothing like a film's grain: the owner wants none one can see", () => {
    const room = readFileSync(join(process.cwd(), "src/components/showroom-room.tsx"), "utf8");
    expect(room).toContain('className="kfs-lens"');
    expect(`${SHOWROOM_CSS}${room}`).not.toMatch(/grain|noise|createImageData/i);
  });
});

describe("a work that is sold (D1052)", () => {
  it("is one whose stock says none is left: a backorder, a pre-order and a download are not", () => {
    expect(isSold({ stock: { kind: "out", text: "Sold out" } })).toBe(true);
    for (const kind of ["in_stock", "low", "backorder", "preorder"] as const) expect(isSold({ stock: { kind, text: "" } })).toBe(false);
    expect(isSold({ stock: null })).toBe(false);
    expect(isSold(undefined)).toBe(false);
  });

  it("gets a sticker in the owner's words, the page language's without any, and none where the owner hangs none", () => {
    expect(stickerWords({}, "Sold")).toBe("Sold");
    expect(stickerWords({ stickerText: " Acquired " }, "Sold")).toBe("Acquired");
    expect(stickerWords({ stickerText: "  " }, "Solgt")).toBe("Solgt");
    expect(stickerWords({ sticker: false, stickerText: "Acquired" }, "Sold")).toBeNull();
  });

  it("is the one red on the page, in the label and in the room", () => {
    expect(SHOWROOM_STICKER_RED).toMatch(/^#[0-9a-f]{6}$/);
    expect(SHOWROOM_CSS).toContain(`.kfs-sticker,.kfs-body>.kfs-sold{`);
    expect(SHOWROOM_CSS).toContain(`background:${SHOWROOM_STICKER_RED}`);
  });

  it("hangs over the plaque without reaching the next work or a corner", () => {
    // From the plaque's left edge, at most this far from the frame; the least wall between two works is 1.1 m and to a corner 0.9 m.
    const reach = PLAQUE.off - PLAQUE.wide / 2 + STICKER.wide;
    expect(reach).toBeLessThan(0.45);
    expect(STICKER.high).toBeLessThan(PLAQUE.wide / 1.6);
  });
});

describe("the photoreal look (D1080)", () => {
  it("is how a room is drawn, not which room it is: it stays on when another room is chosen", () => {
    expect(showroomRoomOf({ photo: true })).toBe("gallery");
    expect(showroomRoomOf({ ...SHOWROOM_ROOMS.dark, photo: true })).toBe("dark");
    expect(startFrom("evening", { photo: true, wallShine: 0.4 })).toEqual({ ...SHOWROOM_ROOMS.evening, photo: true });
    expect(startFrom("gallery", { mood: "evening" })).toEqual({});
    expect(startFrom("dark", undefined)).toEqual(SHOWROOM_ROOMS.dark);
    // How the works hang goes with the rest, but not from under works that were hung by hand in it.
    expect(startFrom("evening", { hanging: "groups" })).toEqual(SHOWROOM_ROOMS.evening);
    expect(startFrom("evening", { hanging: "groups" }, { works: { a: { scale: 2 } } })).toEqual({ ...SHOWROOM_ROOMS.evening, hanging: "groups" });
  });

  it("has a bench only where somebody chose one, and the bench is no part of which room it is: it goes along to another", () => {
    expect(SHOWROOM_BENCHES).toEqual(["none", "leather", "oak"]);
    expect(roomSettings({ photo: true }, 5)).toMatchObject({ bench: "none" });
    expect(showroomRoomOf({ ...SHOWROOM_ROOMS.dark, photo: true, bench: "leather" })).toBe("dark");
    expect(startFrom("evening", { photo: true, bench: "oak" })).toEqual({ ...SHOWROOM_ROOMS.evening, photo: true, bench: "oak" });
  });

  it("leaves nothing behind that hides which room it is: what it alone draws counts only while it is on", () => {
    for (const alone of [{ worn: 0.4 }, { building: false }] as const) {
      expect(showroomRoomOf({ ...SHOWROOM_ROOMS.dark, ...alone, photo: true })).toBeNull();
      expect(showroomRoomOf({ ...SHOWROOM_ROOMS.dark, ...alone })).toBe("dark");
    }
  });

  it("is kept by a page only when it is on", () => {
    let next = 0;
    const kept = (look: unknown) => (pageBlockSchema.parse({ ...newBlock("showroom", () => `n${(next += 1)}`), look }) as ShowroomBlock).look;
    expect(kept({ photo: true })).toEqual({ photo: true });
    expect(pageBlockSchema.safeParse({ ...newBlock("showroom", () => "n0"), look: { photo: "yes" } }).success).toBe(false);
  });
});

describe("a drawing among the works", () => {
  it("is known by its address, whatever follows the file's name", () => {
    expect(isDrawing("/demo/lamp.svg")).toBe(true);
    expect(isDrawing("https://pictures.example/store/print.SVG?v=2")).toBe(true);
    expect(isDrawing("https://pictures.example/store/print.svg#frame")).toBe(true);
    expect(isDrawing("https://pictures.example/store/svg.webp")).toBe(false);
    expect(isDrawing("https://pictures.example/store/print.svg.png")).toBe(false);
  });
});

describe("whose works a showroom on a store's page hangs (D1063)", () => {
  const from = { storeId: "798341eb-7421-4327-b4f6-1eb2d41d4732", market: "NO" };
  const house = "316da88c-73eb-40c6-990e-792997cf21fe";
  it("hangs the named store's works only on Kaizena Flow's own store", () => {
    expect(borrowedWorks({ from }, house, true)).toEqual(from);
    expect(borrowedWorks({ from }, "1b1f0f4e-0000-4000-8000-000000000001", false)).toBeNull();
    expect(borrowedWorks({}, house, true)).toBeNull();
    expect(borrowedWorks({ from: { ...from, storeId: house } }, house, true)).toBeNull();
    // The platform's own pages have no owner: they read `from` as before.
    expect(borrowedWorks({ from }, null, false)).toBeNull();
  });
});

describe("the sets a work is sold in (D1078)", () => {
  const set = (id: string, works: string[], only = false): ShowroomSet => ({ id, title: id, href: `/p/${id}`, works, units: works.length, only, amount: 100 });

  it("are the ones that hold it, those that sell it only so first, and two at most", () => {
    const sets = [set("a", ["w1", "w2"]), set("b", ["w2", "w3"]), set("c", ["w1", "w3"], true), set("d", ["w1", "w2", "w3"])];
    expect(setsOf(sets, "w1").map((s) => s.id)).toEqual(["c", "a"]);
    expect(setsOf(sets, "w2").map((s) => s.id)).toEqual(["a", "b"]);
    expect(setsOf(sets, "w9")).toEqual([]);
  });

  it("leave out the set itself where it hangs as a work", () => {
    expect(setsOf([set("a", ["a", "w1"])], "a")).toEqual([]);
  });
});
