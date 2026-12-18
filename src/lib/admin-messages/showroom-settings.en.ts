import type { Widen } from "./common.en";

/**
 * A showroom's settings in the builder (D1047), in a catalogue of their own as a Christmas calendar's are (`advent-settings.en.ts`): not
 * handed down with the builder's words, they are answered by the editor's words action when a showroom's settings open (`panelWords` asked
 * with `"showroom"`), so an editor's first load, and every page that never opens them, carries none of them. The room's own names are the 3D room's
 * (`src/lib/showroom/room.ts`).
 */
export const showroomSettingsEn = {
  intro: "Your products hang as works in a gallery room that visitors walk through in 3D. Each work has a label with its price and Add to cart, and the same products are listed under the room.",
  platformIntro: "A store's products hang as works in a gallery room that visitors walk through in 3D. Each label links to the product in its store, and the same products are listed under the room.",
  works: "Which works hang",
  worksHint: "Products with a picture hang, the first by the door. None chosen hangs them all. A category includes its subcategories; with categories and tags, a product needs one of each.",
  room: "Room",
  rooms: { gallery: "Gallery", evening: "Evening", dark: "Dark", own: "Your own" },
  roomHints: {
    gallery: "Daylight on chalk walls and polished concrete.",
    evening: "Warm lamps on clay walls and oak boards.",
    dark: "Spotlights on dark walls and stone.",
    own: "The room as you set it under Customise.",
  },
  title: "Heading",
  titleExample: "Step into the showroom",
  text: "Words under the heading",
  textExample: "Walk through the room and see every work as it hangs.",
  wordsHint: "Empty keeps the showroom's own words, in each visitor's language.",
  selling: "Selling",
  sticker: "A sticker on a work that is sold",
  stickerHint: "A work with none left in stock keeps hanging, with a red sticker beside it and on its label. How many there are of a work is its product's stock: 1 for a one-off.",
  stickerText: "The sticker's words",
  stickerExample: "Sold",
  stickerTextHint: "Empty says Sold, in each visitor's language.",
  customise: "Customise",
  howManyHint: "Up to {one} hang in one room; more open a second room through a passage.",
  side: "A work's longest side",
  sideHint: "Each work hangs in its picture's own shape, its longest side this long.",
  light: "Light",
  moods: { daylight: "Daylight", evening: "Evening", spotlight: "Spotlight" },
  walls: "Walls",
  wallKinds: { chalk: "Chalk", clay: "Clay", ink: "Ink" },
  ceiling: "Ceiling",
  ceilings: { white: "White", clay: "Clay", ink: "Ink", mirror: "Mirror" },
  floor: "Floor",
  floors: { concrete: "Polished concrete", oak: "Oak boards", stone: "Dark stone", marble: "Marble", tiles: "Tiles", parquet: "Parquet", mirror: "Mirror" },
  tint: "The mirror's tint",
  tints: { clear: "Clear", smoke: "Smoke", amber: "Amber", gold: "Gold" },
  ownColour: "{part}: your own colour",
  shine: "{part}: shine",
  grain: "{part}: grain",
  frames: "Frames",
  frameKinds: { black: "Black", oak: "Oak", white: "White with a mount" },
  surface: "A work is seen",
  surfaces: { glass: "Behind glass", canvas: "On canvas" },
  passage: "A second room",
  passageHint: "The works are shared between two rooms, with a passage from one to the other.",
  passages: { auto: "When one room is full", black: "Always, through piano black", slats: "Always, through oak slats", none: "Never" },
  lamps: "Lamps",
  lampNames: { strips: "LED strips", halo: "Behind the frames", spots: "Ceiling spots" },
  dimmer: "{lamp}: how bright",
  lampColour: "{lamp}: colour",
  glow: "A glow round the lamps and the skylight",
  lens: "The camera's darker corners and fine grain",
  asItComes: "Back to the room as it comes",
  closed: "The room opens while your account has the Showroom extension. Until then the site shows these products as a grid.",
} as const;

export type ShowroomSettingsMessages = Widen<typeof showroomSettingsEn>;
