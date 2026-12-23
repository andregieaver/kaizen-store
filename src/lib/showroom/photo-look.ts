// What the photoreal look (D1080) makes of the owner's choices: how strong each kind of light is and in what colour, how the camera is set
// for it, and what the paints and woods are. Numbers only, so the tracer's colours, the key a room's light is kept under and the picture
// itself all come from this one place.

import { CEILING_COLOUR, FRAME_LOOKS, LAMPS, MOUNT_COLOUR, SKYLIGHTS } from "./options";
import type { LampKey, MoodKey, RoomOptions, Triple } from "./options";
import { STUFFS } from "./solid";
import type { Stuff } from "./solid";

/** The kinds of light the tracer keeps apart, each on a sheet of its own (`services/light/trace.py`). */
export const LIGHTS = ["sky", "sun", "spots", "strips", "halo"] as const;
export type LightName = (typeof LIGHTS)[number];

/**
 * Whether the photoreal look can draw a room with these choices. Not yet (they come with its next steps): glass on the garden, a mirror
 * ceiling, and any floor but the concrete. Such a room keeps the ordinary look, and its settings say so (`photoWaits()`).
 */
export const photoDraws = (options: RoomOptions): boolean =>
  options.floor === "concrete" && options.ceiling !== "mirror" && !options.garden && !options.cornerWest && !options.cornerEast && (options.passage === "none" || (!options.garden2 && !options.corner2West && !options.corner2East));

/** A colour as amounts of light, from the six digits it is written with. */
export function amounts(hex: string): Triple {
  const one = (at: number) => {
    const v = parseInt(hex.slice(at, at + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return [one(1), one(3), one(5)];
}
const by = (a: Triple, b: Triple | number): Triple => (typeof b === "number" ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]]);

interface Mood {
  /** The light of the sky and of the sun through the roof. */
  sky: Triple;
  sun: number;
  /** How strong the lamps are beside it. */
  lamps: Record<LampKey, number>;
  /** The camera: the light it takes for white (kelvin), its exposure (stops), how much what is bright glows, and how much darker its corners are. */
  white: number;
  open: number;
  glow: number;
  corners: number;
}
const MOODS: Record<MoodKey, Mood> = {
  daylight: { sky: [1, 1, 1], sun: 1, lamps: { spots: 1.1, strips: 0.4, halo: 0.3 }, white: 6100, open: 0.5, glow: 0.03, corners: 0.1 },
  evening: { sky: [0.002, 0.0034, 0.008], sun: 0, lamps: { spots: 1.9, strips: 0.2, halo: 0.42 }, white: 5600, open: 0.85, glow: 0.05, corners: 0.2 },
  spotlight: { sky: [0.0002, 0.0003, 0.0007], sun: 0, lamps: { spots: 1.9, strips: 0.03, halo: 0.3 }, white: 5600, open: 0.85, glow: 0.05, corners: 0.25 },
};

export interface PhotoLook {
  lights: Record<LightName, Triple>;
  /** What is seen of the sky through the roof's glass. */
  seenSky: Triple;
  /** Each lamp's own face. */
  strip: Triple;
  lens: Triple;
  white: number;
  open: number;
  glow: number;
  corners: number;
}

/** How strong each light is just now: a dimmer is felt evenly when the light goes by its square, and 1 is a lamp as it starts out. */
export function photoLook(options: RoomOptions): PhotoLook {
  const mood = MOODS[options.mood];
  const roof = SKYLIGHTS[options.skylight];
  const tone = amounts(roof.tone);
  const lamp = (key: LampKey) => by(amounts(options[`${key}Colour`]), mood.lamps[key] * (options[key] / LAMPS[key].level) ** 2);
  const [spots, strips, halo] = [lamp("spots"), lamp("strips"), lamp("halo")];
  return {
    lights: { sky: by(by(mood.sky, tone), roof.pass), sun: by(tone, mood.sun * roof.sun), spots, strips, halo },
    seenSky: by(by(mood.sky, tone), 1.5 * roof.pass),
    strip: by(strips, 9),
    lens: by(spots, 40),
    white: mood.white,
    open: mood.open,
    glow: options.glow ? mood.glow : 0,
    corners: options.lens ? mood.corners : 0,
  };
}

/** What a stuff is: its colour, how rough it is, how much light it mirrors seen straight on, and its grain. */
export interface Made { tone: Triple; rough: number; mirrors: number; grain: number }
const plain = (tone: Triple, rough: number, mirrors = 0.04, grain = 0): Made => ({ tone, rough, mirrors, grain });

export function madeOf(options: RoomOptions): Record<Stuff, Made> {
  const frame = FRAME_LOOKS[options.frames];
  const wall = amounts(options.wallColour);
  const matt = (shine: number) => 0.72 - 0.6 * shine;
  return {
    wall: plain(wall, matt(options.wallShine), 0.04, 2 * options.wallGrain),
    ceiling: plain(amounts(options.ceiling === "mirror" ? CEILING_COLOUR : options.ceilingColour), matt(options.ceilingShine), 0.04, 2 * options.ceilingGrain),
    floor: plain(amounts(options.floorColour), 0.2, 0.04, 2 * options.floorGrain),
    gap: plain([0.01, 0.01, 0.01], 0.9, 0),
    lacquer: plain([0.004, 0.004, 0.004], 0.035, 0.0465),
    slat: plain([1, 1, 1], 0.46),
    felt: plain([0.012, 0.012, 0.012], 1, 0),
    metal: plain([0.012, 0.012, 0.012], 0.42),
    rubber: plain([0.01, 0.01, 0.01], 0.8),
    steel: plain([0.02, 0.019, 0.018], 0.38, 0.05),
    seat: plain([1, 1, 1], 0.42),
    frame: plain(frame.grain ? [1, 1, 1] : amounts(frame.colour), frame.rough),
    mount: plain(amounts(MOUNT_COLOUR), 0.9, 0),
    work: plain([0.4, 0.38, 0.35], 0, 0.0222),
    side: plain([0.6, 0.58, 0.55], 0.7),
    back: plain([0.3, 0.25, 0.2], 0.9, 0),
    strip: plain([0, 0, 0], 1, 0),
    lens: plain([0, 0, 0], 1, 0),
    pane: plain([0, 0, 0], 0, 0),
    card: plain([0.9, 0.88, 0.83], 0.6, 0),
  };
}

const OAK: Triple = [0.42, 0.29, 0.17]; // the oak's own colour taken as a whole, for the light it throws back

/** The colours the light is traced with: what every stuff throws back at the room. */
export function tracedColours(options: RoomOptions): Partial<Record<Stuff, Triple>> {
  const made = madeOf(options);
  const wooden = new Set<Stuff>(["slat", "seat", ...(FRAME_LOOKS[options.frames].grain ? (["frame"] as const) : [])]);
  const lit = STUFFS.filter((stuff) => stuff !== "strip" && stuff !== "lens" && stuff !== "pane");
  // No paint throws back more than this, whatever its colour is written as.
  return Object.fromEntries(lit.map((stuff) => [stuff, (wooden.has(stuff) ? OAK : made[stuff].tone).map((v) => Math.round(Math.min(v, 0.86) * 1e4) / 1e4)]));
}
