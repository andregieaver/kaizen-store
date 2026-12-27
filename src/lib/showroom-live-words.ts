import type { ShowroomSettingsMessages } from "./admin-messages/showroom-settings.en";

/**
 * The words of *Customise* inside the room on the live site (D1067): the part of a showroom's settings words that names the room's look,
 * picked on the server (`/api/platform/editor/showroom`) and handed to the panel in the person's admin language, so a visitor's page
 * carries none of them. Types and a pick only: nothing here holds a word.
 */
export const SHOWROOM_LIVE_KEYS = [
  "customise",
  "room",
  "rooms",
  "light",
  "moods",
  "photo",
  "photoNotes",
  "walls",
  "wallKinds",
  "ceiling",
  "ceilings",
  "floor",
  "floors",
  "tint",
  "tints",
  "ownColour",
  "shine",
  "grain",
  "worn",
  "building",
  "buildingHint",
  "frames",
  "frameKinds",
  "framesHint",
  "surface",
  "surfaceHint",
  "surfaces",
  "canvasEdge",
  "canvasEdges",
  "plaques",
  "plaquesHint",
  "plaqueNames",
  "hanging",
  "hangingHints",
  "hangingBack",
  "hangingAsk",
  "hangingAnew",
  "hangingKeep",
  "hangingNames",
  "passage",
  "passageHint",
  "passages",
  "lamps",
  "lampNames",
  "dimmer",
  "lampColour",
  "glow",
  "lens",
  "skylight",
  "skylights",
  "roof",
  "roofs",
  "bench",
  "benches",
  "benchHint",
  "windows",
  "windowsHint",
  "glass",
  "season",
  "seasons",
  "outside",
  "outsides",
  "outsideHint",
  "outsideOff",
  "blinds",
  "blindsOn",
  "blindTurn",
  "blindSheer",
  "cornerBlindsOn",
  "cornerBlindTurn",
  "asItComes",
  "live",
  "hang",
] as const satisfies readonly (keyof ShowroomSettingsMessages)[];

export type ShowroomLiveWords = Pick<ShowroomSettingsMessages, (typeof SHOWROOM_LIVE_KEYS)[number]> & {
  /** The language they are in, as a `lang` attribute says it. */
  lang: string;
};

export function showroomLiveWords(words: ShowroomSettingsMessages, lang: string): ShowroomLiveWords {
  const picked = Object.fromEntries(SHOWROOM_LIVE_KEYS.map((key) => [key, words[key]])) as Pick<ShowroomSettingsMessages, (typeof SHOWROOM_LIVE_KEYS)[number]>;
  return { ...picked, lang };
}
