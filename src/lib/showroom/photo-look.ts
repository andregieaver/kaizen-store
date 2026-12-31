// What the photoreal look (D1080) makes of the owner's choices: how strong each kind of light is and in what colour, how the camera is set
// for it, and what the paints and woods are. Numbers only, so the tracer's colours, the key a room's light is kept under and the picture
// itself all come from this one place.

import { CEILING_COLOUR, FLOORS, FRAME_LOOKS, frameFor, LAMP_NAMES, LAMPS, MOUNT_COLOUR, PASSAGES, SKYLIGHTS, TINTS } from "./options";
import type { FloorKey, LampKey, MoodKey, Pair, RoomOptions, Triple } from "./options";
import { STUFFS } from "./solid";
import type { Stuff } from "./solid";

/** The kinds of light the tracer keeps apart, each on a sheet of its own (`services/light/trace.py`). */
export const LIGHTS = ["sky", "sun", "spots", "strips", "halo"] as const;
export type LightName = (typeof LIGHTS)[number];

/** The sheets a look adds up. What is off is never fetched. */
export const litSheets = ({ lights, passage, beside }: PhotoLook): LightName[] => LIGHTS.filter((name) => [...lights[name], ...(name === beside ? passage : [])].some((v) => v > 1e-5));

/** Whether a room has glass on the garden: then the look has the garden's part of its shader, and draws the garden (`photo-garden.ts`). */
export const glazed = ({ garden, cornerWest, cornerEast, garden2, corner2West, corner2East, passage }: RoomOptions): boolean =>
  garden || cornerWest || cornerEast || (PASSAGES[passage].rooms > 1 && (garden2 || corner2West || corner2East));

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
  /** The light of the sky and of the sun through the roof, and how much of a haze the sky is seen through: it takes from its blue and makes it brighter. */
  sky: Triple;
  sun: Triple;
  haze: number;
  /**
   * What is seen of the sky itself, which is not the light it gives. By day: so many times brighter than what mirrors it shows, as bright beside
   * the room as a sky that gives this light is. Later: its own colour straight up, and what is left along the horizon where the sun went down.
   */
  seen: number | { up: Triple; low: Triple };
  /** How strong the lamps are beside it, as each starts out and turned all the way up: a spot gives the middle of its work 1 where a white wall in the sky's light gets about 0.1. */
  lamps: Record<LampKey, Pair>;
  /**
   * The strips in the slots over a passage's slats, as they start out and full up: they share the dimmer of those on the ledges. After sunset their light is what one sees of the passage from the rooms: half of what a
   * spot gives its work at the head of the wood, and next to nothing at its foot. By day it is as strong as the day itself a foot further down, and gone at the height of a door's handle: without it the wood was as
   * flat as a picture of wood.
   */
  passage: Pair;
  /** The camera: how much of the light's own colour it takes for white, how bright a white wall in the light the works hang in comes out, how much deeper than they are it shows the shadows (1: as they are), how much what is bright glows, how many times more so what is as bright as the sky, how much closer round it most of that lies, and how much darker its corners are. */
  white: number;
  bright: number;
  deep: number;
  glow: number;
  beyond: number;
  close: number;
  corners: number;
}
/**
 * By day the light is the sky's and the sun's, and the lamps only add to it on the works. A gallery has no bare sun on its walls: under a thin
 * cloud, or a blind in the roof, a floor in the sun gets three times what lies beside it, and not six times. So its boards are still seen there,
 * and a bench that stands in it throws a shadow. In the evening it is all the lamps'.
 */
export const MOODS: Record<MoodKey, Mood> = {
  daylight: { sky: [3.25, 3.25, 3.25], sun: [0.72, 0.67, 0.58], haze: 0.45, seen: 1.85, lamps: { spots: [0.08, 0.47], strips: [0.2, 0.24], halo: [0, 0.0095] }, passage: [0.009, 0.04], white: 0.94, bright: 1.15, deep: 1.3, glow: 0.01, beyond: 9, close: 30, corners: 0.03 },
  evening: { sky: [0.002, 0.0034, 0.008], sun: [0, 0, 0], haze: 0, seen: { up: [0.0095, 0.011, 0.0136], low: [0.0199, 0.0169, 0.0179] }, lamps: { spots: [1, 1.56], strips: [0.1, 0.3], halo: [0, 0.028] }, passage: [0.02, 0.055], white: 0.5, bright: 1.3, deep: 1, glow: 0.04, beyond: 0, close: 400, corners: 0.05 },
  spotlight: { sky: [0.0002, 0.0003, 0.0007], sun: [0, 0, 0], haze: 0, seen: { up: [0.001, 0.0013, 0.0018], low: [0.0022, 0.0017, 0.0014] }, lamps: { spots: [1.1, 1.72], strips: [0.002, 0.024], halo: [0, 0.023] }, passage: [0.006, 0.02], white: 0.5, bright: 1.12, deep: 1.3, glow: 0.04, beyond: 0, close: 400, corners: 0.08 },
};

/** What the tracer's sun gives a white surface that faces it through the roof's glass, and the way to it (`SUN`, `GLASS` and the job's sun in `services/light/trace.py`). */
const SUN: Triple = [3.008, 3.075, 3.041];
export const SUN_WAY: Triple = [Math.sin(2.35) * Math.cos(0.8345), Math.sin(0.8345), -Math.cos(2.35) * Math.cos(0.8345)];
/** Of what floor and walls throw about of the sun so much is always there: more than a veiled sun would give, and less than a bare one. It is on the sheets, which are not mixed anew as clouds go by. */
const THROWN = 0.2;
/** And what of the sky's own light it lets in: `SKY` times the same glass. */
const SKY: Triple = [1.35, 1.38, 1.365];

/**
 * The rooms' light was traced under a clear sky without its sun, whose light is blue: a white thing lying under it gives back 0.89, 1 and 1.22 of the three. Under an even white sky it gives back 0.96, 1 and 1.07.
 * With the clear sky's, floor and wall by the glass turned blue where a white sky and yellow trees looked in.
 * The camera has to know of it (`cameraFor`): it took this mending for a warm light, and by taking that for white made the walls as cold again.
 */
export const OVERCAST: Triple = [1.076, 0.991, 0.869];
/**
 * And so much stronger is the sun in a garden photographed at noon, beside the same sky. In the photograph it gives nearly four times what its sky does, in the room's own day six tenths: with that the
 * patch on the floor was duller than the slabs outside the glass, and with twice as much the two are alike.
 */
const NOON = 2;

export interface PhotoLook {
  /** What each kind of light on the sheets is multiplied by, and in place of the strips' what lies in the passage has from its own. */
  lights: Record<LightName, Triple>;
  passage: Triple;
  /** On which sheet the passage's own strips are: with the ledges', or over slats with the lamps behind the frames. */
  beside: LightName;
  /** What falls straight from the sun, on what faces it; the spots' own is as `lights` has it. */
  sun: Triple;
  /** Whether it is out from the first moment on. */
  clear: boolean;
  /** What is seen of the sky through the roof's glass, and its haze. */
  seenSky: Triple;
  haze: number;
  /** What the day has left along the horizon, and how many times brighter the sky itself is than what mirrors it shows. */
  afterglow: Triple;
  bare: number;
  /** Each lamp's own face: a strip's on a ledge and in the passage, what the lens scatters of one that fills a dot, and a spot's. */
  strip: [Triple, Triple];
  lines: Triple;
  lens: Triple;
  white: number;
  /** Whether its sky is made white (`OVERCAST`). */
  overcast: boolean;
  bright: number;
  deep: number;
  glow: number;
  beyond: number;
  close: number;
  corners: number;
}

/** The white of strips that go with the daylight: a little bluer than paper beside the warm spots. */
const DAY_WHITE: Triple = [0.92, 1, 1.12];
/**
 * With them the ceiling is as bright as the walls, and the camera stands so many stops lower: by as much less as the owner turns them down, so white walls under a dark ledge stay white. With more than this
 * an owner who dimmed every lamp would see the room get brighter.
 */
const LEDGE = 0.2;

/**
 * How strong each light is just now: a dimmer is felt evenly when the light goes by its square, and past the place it starts out at once more so,
 * up to all its lamp can give. What is behind the frames starts out dark: a gallery's frames throw a shadow, and a breath of light in it only
 * made that pale. In the evening the strips under the ceiling shine at a third of what they can: the ceiling is lightest at its edge then and lies in the
 * half dark further in, over walls that the lamps light, and what no lamp points at is not black, as it is in no photograph of a gallery. Turned all the
 * way up they make the ceiling as bright as the walls, and that is a shop's or a hotel's. In the spotlights' own mood they hardly shine.
 * The strips at the foot and the head of black lacquer start out dark: even a breath of light is a bright line there, and nobody sees where from.
 * Those over oak slats are out of sight, and on from the start. A painted passage has none: what lies in it has as much of the ledges' light as reaches it.
 *
 * By day the strips under the ceiling are on. The sky lights a floor and what stands under the roof, and leaves the ceiling beside it and the tops of
 * the walls grey: museums light theirs from the ledge then, in the white of the day itself, unless the owner has chosen a colour for them.
 */
export function photoLook(options: RoomOptions): PhotoLook {
  const mood = MOODS[options.mood];
  const roof = SKYLIGHTS[options.skylight];
  const tone = amounts(roof.tone);
  const lamp = (key: LampKey, [first, most] = mood.lamps[key]) => {
    const { level, colour } = LAMPS[key];
    const own = options[`${key}Colour`];
    return by(key === "strips" && mood.sun[1] > 0 && own === colour ? DAY_WHITE : amounts(own), first * Math.min(1, options[key] / level) ** 2 + (most - first) * Math.max(0, (options[key] - level) / (1 - level)) ** 2);
  };
  const [spots, strips, halo] = [lamp("spots"), lamp("strips"), lamp("halo")];
  const passage = options.passage === "slats" ? lamp("strips", mood.passage) : options.passage === "black" ? lamp("strips", [0, mood.lamps.strips[1]]) : strips;
  // Behind the glass may be a photograph taken under an even white sky (`photographed/`): the roof has that sky too, and no sun comes in. Not quite none, or it would be taken for night.
  const white = options.outside === "lawn" && mood.sun[1] > 0 && glazed(options);
  // Or one taken at noon in the sun: that is out in the room as well (`sunBy` in photo-sky.ts).
  const clear = options.outside === "court" && mood.sun[1] > 0 && glazed(options);
  const sky = by(by(by(mood.sky, tone), roof.pass), white ? OVERCAST : 1);
  const sun = by(by(by(mood.sun, tone), roof.sun), white ? 1e-6 : clear ? NOON : 1);
  return {
    lights: { sky, sun: by(sun, THROWN), spots, strips, halo },
    passage,
    beside: options.passage === "slats" ? "halo" : "strips",
    sun: by(sun, SUN),
    clear,
    seenSky: typeof mood.seen === "number" ? by(sky, SKY) : by(by(mood.seen.up, tone), roof.pass),
    overcast: white,
    haze: white ? 1 : mood.haze,
    afterglow: typeof mood.seen === "number" ? [0, 0, 0] : by(by(mood.seen.low, tone), roof.pass),
    bare: typeof mood.seen === "number" ? mood.seen : 1,
    strip: [by(strips, 60), by(passage, 60)],
    lines: by(passage, options.glow ? 16 : 0),
    lens: spots,
    white: mood.white,
    bright: mood.bright * 2 ** (mood.sun[1] > 0 ? -LEDGE * Math.min(1, options.strips / LAMPS.strips.level) ** 2 : 0),
    deep: mood.deep,
    glow: options.glow ? mood.glow : 0,
    beyond: mood.beyond,
    close: mood.close,
    corners: options.lens ? mood.corners : 0,
  };
}

/**
 * How the light a lens scatters is shared out over glows that are each twice as wide as the one before, the narrowest two dots, in a picture so
 * many dots high. Most of it lies close round what is bright, the more of it the larger `close`: spread out evenly, the light of a white room would
 * lie over all that is black in it. By day it goes further, up to a metre from a roof window: there is next to none of any light but the sky's.
 */
export function glowOf(height: number, most: number, close: number): number[] {
  const count = Math.min(most, Math.max(4, Math.round(Math.log2(height / 10))));
  const shares = Array.from({ length: count }, (_, k) => 1 / (1 + (2 ** (k + 1) * close) / height));
  const all = shares.reduce((sum, one) => sum + one, 0);
  return shares.map((one) => one / all);
}

/**
 * By day before a window: there a lens has more light astray than one that looks up at a roof, for the garden stands before it and not over it, and what it does with that is no ring of glow round each bar but a veil
 * over all of the picture, thinner with every step from the glass. Each wider glow has half as much again as the one before, down to a picture a few dots high; all of them are so much of what `glow` says.
 */
const VEIL = { wider: 1.6, all: 0.35 };
export function veilOf(height: number, most: number): number[] {
  const shares = Array.from({ length: Math.min(most, Math.max(4, Math.round(Math.log2(height / 5)))) }, (_, k) => VEIL.wider ** k);
  const all = shares.reduce((sum, one) => sum + one, 0);
  return shares.map((one) => (VEIL.all * one) / all);
}

/** How much of each kind of light falls on the middle of a work, taken over all of them (`felt` in the tracer's `done.json`); of a spot's, only what comes by way of the room. */
export type Felt = Partial<Record<LightName, Triple>>;
/** The same in a room as most are, with chalk walls over concrete: for a light that does not say, and for the daylight's own colour indoors. */
const FELT: Record<LightName, Triple> = { sky: [0.074, 0.08, 0.092], sun: [0.109, 0.1, 0.082], spots: [0.1, 0.095, 0.09], strips: [0.33, 0.32, 0.31], halo: [0.11, 0.107, 0.103] };

const plus = (a: Triple, b: Triple): Triple => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const brightness = (c: Triple) => Math.max(1e-4, 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]);
/** The light the works hang in: what the sheets say, and straight from its spot 1 for each. */
const hangsIn = (look: PhotoLook, felt: Felt): Triple => LIGHTS.reduce((sum, name) => plus(sum, by(look.lights[name], felt[name] ?? FELT[name])), look.lens);

/** The daylight where the works hang, and that of the strips which go with it, as bright as it is there and in its own colour: without what the room's floor and walls make of it. */
const plainly = (name: "sky" | "sun" | "strips", felt: Triple = FELT[name]): Triple => by(FELT[name], brightness(felt) / brightness(FELT[name]));
/** Of the colour an oak floor in the sun throws on the walls, or a green wall on the ceiling, so much is left in the daylight: with all of it chalk is orange. */
const TINTED = 0.15;
/** What the sheet of a light is multiplied by in a room whose works feel `felt` of it: as strong as it is, and the daylight's with the rest of that colour taken back. */
export function onSheet(name: LightName, light: Triple, felt: Triple | undefined): Triple {
  if (!felt || (name !== "sky" && name !== "sun")) return light;
  const plain = plainly(name, felt);
  const back = felt.map((c, i) => (plain[i] / Math.max(1e-4, c)) ** (1 - TINTED)) as Triple;
  return by(by(light, back), brightness(felt) / brightness(by(felt, back)));
}

/**
 * With the sun out floor and walls throw about all of it, and not only what the sheets have at all times (`THROWN`): beside a patch that lit nothing round it the patch was taken for one laid on.
 * A place on the sheet has one number for that, the green of the sun's light there. This is what the number is multiplied by, in the colour the works feel, where `through` of the sun is let by.
 */
export function thrownMore(light: Triple, through: number, felt: Triple = FELT.sun): Triple {
  return by(by(onSheet("sun", light, felt), felt), Math.max(0, through / THROWN - 1) / Math.max(1e-4, felt[1]));
}

/** How deep the shadows are shown in a room that gives no light back at all (`deep` in `Mood`): opened, until its walls can be read. */
const OPENED = 0.7;
/** And what an eye does in such a room while nothing lit is before it (`widensFor` in straight.ts): it opens by so many stops, and tells its shadows apart by as much more. */
export const WIDE = { stops: 1.3, deep: 0.82 };
/** How much of its light a room gives back, beside one with chalk walls, a white ceiling and a concrete floor (1). */
function gives(options: RoomOptions): number {
  const { wall, ceiling, floor } = madeOf(options);
  return Math.min(1, (0.5 * brightness(wall.tone) + 0.2 * brightness(ceiling.tone) + 0.3 * brightness(floor.tone)) / 0.65);
}

/**
 * By day a camera takes a pale wall for white, for most of the way: chalk is a warm paint, and by daylight alone it is still white. Of a
 * paint with a colour of its own it takes nothing, or green walls would turn all else pink.
 */
const PALE = 0.85;
function paleOf(paint: Triple): Triple {
  if (Math.max(...paint) <= 0) return [1, 1, 1]; // pitch black has no colour to be taken for white
  const own = by(paint, 1 / brightness(paint));
  const colour = Math.max(...own) - Math.min(...own);
  return own.map((c) => c ** (PALE * Math.min(1, Math.max(0, 2 - 5 * colour)))) as Triple;
}
/** So much of a hue the owner gives the lamps the eye gets used to: the rest of it stays to be seen. */
const USED = 0.2;
/** And so much of the warmth the camera leaves in the lamps' own white lies on the works too: with none of it they are blue beside a wall that has it all. */
const SHARED = 0.5;
/** A camera guesses its white anew in every room and is never quite right: at most so far off to the warm or the cold side. By daylight a guess that far off is hardly seen, by lamplight it is. */
const GUESSED = { day: 0.015, lamps: 0.07 };
/**
 * How far the camera opens and the light it takes for white, by the light the works hang in: with the lamps as they are now, and as they are
 * at first. An owner who dims them all sees the room get darker, but by less than its light does: any camera, and any eye, opens up. Its white
 * is that of the lamps' first colours: one that made up for pink lamps would turn the daylight beside them green. And it is that of the daylight
 * itself, whatever the room makes of it: one that made up for an oak floor showed the black bars in the roof, which the sky alone lights, as navy.
 * By lamplight it leaves a good part of the lamps' warmth, as photographs of an evening do, in each showroom a little more or less: `own` is a number
 * of its own, from -1 to 1.
 *
 * Among dark walls it opens further, as an eye does that has got used to them: they stay dark, but there is a room to be seen. What hangs
 * there would then be too bright: `works` is how much of the light on it counts, as who hangs a dark room turns its spots down. And `usual`,
 * the light that comes out as a well lit white wall, is then so much less.
 */
export function cameraFor(options: RoomOptions, look: PhotoLook, there: Felt, own = 0): { open: number; white: Triple; usual: number; deep: number; dim: number; works: number; cast: Triple } {
  const colours = Object.fromEntries(LAMP_NAMES.map((key) => [`${key}Colour`, LAMPS[key].colour])) as Partial<RoomOptions>;
  const levels = Object.fromEntries(LAMP_NAMES.map((key) => [key, LAMPS[key].level])) as Partial<RoomOptions>;
  const day = look.sun[1] > 0;
  const felt: Felt = { ...there, sky: by(plainly("sky", there.sky), look.overcast ? (OVERCAST.map((c) => 1 / c) as Triple) : 1), sun: plainly("sun", there.sun), strips: day ? plainly("strips", there.strips) : there.strips };
  const now = hangsIn(look, felt);
  const plain = hangsIn(photoLook({ ...options, ...colours }), felt);
  const [light, white, start] = [now, plain, hangsIn(photoLook({ ...options, ...colours, ...levels }), felt)].map(brightness);
  const pale = gives(options);
  // By day the sky in the roof and the sun on the floor keep it from opening as far.
  const further = Math.min(2.3, -0.5 * Math.log2(pale)) * (day ? 0.5 : 1);
  const usual = light / 2 ** further;
  const paint = day ? paleOf(madeOf(options).wall.tone) : [1, 1, 1];
  const guess = own * (day ? GUESSED.day : GUESSED.lamps);
  const warmer: Triple = [1 + guess, 1, 1 - 2.2 * guess];
  const taken = plain.map((c, i) => ((1 + (USED * (now[i] / light) + (1 - USED) * (c / white) - 1) * look.white) * paint[i]) / warmer[i]) as Triple;
  const left = plain.map((c, i) => ((c / white / (1 + (c / white - 1) * look.white)) * warmer[i]) ** SHARED) as Triple;
  return {
    open: Math.log2(look.bright / (light ** 0.6 * start ** 0.4)) + further,
    white: taken,
    usual,
    // Shadows are deepened only where there are pale walls for them to lie on; a dark room is all shadow, and there they are opened.
    deep: OPENED + (look.deep - OPENED) * pale,
    // Whether it is dark away from the works, from 0 to 1, by what the room gives back there of the light that hits it. By day it never is, nor with the spots off.
    dim: day || look.lens[1] <= 0 ? 0 : Math.min(1, Math.max(0, 1 - 0.5 * Math.log2((pale * (light - brightness(look.lens))) / usual / 0.008))),
    works: 2 ** (-0.85 * further),
    cast: by(left, 1 / brightness(left)),
  };
}

/** What a mirror overhead gives back of the light, before the owner's own tint. It was silver behind glass, a little green, when the rooms' light was traced: the shader takes that off again (`BARE` in glsl/mirror.ts). */
const SILVER: Triple = [0.9, 0.925, 0.905];
/**
 * The mirror floor as it is seen: stone, or what is poured to look like it, under a clear coat polished until it mirrors. How much the coat throws back
 * of what is looked at straight down (the flatter the look the more, up to all of it), and how light the stone is, as a share of the floor's own colour.
 * The tracer lays the same floor (`light-job.ts`).
 */
export const COATED = { mirrors: 0.35, stone: 0.42 };
/** The mirrors a room has, each with what it leaves of the light it mirrors: the floor's coat has the owner's tint alone. */
export interface Mirrors { floor?: Triple; ceiling?: Triple }
export function mirrorsOf(options: Pick<RoomOptions, "floor" | "floorTint" | "ceiling" | "ceilingTint">): Mirrors {
  const leaves = (hex: string, silver: Triple | number) => by(amounts(hex), silver).map((v) => Math.round(v * 1e4) / 1e4) as Triple;
  return {
    ...(FLOORS[options.floor].mirror ? { floor: leaves(TINTS[options.floorTint].colour, 1) } : {}),
    ...(options.ceiling === "mirror" ? { ceiling: leaves(TINTS[options.ceilingTint].colour, SILVER) } : {}),
  };
}

export const hasMirror = (options: Pick<RoomOptions, "floor" | "ceiling">): boolean => FLOORS[options.floor].mirror || options.ceiling === "mirror";

/** What a stuff is: its colour, how rough it is, how much light it mirrors seen straight on, and its grain. */
export interface Made { tone: Triple; rough: number; mirrors: number; grain: number }
const plain = (tone: Triple, rough: number, mirrors = 0.04, grain = 0): Made => ({ tone, rough, mirrors, grain });

/**
 * The cloth of the blinds, as it is on one of a slat's two faces: what that face throws back of the light on it, and what it lets through.
 * The two lie a millimetre apart and light goes to and fro between them, so each alone is a little darker and lets more through than the
 * slat they make together, which throws back `back` of what falls on it and lets `through` through.
 */
export function clothOf(options: Pick<RoomOptions, "blindColour" | "blindSheer">): { back: Triple; through: Triple } {
  const sheer = options.blindSheer;
  const made = amounts(options.blindColour).map((c) => {
    const [back, through] = [Math.min(c, 0.86) * (1 - 0.4 * sheer), Math.min(c, 0.86) * 0.45 * sheer];
    const face = back / (1 + through);
    return [face, Math.sqrt(through * (1 - face * face))];
  });
  return { back: made.map(([r]) => r) as Triple, through: made.map(([, t]) => t) as Triple };
}

/**
 * Two numbers of a showroom's own, from its measures and those of what hangs in it: its floor's boards, veins and stains go by them, so no
 * two showrooms have the same. They say how far along and how far across the shader begins to read its picture of chance numbers, which is
 * 256 dots wide and high: whole, from 0 to 255.
 */
export const ownNumber = (measures: readonly number[]): [along: number, across: number] => {
  const one = measures.reduce((sum, v) => Math.imul(sum ^ Math.round(v * 1000), 16777619) >>> 0, 2166136261) % 65521;
  return [one % 256, Math.floor(one / 256)];
};

/** The floors by the number the shader knows each by. */
export const LAID = Object.keys(FLOORS) as FloorKey[];
/** The picture each floor is drawn from, fetched only where that floor lies: of a mirror floor, what lies on it a day after it was wiped: red the mop's film, green the marks. `colour`: it holds the material's own colours, as a screen counts them. */
export const FLOOR_SCANS: Record<FloorKey, { file: string; colour: boolean }> = {
  concrete: { file: "floor.webp", colour: false },
  oak: { file: "boards.webp", colour: true },
  parquet: { file: "boards.webp", colour: true },
  stone: { file: "limestone.webp", colour: false },
  marble: { file: "marble.webp", colour: true },
  tiles: { file: "marble.webp", colour: true },
  mirror: { file: "wear.webp", colour: false },
};
/** A marble that throws back less than so much is a black one, white where it is veined (`glsl/floor.ts` goes by the same number). */
export const BLACK = 0.1;
/** The picture of a floor of this colour: a black marble has one of its own, for its veins are no white marble's turned round. */
export const scanFor = (floor: FloorKey, tone: Triple): { file: string; colour: boolean } =>
  floor === "marble" && 0.2126 * tone[0] + 0.7152 * tone[1] + 0.0722 * tone[2] < BLACK ? { file: "marquina.webp", colour: true } : FLOOR_SCANS[floor];
/** How rough a floor of this shine is: chalky at 0, all but a mirror at 1, and everything a real floor may be in between. */
export const floorRough = (shine: number): number => Math.max(0.02, 0.62 * (1 - shine) ** 1.63);
/** How much of the light it mirrors, seen straight on: what any varnish or polished stone does, and only near the end a little more. */
export const floorMirrors = (shine: number): number => 0.04 + 0.1 * shine ** 4;

/**
 * How much of the colour it is chosen by each floor throws back. Those colours are how a floor looks in a picture of a showroom, and there its light
 * is already in them: daylight from the roof falls on a floor twice as strongly as on the walls. Lit once more by rays, concrete by day was as light
 * as chalk walls and marble a quarter lighter, where in photographs of galleries a floor has a fifth to three quarters of the light its walls have.
 * An owner's own colour is told the same way, and keeps its hue.
 */
export const THROWS: Record<FloorKey, number> = { concrete: 0.7, oak: 0.67, stone: 1, marble: 0.52, tiles: 0.62, parquet: 0.67, mirror: 1 };
/** Of chequered tiles every other one can be nearly twice as light as the floor taken as a whole (`tileOf` in glsl/floor.ts), and no stone throws back more than 0.86: so light such a floor may be. */
export const PALEST = 0.86 / 1.98;
function floorTone(options: RoomOptions): Triple {
  const tone = by(amounts(options.floorColour), THROWS[options.floor]);
  return options.floor === "tiles" ? by(tone, Math.min(1, PALEST / Math.max(...tone, 1e-3))) : tone;
}

/** The oak's own colour taken as a whole, for the light it throws back: natural oak, as the ordinary look has it. */
const OAK: Triple = [0.42, 0.29, 0.17];
/** What the picture of it comes to (`oak.webp`). It is of a darker board, so slats are drawn as much lighter, or they would pass for walnut in a light that oak has made. */
export const SCANNED: Triple = [0.2798, 0.1929, 0.1241];
/** The passage's slats and jambs are of oak as it is when it was only planed and given a clear oil: half as light again as oak for a room's light was taken to be, and paler than honey. */
const OILED: Triple = [0.64, 0.45, 0.275];

/** The paint of rails, lamps and roof bars where they are white (`whiteMetal`), beside the black metal it takes the place of (`madeOf`). The tracer is told of black ones either way: so little paint is nothing to a room's light. */
const LACQUERED: Triple = [63.3, 62.5, 60.8];
/** The rails and the lamps beside plain black metal, lit from all round as satin lacquer is; and how much more of the light the lips of the track have, which look down. */
export const railsOf = (white: boolean): [number, number, number, number] => (white ? [...LACQUERED, 1] : [1.5, 1.5, 1.5, 1.5]);
/**
 * The bars under the roof's glass beside the same: black ones are of anthracite paint, a little brown, with dust on it, for as black as the lamps they would stand against the sky like a hole.
 * By day the light comes from over them: what looks down has only that of the room, and the last number says how much more their edge right under the glass has.
 */
export const barsOf = (day: boolean, white: boolean): [number, number, number, number] => (white ? [...LACQUERED, day ? 0.6 : 0] : day ? [3.6, 3.25, 2.8, 1.5] : [4.8, 4.3, 3.75, 0]);

/**
 * What a label's card is like, looked at or in a mirror. On a dark wall a white one would be the brightest thing in the room: there a gallery prints on grey.
 * The tracer is told of white ones either way: so little card is nothing to a room's light.
 */
export function labelTone({ card, wall }: Record<Stuff, Made>): Triple {
  const t = Math.min(1, Math.max(0, (wall.tone[1] - 0.12) / (0.45 - 0.12))), pale = t * t * (3 - 2 * t);
  return ([0.66, 0.64, 0.61] as const).map((grey, i) => card.tone[i] * (grey + (1 - grey) * pale)) as Triple;
}

/** How much of the room a gilded or a metal frame gives back, taken as a whole: some of what it mirrors is dark, and some of its bars look at the floor. */
const LEAFED = 0.4;
/**
 * What a room's frames come to together, where some works have one of their own: each counts as much as its bars are wide. The light and the mirrors know one colour of all frames. `oak`: what the
 * room's own oak counts as. Null: every work hangs in the room's.
 */
function framesTogether(options: RoomOptions, oak: Triple): Made | null {
  if (!options.workFrames.some(Boolean)) return null;
  let [wide, rough] = [0, 0], tone: Triple = [0, 0, 0];
  options.workFrames.forEach((_, i) => {
    const frame = frameFor(options, i), usual = FRAME_LOOKS[frame.key ?? "canvas"];
    const own: Pick<Made, "tone" | "rough"> = "make" in frame ? { tone: frame.leaf ? plus(frame.tone, by(frame.leaf, LEAFED)) : frame.tone, rough: frame.rough } : { tone: usual.grain ? oak : amounts(usual.colour), rough: 0.8 * usual.rough };
    tone = plus(tone, by(own.tone, frame.bar));
    rough += own.rough * frame.bar;
    wide += frame.bar;
  });
  return wide > 0 ? plain(by(tone, 1 / wide), rough / wide) : null;
}

export function madeOf(options: RoomOptions): Record<Stuff, Made> {
  const cloth = clothOf(options);
  const frame = FRAME_LOOKS[options.frames];
  const wall = amounts(options.wallColour);
  const matt = (shine: number) => 0.72 - 0.6 * shine;
  return {
    wall: plain(wall, matt(options.wallShine), 0.04, 2 * options.wallGrain),
    ceiling: plain(amounts(options.ceiling === "mirror" ? CEILING_COLOUR : options.ceilingColour), matt(options.ceilingShine), 0.04, 2 * options.ceilingGrain),
    floor: plain(floorTone(options), floorRough(options.floorShine), floorMirrors(options.floorShine), 2 * options.floorGrain),
    lacquer: plain([0.004, 0.004, 0.004], 0.02, 0.0465),
    slat: plain(OILED.map((v, i) => v / SCANNED[i]) as Triple, 0.5),
    felt: plain([0.115, 0.112, 0.108], 1, 0),
    metal: plain([0.012, 0.012, 0.012], 0.42),
    rubber: plain([0.01, 0.01, 0.01], 0.8),
    steel: plain([0.02, 0.019, 0.018], 0.38, 0.05),
    // A bench as mirrors have it; its own program knows it better (glsl/bench.ts, glsl/bench-oak.ts).
    seat: options.bench === "oak" ? plain([0.3, 0.188, 0.098], 0.45) : plain([0.015, 0.013, 0.0112], 0.4, 0.05),
    frame: framesTogether(options, SCANNED) ?? plain(frame.grain ? [1, 1, 1] : amounts(frame.colour), 0.8 * frame.rough),
    mount: plain(amounts(MOUNT_COLOUR), 0.9, 0),
    work: plain([0.4, 0.38, 0.35], 0, 0.0222),
    side: plain([0.6, 0.58, 0.55], 0.7),
    back: plain([0.3, 0.25, 0.2], 0.9, 0),
    strip: plain([0, 0, 0], 1, 0),
    lens: plain([0, 0, 0], 1, 0),
    pane: plain([0, 0, 0], 0, 0),
    card: plain([0.86, 0.86, 0.845], 0.6, 0),
    plate: plain([0.78, 0.78, 0.76], 0.3),
    slot: plain([0.012, 0.012, 0.012], 0.8, 0),
    window: plain([0, 0, 0], 0, 0),
    joint: plain([0.012, 0.03, 0.024], 0.1, 0.043),
    // Its sheets of light hold what falls on it from both sides, so its colour is what it throws back and lets through together. Straight
    // from the sun it only throws back: that share of the whole is in the place of the grain.
    blind: plain(plus(cloth.back, cloth.through), 0.9, 0.02, cloth.back[1] / Math.max(1e-3, cloth.back[1] + cloth.through[1])),
  };
}

const whole = (colour: Triple): Triple => colour.map((v) => Math.round(v * 1e4) / 1e4) as Triple;

/** What the tracer is told of the blinds a room has: what their cloth lets through. */
export const tracedThrough = (options: RoomOptions): Partial<Record<Stuff, Triple>> => ({ blind: whole(clothOf(options).through) });

/** The colours the light is traced with: what every stuff throws back at the room. `blinds`: whether any hang in it. */
export function tracedColours(options: RoomOptions, blinds = false): Partial<Record<Stuff, Triple>> {
  const made = madeOf(options), frames = framesTogether(options, OAK);
  // In a room without a bench its seat is told as the oak it once was, and slats where there are none: light is kept by all it was asked with, and nobody is to make it anew for what is not there.
  const wooden: Partial<Record<Stuff, Triple>> = { slat: options.passage === "slats" ? OILED : OAK, ...(options.bench === "none" ? { seat: OAK } : {}), ...(frames ? { frame: frames.tone } : FRAME_LOOKS[options.frames].grain ? { frame: OAK } : {}) };
  const unlit = new Set<Stuff>(["strip", "lens", "pane", "window", "joint", "blind"]);
  const lit = STUFFS.filter((stuff) => !unlit.has(stuff));
  // No paint throws back more than this, whatever its colour is written as.
  return {
    ...Object.fromEntries(lit.map((stuff) => [stuff, (wooden[stuff] ?? made[stuff].tone).map((v) => Math.round(Math.min(v, 0.86) * 1e4) / 1e4)])),
    ...(blinds ? { blind: whole(clothOf(options).back) } : {}),
  };
}

/** The room as its owner chose it, but with the garden that is there: a photograph may still be on its way, or not have come, and the sky over the room and the light its panes are drawn in are that garden's own. */
export const asSeen = (options: RoomOptions, garden: { outside: () => RoomOptions["outside"] } | null): RoomOptions => (garden ? { ...options, outside: garden.outside() } : options);
