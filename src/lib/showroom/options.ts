// The room's choices: what a visitor or an owner may set, the tables each choice is looked up in, the measures the room is built
// to, and the types the room's own files share. Nothing here draws: it loads no three.js, so the page's model can be held to these
// tables in a unit test (`src/lib/showroom.test.ts`).

import type * as THREE from "three";
import type { OwnFrame } from "./framing";
import { BARE, FRAMES } from "./hanging";
import type { Garden } from "./garden";
import type { FloorHit, Frame, FrameKey, GlassName, HangingPlan, Pin, RoundedPath, Vec3 } from "./hanging";
import type { Bench, Fonts } from "./textures";

export { FRAMES };
export type Pair = [number, number];
export type Triple = [number, number, number];
export interface Choice { label: string }
export interface ColourChoice extends Choice { colour: string }
export interface PassageChoice extends Choice { rooms: 1 | 2 }
export interface Mood extends Choice { sky: string; ground: string; light: number; glass: string; glassPower: number; glow: number; picture: number; shadow: number; envSky: number; wash: number; day: number; clear: [string, number]; cloud: [string, number]; low: [string, number]; well: number }
export interface Lamp extends ColourChoice { level: number }
export interface WallPaint extends ColourChoice { ink: string }
export interface CeilingChoice extends Choice { colour?: string }
export interface RoofGlass extends Choice { sun: number; pass: number; room: number; tone: string }
export interface RoofSky { high: Triple; rim: Triple; lit: Triple; dark: Triple; cover: number; disc: Triple; glow: Triple; stars: number }
export type FloorPaint = "concrete" | "oak" | "stone" | "marble" | "tiles" | "parquet" | "flat";
export interface Floor extends Choice { paint: FloorPaint; tile: number; turn?: number; rough: number; gloss: Triple; env: number; tone: string; cloud: number; shine: number; veins?: boolean; mirror?: boolean }
export interface Finish { shine: number; grain: number }
export type PassageKey = keyof typeof PASSAGES;
export type MoodKey = keyof typeof MOODS;
export type LampKey = keyof typeof LAMPS;
export type LampColourKey = `${LampKey}Colour`;
export type WallKey = keyof typeof WALLS;
export type CeilingKey = "white" | "clay" | "ink" | "mirror";
export type CeilingTable = Record<Exclude<CeilingKey, "mirror">, ColourChoice> & { mirror: CeilingChoice };
export type TintKey = keyof typeof TINTS;
export type SkylightKey = keyof typeof SKYLIGHTS;
export type RoofKey = keyof typeof ROOFS;
export type BenchKey = keyof typeof BENCHES;
export type SeasonKey = keyof typeof SEASONS;
export type OutsideKey = keyof typeof OUTSIDES;
export type BlindKey = keyof typeof BLINDS;
export type SurfaceKey = keyof typeof SURFACES;
export type CanvasEdgeKey = keyof typeof CANVAS_EDGES;
export type FloorKey = "concrete" | "oak" | "stone" | "marble" | "tiles" | "parquet" | "mirror";
export type Quality = "auto" | "high" | "low";
export type LampSettings = { [K in LampKey]: number } & { [K in LampColourKey]: string };
export type RoomOptions = LampSettings & {
  mood: MoodKey;
  walls: WallKey;
  wallColour: string;
  wallShine: number;
  wallGrain: number;
  /** How much the walls show of what they have been through (D1080), from 0, painted this morning, to 1 as they come. The photoreal look alone shows any of it. */
  worn: number;
  /** Whether it has the details of a real building (D1080): the photoreal look alone draws them. */
  building: boolean;
  ceiling: CeilingKey;
  ceilingColour: string;
  ceilingShine: number;
  ceilingGrain: number;
  ceilingTint: TintKey;
  skylight: SkylightKey;
  /** How the glass in the roof is divided (D1080). */
  roof: RoofKey;
  /** The bench of the photoreal look (D1080). */
  bench: BenchKey;
  floor: FloorKey;
  floorColour: string;
  floorShine: number;
  floorGrain: number;
  floorTint: TintKey;
  frames: FrameKey;
  /** The frame each work is given for itself (D1080), in the works' own order: one of the room's four, or one of its own (`framing.ts`); a work without one hangs in the room's (`frames`). */
  workFrames: readonly GivenFrame[];
  surface: SurfaceKey;
  canvasEdge: CanvasEdgeKey;
  passage: PassageKey;
  count: number;
  quality: Quality;
  stats: boolean;
  glow: boolean;
  /** The camera's darker corners: the page lays them over the ordinary look, the photoreal one has its own (D1080). */
  lens: boolean;
  /** The works as the owner hung them by hand (D1068), in the works' own order; a work without one hangs by the plan, at the size it comes in. */
  hang: readonly (RoomHang | null)[];
  /** Where the works' plaques hang (D1077). */
  plaques: PlaqueKey;
  /** How the works nobody hung by hand are hung (D1080). */
  hanging: HangingKey;
  /** The rooms are never narrower than this, in metres: the width they had as the works were hung by hand. */
  atLeast: number;
  /** The longest side, in metres, that the works nobody gave a size had as the works were hung by hand (D1080); 0: as they come. */
  side: number;
  /** A garden outside (D1069): the first room's east wall is glass from floor to ceiling. */
  garden: boolean;
  /** A corner window by the entrance, on the visitor's left as they walk in (`cornerWest`) and on their right: each by itself. */
  cornerWest: boolean;
  cornerEast: boolean;
  /** The second room's own glass, where there are two rooms: its east wall, and a corner window at its far end on the visitor's left (`corner2West`) and on their right. */
  garden2: boolean;
  corner2West: boolean;
  corner2East: boolean;
  season: SeasonKey;
  /** What lies behind the glass (D1080): the drawn garden, or a photograph, which the photoreal look alone shows. */
  outside: OutsideKey;
  blinds: BlindKey;
  blindTurn: number;
  blindColour: string;
  blindSheer: number;
  /** Blinds of their own before the corner windows (D1072): whether they hang and how far they are turned. Their cloth is the window wall's (`blindColour`, `blindSheer`). */
  cornerBlinds: BlindKey;
  cornerBlindTurn: number;
};
/** The colour that old gold mirrors in. */
export const YELLOW: Triple = [1, 0.72, 0.34];
/** What one work is told to hang in, or null for what the room hangs all of them in. `canvas`: in no frame. */
export type GivenFrame = OwnFrame | "canvas" | null;
/** A frame as a work hangs in it: one of the room's four, or one of the work's own. */
export type HungFrame = Frame | OwnFrame;
/** The frame one of the works hangs in (`index`: its place among them): the one given to it, else the room's. A work sold without a frame (`bare`, D1050) has none, whatever it is told. */
export function frameFor({ frames, workFrames }: Pick<RoomOptions, "frames" | "workFrames">, index: number, bare = false): HungFrame {
  const given = workFrames[index] ?? frames;
  const frame: HungFrame = typeof given === "string" ? FRAMES[given] : given;
  return bare && frame.bar ? BARE : frame;
}
/** One work hung by hand: where its middle is (`Pin`), and its size beside the size it comes in (1 is as it comes). */
export interface RoomHang { pin?: Pin; scale?: number }
/** The least and the most a work's size is multiplied by. */
export const HANG_SCALE = { min: 0.25, max: 4 };
export type RoomChoices = Partial<RoomOptions>;
/** One work to hang. `bare`: it is sold without a frame, and hangs without the room's. */
export interface RoomWork { key: string; title: string; width: number; height: number; sizes: number[]; src: (px: number) => string; lines: string[]; bare?: boolean; /** Nobody gave it a size (D1080): it comes with a longest side of 0.7 m, and hangs as large as suits the walls (`hungWorks()`). */ unsized?: boolean }
/** A work as it hangs: at its size on the wall, in its frame (`hungWorks()`). */
export type ShownWork = RoomWork & { frame: HungFrame };
export interface RoomStats {
  fps: number | null;
  ratio: number;
  level: string;
  mirror: boolean;
  mirrorCeiling: boolean;
  quality: Quality;
  draws: number;
  triangles: number;
  pixels: Pair;
  works: number;
  rooms: { x: number; z: number; h: number }[];
  passage: { x: number; h: number; length: number } | null;
  eye: { x: number; z: number; yaw: number; pitch: number; open: number };
  pictures: Record<number, number>;
  /** Whether the picture on show is the one drawn at rest, as sharp as it comes; and the step "Auto" settled on, with how long a frame took there. */
  atRest: boolean;
  tuned: { level: string; ms: number } | null;
  sky: { ticks: number; every: number; sun: number; cover: number; clock: number; glass: SkylightKey };
  blinds: { slats: number; turned: number; colour: string; sheer: number; sky: number; sun: number; gardenDrawn: boolean } | null;
  /** The photoreal look, while it draws the room (D1080): how many pictures the one at rest is made of so far, and of how many. */
  photo: { samples: number; of: number; mirrored: number } | null;
  /** The corner windows' own blinds (D1072): how many slats hang in the room itself, how far they are turned, and how much of the sky's light they let past. */
  cornerBlinds: { slats: number; turned: number; sky: number } | null;
}
export interface RoomMeasure extends RoomStats { frames: number; seconds: number; average: number; usual: number; slow: number; slowest: number; card: string; screenRatio: number; parts: { whole: number; garden: number; leaves: number; room: number } | null }
export interface RoomSetup {
  works: RoomWork[];
  name: string;
  line?: string;
  fonts: Fonts;
  reducedMotion?: boolean;
  /** What the sticker on a sold work says, and its colour (`setSold()`); none: no work gets one. */
  sticker?: { text: string; colour: string };
  options?: RoomChoices;
  onFocus?: (index: number | null, work: RoomWork | null) => void;
  onStats?: (stats: RoomStats) => void;
  onLevel?: (stats: RoomStats) => void;
  onLost?: () => void;
  /** The garden outside is being fetched, has come, or did not come (D1069). */
  onGarden?: (state: "coming" | "here" | "failed", error?: unknown) => void;
  /** Where the garden's pictures lie, with the slash at its end; the platform's own folder when not given. */
  gardenBase?: string;
  /** And the photographed gardens' (D1080). */
  photographedBase?: string;
  /** Where this room's traced light lies (D1080), without a slash at its end: with it the room is drawn in its photoreal look, once that is here. */
  light?: string | null;
  /** What has become of that light (`Room.setLight()`). */
  onLight?: (state: LightState) => void;
}
/**
 * How the light a room was given last stands (D1080): `waiting`, it is not there yet (it is still being worked out); `coming`, it is being
 * fetched; `on`, the room is drawn in it; `other`, it was traced for a room that hangs otherwise, or that the look does not draw; `weak`, this
 * device is too weak to walk through a room drawn in it, and keeps the ordinary look for as long as the page is open.
 */
export type LightState = "off" | "waiting" | "coming" | "on" | "other" | "failed" | "weak";
export interface Eye { x: number; y: number; z: number; yaw: number; pitch: number; zoom: number; ox: number; oy: number }
export type StandPose = Partial<Eye>;
export interface MoveOptions { instant?: boolean; length?: number | null }
export interface SafeArea { left: number; right: number; top: number; bottom: number }
export interface ScreenPoint { x: number; y: number }
export interface Room {
  ready: Promise<void>;
  set(patch: RoomChoices): void;
  focus(index: number, how?: MoveOptions): Promise<void>;
  overview(how?: MoveOptions): Promise<void>;
  stand(pose: StandPose, how?: MoveOptions): Promise<void>;
  back(how?: MoveOptions): Promise<void>;
  pointOf(index: number): ScreenPoint | null;
  next(): Promise<void>;
  previous(): Promise<void>;
  setSafeArea(next: Partial<SafeArea>): void;
  resize(): void;
  measure(): Promise<RoomMeasure | null>;
  describe(): RoomStats;
  setActive(on: boolean): void;
  dispose(): void;
  options(): RoomOptions;
  focused(): number | null;
  count(): number;
  rooms(): number;
  workAtIndex(index: number): RoomWork | undefined;
  /** Another light for the room, by the address of its files, or none (D1080). `anyDevice`: from now on, the look is shown even if this device is too weak for it. */
  setLight(url: string | null, anyDevice?: boolean): void;
  /** Whoever changes the room can come to need its ordinary look at any moment: it is made ready beside the photoreal one (D1080). */
  prepare(): void;
  /** Which works are sold, by their keys: each gets the sticker over its plaque, and any other loses it. */
  setSold(keys: readonly string[]): void;
  redraw(): void;
  plan(): HangingPlan | null;
  /** The garden outside, when the room has one and it has come. */
  garden(): Garden | null;
  /** Stands the visitor a few steps inside a piece of glass, facing it (D1069); false where the room has no such glass now. */
  lookOut(glass: GlassName): boolean;
  /** The room's own clouds as they stand so many seconds on: for a picture that must come out the same twice. */
  skyClock(seconds: number): void;
  /** The line of sight through a point of the page, for whoever hangs the works by hand (D1068): where the eye is and which way it looks. */
  rayAt(clientX: number, clientY: number): { origin: Vec3; direction: Vec3 } | null;
  /** Where a place in the room is on the page, in its points; null when it is behind the visitor. */
  screenOf(place: Vec3): ScreenPoint | null;
}
export interface FrameLook { colour: string; rough: number; grain: boolean; joint: number }
export interface Polish { gloss: Triple; rough: number; env: number }
export type Shader = THREE.WebGLProgramParametersWithUniforms;
export type Look = {
  sky: THREE.Color;
  ground: THREE.Color;
  light: number;
  wall: THREE.Color;
  wallPlain: THREE.Color;
  ceiling: THREE.Color;
  ceilMirror: number;
  ceilTint: THREE.Color;
  ink: THREE.Color;
  glass: THREE.Color;
  glassTint: THREE.Color;
  skyClear: THREE.Color;
  skyCloud: THREE.Color;
  skyLow: THREE.Color;
  well: number;
  roofPass: number;
  roofSun: number;
  roofTone: THREE.Color;
  envSky: number;
  shadow: number;
  glow: number;
  picture: number;
  day: number;
};
export type LookValue = number | THREE.Color | (THREE.Vector3 & { isColor?: false });
export type LookValues = Record<string, LookValue>;
export interface LookFade { from: Look; to: Look; start: number; length: number }
export interface TextureOptions { colour?: boolean; repeat?: boolean; aniso?: number }
export type CornerValues = Record<string, (number | number[])[]>;
export interface Gatherer {
  face(corners: Triple[], hint: Triple, matrix: THREE.Matrix4, uv?: Pair[] | null, values?: CornerValues): void;
  shape(): THREE.BufferGeometry;
}
export interface Box { l: number; r: number; b: number; t: number; z: number }
export type BandSide = "top" | "foot" | "side";
/** `its`: what a work's surface is drawn with that is its own (`dressed()` in `pictures.ts`). */
export interface Picture { work: RoomWork; material: THREE.MeshBasicMaterial; its: { uWorkSize: { value: THREE.Vector2 }; uLip: { value: THREE.Vector3 }; uGlass: { value: THREE.Vector2 }; uCanvas: { value: number } }; textures: Map<number, THREE.Texture>; loading: Set<number>; want: number; shown: number; top: number }
export interface FetchJob { url: string; done: (image: HTMLImageElement | null) => void }
export interface RoomBench extends Bench { inTheWay: boolean }
export interface Disposable { dispose(): void }
export type Motion = Record<"x" | "y" | "z" | "yaw" | "pitch", number>;
/** `pace`: the share of the way that is done after a share of the time. `kept`: the speed the visitor had as it began, a millisecond. */
export interface Glide { from: Eye; to: Eye; path: RoundedPath | null; /** What its headings are counted on from; null: the look does not follow the way. */ heading: number | null; pace: (t: number) => number; kept: Motion | null; start: number; length: number; resolve: () => void }
export interface Drag { x: number; y: number; startX: number; startY: number; moved: boolean; time: number }
export interface AimHit { work?: number; floor?: FloorHit }
export type OpeningKey = "mood" | "frames" | "passage";

// The way to a second room, by what lines the passage; "none" keeps everything in one room.
export const PASSAGES = {
  black: { label: "Piano black", rooms: 2 },
  slats: { label: "Oak slats", rooms: 2 },
  painted: { label: "Painted like the walls", rooms: 2 },
  none: { label: "None", rooms: 1 },
} satisfies Record<string, PassageChoice>;

// A garden outside: one side wall of the first room is glass from floor to ceiling, and these are its seasons.
// The garden itself is another file (`garden.ts`), fetched only when a room is given one.
export const SEASONS = {
  spring: { label: "Spring" },
  summer: { label: "Summer" },
  autumn: { label: "Autumn" },
  winter: { label: "Winter" },
} satisfies Record<string, Choice>;
// What lies behind the glass (D1080): that garden, or a photograph of a real place (`photographed/`), which has the season it was taken in.
export const OUTSIDES = {
  drawn: { label: "Drawn garden" },
  lawn: { label: "Lawn in autumn" },
  court: { label: "Courtyard in the sun" },
} satisfies Record<string, Choice>;
// The window wall: a pane about so wide between two mullions, each mullion so wide and so deep, a head
// under the ceiling and a sill on the floor. `shadow` is half the width of the shadow a mullion throws: wider
// than the mullion, because the sun comes at it from the side.
export const WINDOW = { pane: 1.75, wide: 0.05, deep: 0.13, head: 0.09, sill: 0.02, shadow: 0.062 };
// Vertical blinds before the window wall: slats of cloth so wide, hung so far apart from a rail at the
// ceiling, on a line so far inside the glass, ending so far over the floor in a hem so high. `twist` is how
// far a slat hangs off from its neighbours, at most. Turned all the way (`most`, in degrees from standing
// square to the glass) they lie over one another like shingles and nothing is seen between them.
export const BLIND = { wide: 0.089, apart: 0.079, inside: 0.125, rail: 0.034, railWide: 0.046, foot: 0.014, hem: 0.045, twist: 0.024, bow: 0.0022, most: 87 };
// A corner window's two rows of blinds, one before each pane. A row starts `clear` from the corner and runs
// `past` beyond the pane's far jamb; where two rows meet, one runs to the corner and the other stops `short`
// of it, clear of the first row's slats however they are turned.
export const CORNER_BLIND = { clear: 0.01, past: 0.05, short: BLIND.inside + BLIND.wide / 2 + 0.006 };
export const BLINDS = {
  none: { label: "None" },
  vertical: { label: "Vertical blinds" },
} satisfies Record<string, Choice>;
// The blinds as they are first hung: half turned, the way that lets the sun in as stripes, in a light warm
// grey cloth that glows a little with the light behind it.
export const BLIND_LOOK = { turn: 0.76, colour: "#d9d6cf", sheer: 0.3 };

// The light of the room itself. `light` is how strongly the room is lit, `glow` how much of a work's own
// brightness comes from the spot over it rather than from the room, `wash` how much colour dim light takes
// out of a painted wall (without it a clay wall turns orange at dusk), `day` how much of the light comes
// straight down from the skylight, so that it pools under the glass and thins out into the corners.
// `clear`, `cloud` and `low` are the sky as it is seen through the skylight: its open blue, its clouds and
// what it gains towards the horizon, each a colour and how bright. `well` is how much of that sky's light
// the sides of the skylight's well take: at dusk the sky is far brighter beside the lamps than a screen
// shows it, and it turns the plaster up there blue.
export const MOODS = {
  daylight: { label: "Daylight", sky: "#ffffff", ground: "#e6e2da", light: 3.65, glass: "#ffffff", glassPower: 1.6, glow: 0, picture: 1, shadow: 0.4, envSky: 2.4, wash: 0, day: 1, clear: ["#dfeaff", 1.5], cloud: ["#ffffff", 1.85], low: ["#000000", 0], well: 1 },
  evening: { label: "Evening", sky: "#fff0df", ground: "#a59c91", light: 1.3, glass: "#4d5a74", glassPower: 0.42, glow: 0.42, picture: 0.98, shadow: 0.44, envSky: 0.3, wash: 0.38, day: 0.3, clear: ["#4d5a74", 0.42], cloud: ["#444c5f", 0.36], low: ["#5c5f6e", 0.9], well: 3.5 },
  spotlight: { label: "Spotlight", sky: "#ffead4", ground: "#746c63", light: 0.33, glass: "#0d0f14", glassPower: 0.4, glow: 0.8, picture: 1, shadow: 0.5, envSky: 0.03, wash: 0.46, day: 0, clear: ["#0d0f14", 0.4], cloud: ["#14161d", 0.4], low: ["#1c1d25", 0.5], well: 2 },
} satisfies Record<string, Mood>;

// The glass in the roof. Clear glass lets the sun in and shows the sky as it is, clouds and all; tinted glass
// (a grey solar glass) keeps most of the sun out and shows the sky darker. `sun` is how much of the sun's
// own light it lets through, `pass` how much of the sky is seen through it, `room` how much of the room's
// daylight is left under it, `tone` the colour the glass gives to what passes.
export const SKYLIGHTS = {
  clear: { label: "Clear", sun: 1, pass: 1, room: 1, tone: "#ffffff" },
  tinted: { label: "Tinted", sun: 0.28, pass: 0.4, room: 0.88, tone: "#d2d6db" },
} satisfies Record<string, RoofGlass>;
// The sun a room without a garden has by day: high in the south-east, so that its patch lies on the floor
// (a garden brings its own sun, which stands lower). `cloud` is how much of it a passing cloud takes, `wind`
// the way the clouds drift.
export const ROOF_SUN: { round: number; high: number; light: Triple; cloud: number; wind: Pair } = { round: 62, high: 58, light: [2.15, 1.97, 1.64], cloud: 0.36, wind: [Math.cos(0.5), Math.sin(0.5)] };
// The sky as the roof glass shows it by day, at dusk and at night: overhead and low down, a cloud where the
// sun is on it and its underside, how much of the sky the clouds take, the sun's own disc (the moon's at
// night), the glow round it, and how brightly the stars show. By day it is the garden's summer sky (`garden.ts`).
export const ROOF_SKIES: Record<"day" | "dusk" | "night", RoofSky> = {
  day: { high: [0.3, 0.43, 0.575], rim: [0.6, 0.68, 0.757], lit: [1.8, 1.77, 1.7], dark: [0.46, 0.5, 0.58], cover: 0.42, disc: [70, 64, 52], glow: [1.1, 1.0, 0.86], stars: 0 },
  dusk: { high: [0.178, 0.213, 0.306], rim: [0.59, 0.46, 0.42], lit: [0.95, 0.52, 0.42], dark: [0.15, 0.15, 0.22], cover: 0.45, disc: [0, 0, 0], glow: [0.5, 0.26, 0.16], stars: 0.12 },
  night: { high: [0.0065, 0.0195, 0.036], rim: [0.018, 0.023, 0.031], lit: [0.03, 0.035, 0.05], dark: [0.008, 0.01, 0.016], cover: 0, disc: [2.4, 2.5, 2.7], glow: [0.012, 0.015, 0.022], stars: 1 },
};
export const CLOUD_HIGH = 900; // metres: how high the clouds drift
export const SEAT_HIGH = 0.425; // the middle of a bench's seat
/**
 * The bench of the photoreal look (D1080): none, as in every room that was saved before there was a choice, a cushion of black leather, or two boards of oak. It is a piece of the room,
 * so another one is another light to trace. The ordinary look draws none of them.
 */
export const BENCHES = {
  none: { label: "None" },
  leather: { label: "Leather" },
  oak: { label: "Oak" },
} satisfies Record<string, Choice>;

// The lamps, each with a dimmer (0 to 1) and a colour of its own: LED strips where the walls meet the
// ceiling, along the four long edges of the passage and under the benches; a strip behind every frame; and
// the spot over each work. They are the same lamps in every light: by day they hardly show, at dusk they
// carry the room. A lamp's colour says which colour it is, its dimmer how bright.
export const LAMPS = {
  strips: { label: "LED strips", level: 0.7, colour: "#ffe6cc" },
  halo: { label: "Behind the frames", level: 0.6, colour: "#ffe6cc" },
  spots: { label: "Ceiling spots", level: 0.8, colour: "#ffe6cc" },
} satisfies Record<string, Lamp>;

// How strong each lamp is with its dimmer full up, in the measure the room's own light is counted in: what
// a strip adds to the wall right beside it, the strip itself, what the strips add to the light of the whole
// room, the wall at the edge of a frame, and the middle of a spot's pool.
export const LAMP_POWER = { wash: 1.1, line: 5, fill: 0.1, halo: 1.35, spot: 0.69 };
export const LAMP_NAMES = Object.keys(LAMPS) as LampKey[];
export const HEX = /^#[0-9a-f]{6}$/i;
/** Where the garden's pictures lie (D1069): the platform's own files, on whichever host the page is read from. */
export const GARDEN_BASE = "/showroom/garden/";
export const PHOTOGRAPHED_BASE = "/showroom/photographed/";
/** And the photoreal look's (D1080). */
export const PHOTO_BASE = "/showroom/photo/";
/** And the typeface of its labels (`label-type.ts`). */
export const TYPE_BASE = "/showroom/type/";
export const PICTURE_GAP = 50; // milliseconds: the lacquer's picture is taken again this often at most while a light changes

// `ink` is the colour of the lettering on that wall. The three are paints to start from: the wall's own
// colour, how much it shines and how coarse its plaster is can each be set besides (`WALL_FINISH`).
export const WALLS = {
  chalk: { label: "Chalk", colour: "#eeeae3", ink: "#2b2622" },
  clay: { label: "Clay", colour: "#b47d64", ink: "#f6efe4" },
  ink: { label: "Ink", colour: "#2f2d2b", ink: "#e6ddce" },
} satisfies Record<string, WallPaint>;

// A wall's finish, each from 0 to 1. `shine`: 0 is matt paint, 1 a gloss that mirrors the skylight and the
// LED strips. `grain`: 0 is paint as smooth as glass, 1 coarse plaster that every grazing light shows up.
export const WALL_FINISH: Finish = { shine: 0, grain: 0.5 };

// The ceiling: painted plaster as the walls are, with the same finish to set besides, or a mirror. The
// sides of the skylights' wells stay plaster whatever the ceiling is.
export const CEILINGS: CeilingTable = {
  white: { label: "White", colour: "#e8e5df" },
  clay: { label: "Clay", colour: "#b47d64" },
  ink: { label: "Ink", colour: "#2f2d2b" },
  mirror: { label: "Mirror" },
};
export const CEILING_FINISH: Finish = { shine: 0, grain: 0.5 };

// What a mirror is tinted with, on the ceiling or on the floor: the share of each colour of light it gives
// back, written as the colour a white wall has in it.
export const TINTS = {
  clear: { label: "Clear", colour: "#f3f5f4" },
  smoke: { label: "Smoke", colour: "#92959b" },
  amber: { label: "Amber", colour: "#dc9a50" },
  gold: { label: "Gold", colour: "#ffd98c" },
} satisfies Record<string, ColourChoice>;
export const INK_ON_LIGHT = "#2b2622";
export const INK_ON_DARK = "#f6efe4";

// What a work is seen through. Behind glass it mirrors a little of the room: the skylight and the LED strips
// slide across it as the visitor moves. On canvas it shows its weave close up and a sheen from its spot. As it
// suits the work, a painting in oil hangs without glass in the photoreal look (`behindGlass()`); the ordinary
// look has glass over it as over the others.
export const SURFACES = {
  suits: { label: "As it suits the work" },
  glass: { label: "Behind glass" },
  canvas: { label: "On canvas" },
} satisfies Record<string, Choice>;

// What the sides of a canvas without a frame show: the picture carried round them (a gallery wrap), or the
// cloth left as it was primed, or painted black. A side with a colour of its own is given `colour`.
export const CANVAS_EDGES = {
  picture: { label: "The picture, carried round", colour: null },
  white: { label: "White", colour: "#efebe2" },
  black: { label: "Black", colour: "#191817" },
} satisfies Record<string, Choice & { colour: string | null }>;

// How much of the daylight has a direction with `day` at 1: so much more under the skylight, so much less in a corner.
export const DAY_SHARE = 0.13;
// How much of its colour one surface throws on the next.
export const BOUNCE = 0.6;
// Glass over a work mirrors this share of what is in front of it, seen straight on and seen along it.
export const GLASS_SHARE = [0.014, 0.4];
// How much brighter the skylight and an LED strip are in a mirror than the screen shows them head on.
export const SEEN_BRIGHT = { sky: 6, line: 3 };
// Stepping into the passage the eye opens up by this much, by what lines it.
export const EYE_LIFT: Partial<Record<PassageKey, number>> = { black: 0.32, slats: 0.16, painted: 0.08 };

// `tile` is the side of one repeat in metres, `turn` how far the pattern is turned on the floor. `gloss` is
// how the floor mirrors the room: the share it mirrors when looked at from straight above, how polished it
// is (the share when looked along it), and how blurred the mirror image is (each step halves its
// sharpness). `cloud` is how unevenly it is polished: no floor shines the same all over, and the mirror
// image breaks up where it shines less. `tone` is the floor's colour taken as a whole, and `shine` where on
// the way from matt (0) to all but a mirror (1) the floor is as it comes: its colour, its shine and how
// strongly its pattern shows (`FLOOR_GRAIN`) can each be set besides. The last one is all mirror.
export const FLOORS: Record<FloorKey, Floor> = {
  concrete: { label: "Polished concrete", paint: "concrete", tile: 4, rough: 0.4, gloss: [0.04, 0.85, 1.8], env: 0.5, tone: "#a9a59e", cloud: 1, shine: 0.5 },
  oak: { label: "Oak boards", paint: "oak", tile: 2.4, rough: 0.5, gloss: [0.03, 0.55, 2.8], env: 0.42, tone: "#b8956a", cloud: 0.55, shine: 0.35 },
  stone: { label: "Dark stone", paint: "stone", tile: 2.4, rough: 0.3, gloss: [0.06, 0.95, 0.9], env: 0.7, tone: "#383735", cloud: 0.8, shine: 0.65 },
  marble: { label: "Marble", paint: "marble", tile: 2.4, rough: 0.28, gloss: [0.05, 0.92, 1], env: 0.65, tone: "#eae9e5", cloud: 0.5, shine: 0.65, veins: true },
  tiles: { label: "Tiles", paint: "tiles", tile: 3.2, turn: Math.PI / 4, rough: 0.3, gloss: [0.05, 0.9, 1], env: 0.65, tone: "#adaba6", cloud: 0.5, shine: 0.6 },
  parquet: { label: "Parquet", paint: "parquet", tile: 2.4, turn: Math.PI / 4, rough: 0.48, gloss: [0.03, 0.6, 2.4], env: 0.45, tone: "#b99670", cloud: 0.5, shine: 0.4 },
  mirror: { label: "Mirror", paint: "flat", tile: 1, rough: 0.1, gloss: [1, 1, 0], env: 0, tone: "#b8b8b4", cloud: 0, shine: 1, mirror: true },
};
export const FLOOR_GRAIN = 0.5; // a floor's pattern as it is painted; 0 takes it away, 1 shows it twice as strongly
export const FLOOR_REFERENCE = "#a9a59e"; // the floor the room's own light was set by: it throws back no colour to speak of
export const CLOUD_SIZE = 5; // metres: one repeat of the floor's cloudiness

// `joint` is how dark the hairline shows where two bars of a frame meet in a corner.
export const FRAME_LOOKS: Record<FrameKey, FrameLook> = {
  black: { colour: "#161514", rough: 0.42, grain: false, joint: 0.35 },
  oak: { colour: "#ffffff", rough: 0.62, grain: true, joint: 0.5 },
  white: { colour: "#f1eee8", rough: 0.5, grain: false, joint: 0.45 },
  canvas: { colour: "#f1eee8", rough: 0.9, grain: false, joint: 0 }, // no bars to give a look to
};
export const FRAME_SINK = 0.008; // a work lies this far behind the face of its frame
export const MOUNT_CARD = 0.0015; // a mount is card this thick, cut on the slant round its window
export const REVEAL = 0.14; // the plaster of a wall is seen this deep in the doorway before the passage's lining starts
export const PROUD = 0.004; // and stands this far proud of that lining
export const WELL_DEEP = 0.28; // the glass of a skylight lies this far above the ceiling, at the top of a plastered well
export const RAIL_WIDE = 0.036; // the lamp rail, a metal profile that lies against the ceiling
export const RAIL_HIGH = 0.034;
export const FIXTURE_COLOUR = "#555452"; // the rails and the spots: black anodised metal, as light as it mirrors
/** Whether a paint is pale and has hardly a colour of its own, by the six digits it is written with: its least part gives back half the light, and is not far under its largest. */
const palePaint = (hex: string): boolean => {
  const parts = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  return Math.min(...parts) > Math.max(187, 0.79 * Math.max(...parts));
};
/**
 * Whether the photoreal look (D1080) paints a room's rails, its lamps and the bars in its roof white. In a pale room black ones are the hardest lines there are, and what an eye goes to that
 * looks for something drawn: judges gave the same wide view 64 of 100 with white ones and 47 with black. Black goes with walls or a ceiling that are dark or have a colour of their own,
 * and with a mirror overhead, which shows each of them twice. A garden window's frames are black either way.
 */
export const whiteMetal = ({ ceiling, ceilingColour, wallColour }: Pick<RoomOptions, "ceiling" | "ceilingColour" | "wallColour">): boolean => ceiling !== "mirror" && palePaint(ceilingColour) && palePaint(wallColour);
/**
 * How the glass in the roof is divided, and its bars seen from below, of the metal the lamp rails are of. A bar's stem is `stem` wide and hangs `deep` under the glass (`slim` for the one down
 * the middle, which only steadies the bars across); the flange the panes lie on is `flange` wide and `plate` thick, and between it and the glass lies a rubber gasket, `gasket` wide and
 * `rubber` thick: a black line along both sides of every bar. `edge` is how far the frame round the well stands in from the plaster, and `lip` how far the gasket shows beside it. `every`:
 * about how long a pane is, and `least` how many there are; `across`: how many lie side by side, two of them with a bar down the middle.
 * The narrow panes lie between rafters, plain bars without a flange, as the roofs of factories and museums have had them for a hundred years: close together, with one long pane from side to
 * side between every two. Whether the bars are black or white is told by the room's paint (`whiteMetal`).
 */
export const ROOFS = {
  large: { label: "Large panes", stem: 0.032, deep: 0.085, slim: 0.06, flange: 0.054, plate: 0.009, gasket: 0.074, rubber: 0.005, edge: 0.045, lip: 0.012, every: 1.3, least: 4, across: 2 },
  narrow: { label: "Narrow panes", stem: 0.055, deep: 0.075, slim: 0, flange: 0.055, plate: 0, gasket: 0.069, rubber: 0.005, edge: 0.05, lip: 0.007, every: 0.6, least: 6, across: 1 },
} satisfies Record<string, Choice & Record<"stem" | "deep" | "slim" | "flange" | "plate" | "gasket" | "rubber" | "edge" | "lip" | "every" | "least" | "across", number>>;
/** How many panes lie one behind the other in the opening over a room so deep. */
export const panesAlong = (deep: number, roof: RoofKey): number => Math.max(ROOFS[roof].least, Math.round((2 * deep * openingShare(deep)) / ROOFS[roof].every));
export const GASKET_SHADE = 0.1; // how dark the rubber is beside the metal
// A spot's head as it is turned on a lathe, each point its radius, how far along the head it is (the lens
// end is the lower one) and how much of the lens's light it has: from the middle of the lens out, down the
// baffle to the rim, back along the body with its two cooling grooves, and over the back to the middle.
export const HEAD_PROFILE: Triple[] = [
  [0, -0.036, 1.25],
  [0.0235, -0.036, 1],
  [0.0245, -0.0368, 0.5],
  [0.0305, -0.066, 0],
  [0.0335, -0.066, 0],
  [0.036, -0.0625, 0],
  [0.036, 0.022, 0],
  [0.0335, 0.024, 0],
  [0.0335, 0.03, 0],
  [0.036, 0.032, 0],
  [0.036, 0.038, 0],
  [0.0335, 0.04, 0],
  [0.0335, 0.046, 0],
  [0.036, 0.048, 0],
  [0.036, 0.059, 0],
  [0.031, 0.064, 0],
  [0, 0.064, 0],
];
export const HEAD_RADIUS = 0.036;
export const HEAD_BACK = 0.064;

// Sharpness steps, best first: the share of the best that is drawn, and whether the floor mirrors the room.
// The best is `TOP_RATIO` dots each way for every point of the page, on any screen. A phone, whose own dots
// are that small, shows them as they are. A desktop screen, whose dots are a point wide, shows each of its
// own as the mean of the four drawn for it, and that is what keeps a leaf's edge, a frame's corner and the
// fine detail of a work clean there: one dot a point looks coarse on a screen that size. Never more than
// `MOST_DOTS` are drawn in all, and a step down does not go under one dot a point unless the page is larger
// than `LEAST_DOTS`. "Auto" times this device and starts at the best step it can walk smoothly at.
// A mirror that has to be sharp (a mirror ceiling, a mirror floor) is shown a picture of the room with
// `SHARP_SHARE` of the dots each way.
export const SHARP_SHARE = 0.75;
export const TOP_RATIO = 2;
export const MOST_DOTS = 3840 * 2160;
export const LEAST_DOTS = 2560 * 1440;
export const SMOOTH_DRAW = 12; // milliseconds a frame may take to draw for a walk at sixty frames a second
export const REST_WAIT = 220; // milliseconds of stillness before a room that had stepped down is drawn once at its best
// A picture nobody asked for holds the page still while it is drawn, so it may only take so long. The one
// sharper picture of a room at rest: `REST_MOST` milliseconds, and it is drawn at the sharpest step that keeps
// to it. A picture drawn only because something drifts (the clouds over the roof glass, the garden's life):
// `LIVE_MOST`, and a device that takes longer over one shows a still sky and a still garden.
export const REST_MOST = 250;
export const LIVE_MOST = 100;
export const LEVELS = [
  { share: 1, mirror: true, name: "full" },
  { share: 0.75, mirror: true, name: "three quarters" },
  { share: 0.625, mirror: false, name: "reduced" },
  { share: 0.5, mirror: false, name: "lowest" },
];

export const RAIL_OFFSET = 1.25; // the lamp rail hangs this far out from each wall
/** The opening in a room's ceiling: half of it across, and half its depth, as a share of the room. In a small room (D1080) it ends this far from the walls (`clear`), so that the rails hang clear of it. */
const OPENING = { x: 0.18, z: 0.31, clear: RAIL_OFFSET + 0.1 };
export const openingShare = (deep: number): number => Math.min(OPENING.z, 0.5 - OPENING.clear / deep);
/** Half that opening in metres, across and in depth. */
export const openingIn = ({ x, z }: { x: number; z: number }): Pair => [x * OPENING.x, z * openingShare(z)];
/** The same in a shader, where `room` holds the room's width, height and depth. */
export const openingSeen = (room: string): string => `vec2( ${OPENING.x} * ${room}.x, min( ${OPENING.z} * ${room}.z, 0.5 * ${room}.z - ${OPENING.clear.toFixed(3)} ) )`;
export const CEILING_COLOUR = "#e8e5df";
export const MOUNT_COLOUR = "#f4f1e9";
/** The store's name on the wall a visitor comes in by, the first room's south one, where no work hangs: its middle so high over the floor, how wide it is, and between what heights its letters stand. */
export const NAME = { high: 1.82, wide: (room: { x: number }) => Math.min(room.x * 0.5, 3.6), reach: [1.5, 2.05] };
/**
 * A work's plaque, in metres: how wide and high, how far its middle is from the frame's right edge, and how high its middle hangs; `under`: the
 * wall between a work's lower edge and a plaque that hangs under it. That far down the lamp over a work throws the shadow of its frame: a
 * plaque nearer by hangs half in it, and the shadow's edge cuts through its title. `close`: the same wall where works hang above one
 * another, as little as leaves the title out of that shadow. That is the largest: each is cut to its words (`cardPlace`), and one beside its work hangs so much `nearer` to it.
 */
export const PLAQUE = { wide: 0.17, high: 0.17 / 1.6, off: 0.2, y: 1.22, under: 0.15, close: 0.09, nearer: 0.05 };
/**
 * Where the works' plaques hang (D1077): beside each work on its right, at one height round the room, or under each work from its left
 * edge, which leaves the wall beside a work free so works that belong together can hang close (`HUNG_CLOSE`).
 */
export const PLAQUES = {
  beside: { label: "Beside the work" },
  below: { label: "Below the work" },
} satisfies Record<string, Choice>;
export type PlaqueKey = keyof typeof PLAQUES;
/** How the room hangs the works (D1080): one by one and evenly, or in groups with the wall between them bare (`grouping.ts`). */
export const HANGINGS = {
  even: { label: "One by one" },
  groups: { label: "In groups" },
} satisfies Record<string, Choice>;
export type HangingKey = keyof typeof HANGINGS;
/**
 * A plaque's middle from its work's own middle, in metres to the right and up. `w`, `h`: the work on the wall, its frame included; `y`:
 * how high the work's middle hangs; `high`: the plaque's own height; `rows`: works hang above one another on its wall, so a plaque
 * beside its work hangs no higher and no lower than the work does, a sold work's sticker over it included, and one under its work hangs `close` to it.
 */
export const plaquePlace = (where: PlaqueKey, w: number, h: number, y: number, high: number, rows = false): { x: number; y: number } => {
  if (where === "below") return { x: (PLAQUE.wide - w) / 2, y: -h / 2 - (rows ? PLAQUE.close : PLAQUE.under) - high / 2 };
  const most = rows ? Math.max(0, (h - high) / 2) : Infinity;
  return { x: w / 2 + PLAQUE.off, y: Math.min(Math.max(-most, most - STICKER.gap - STICKER.high), Math.max(-most, PLAQUE.y - y)) };
};
/**
 * The same for a card cut to its words (`size`: wide and high), given the place that is kept for the largest and that it takes a part of. It hangs by its upper left corner: so the tops of all cards
 * are in line round a room, whatever each has to say.
 */
export const cardPlace = (where: PlaqueKey, { x, y }: { x: number; y: number }, [wide, high]: Pair): { x: number; y: number } => ({
  x: x - (PLAQUE.wide - wide) / 2 - (where === "beside" ? PLAQUE.nearer : 0),
  y: y + (PLAQUE.high - high) / 2,
});
/** A sold work's sticker (D1052), over the plaque from its left edge: how high, at most how wide (longer words make it lower), the wall between the two, and how much of its height its picture leaves clear at each edge. */
export const STICKER = { high: 0.042, wide: 0.26, gap: 0.02, clear: 1 / 32 };
export const PANEL_WIDTH = 0.6; // one lacquer panel of the passage
export const LOOK_AHEAD = 2.2; // metres along a walk: how far in front of their feet the visitor looks
export const LACQUER_COLOUR = "#0b0b0d";
export const PASSAGE_PICTURE = 512; // the side of the picture the lacquer mirrors, in pixels: twice that on a page larger than a phone's


// As three.js counts them (`MathUtils`), so a number worked out here is the number the room works out.
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const lerp = (x: number, y: number, t: number) => (1 - t) * x + t * y;

export class RoomError extends Error {
  declare reason: string;
  constructor(reason: string, cause?: unknown) {
    super(reason);
    this.name = "RoomError";
    this.reason = reason;
    this.cause = cause;
  }
}

// How a floor's polish goes with the shine it is given. At its own shine it is as it comes; with less the
// mirror image fades and blurs, down to none; with more it comes out and sharpens, up to all but a mirror.
export function floorPolish(floor: Floor, shine: number): Polish {
  const [facing, along, blur] = floor.gloss;
  if (shine <= floor.shine) {
    const t = floor.shine > 0 ? shine / floor.shine : 1;
    return { gloss: [facing * t, along * t, blur + (1 - t) * 1.6], rough: lerp(0.95, floor.rough, t), env: floor.env * t };
  }
  const t = (shine - floor.shine) / (1 - floor.shine);
  return { gloss: [lerp(facing, 0.3, t * t), lerp(along, 1, t), lerp(blur, 0.2, t)], rough: lerp(floor.rough, 0.12, t), env: lerp(floor.env, 0.9, t) };
}

// The lamps' dimmers and colours out of a list of choices, leaving out whatever is not one: a dimmer is a
// number from 0 to 1, a colour six hexadecimal digits after a #.
export function lampChoices(from: RoomChoices): RoomChoices {
  const found: RoomChoices = {};
  for (const name of LAMP_NAMES) {
    const level = from[name];
    const colour = from[`${name}Colour`];
    if (typeof level === "number" && Number.isFinite(level)) found[name] = clamp(level, 0, 1);
    if (typeof colour === "string" && HEX.test(colour)) found[`${name}Colour`] = colour.toLowerCase();
  }
  return found;
}

// The works as they were hung by hand, out of a list of choices (D1068): whatever is not a place on a wall or a size is left out, so
// a hanging saved by another version of the page can never break the room.
export function hangChoices(from: RoomChoices): RoomChoices {
  const found: RoomChoices = {};
  const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
  if (Array.isArray(from.hang)) {
    found.hang = from.hang.slice(0, 60).map((one: RoomHang | null): RoomHang | null => {
      if (!one || typeof one !== "object") return null;
      const pin = one.pin;
      const placed = pin && (pin.room === 0 || pin.room === 1) && ["west", "north", "east", "south", "passage"].includes(pin.wall) && number(pin.s) && number(pin.y);
      const scale = number(one.scale) ? clamp(one.scale, HANG_SCALE.min, HANG_SCALE.max) : 1;
      if (!placed && scale === 1) return null;
      return { ...(placed ? { pin: { room: pin.room, wall: pin.wall, s: pin.s, y: pin.y } } : {}), ...(scale !== 1 ? { scale } : {}) };
    });
  }
  // A frame of a work's own comes from the page's own server and is kept nowhere: it is only looked at whether it is one.
  if (Array.isArray(from.workFrames)) {
    found.workFrames = from.workFrames.slice(0, 60).map((one: GivenFrame): GivenFrame => (one === "canvas" ? one : one && [one.bar, one.depth, one.mat, one.sunk].every(number) ? one : null));
  }
  if (number(from.atLeast)) found.atLeast = clamp(from.atLeast, 0, 60);
  if (number(from.side)) found.side = clamp(from.side, 0, 3);
  if (typeof from.plaques === "string" && Object.hasOwn(PLAQUES, from.plaques)) found.plaques = from.plaques;
  if (typeof from.hanging === "string" && Object.hasOwn(HANGINGS, from.hanging)) found.hanging = from.hanging;
  // Works of one group hang too close for a plaque between them (D1080).
  if (found.hanging === "groups") found.plaques = "below";
  return found;
}

// The same for the colour and finish of the walls, the ceiling and the floor, the works' surface and the
// glow: whatever is not a choice is left out. Choosing a paint again without a colour puts the wall (or the
// ceiling) back to that paint's colour; choosing a floor puts its colour, shine and grain back to its own.
export const FINISH_KEYS: (keyof RoomOptions)[] = ["walls", "wallColour", "wallShine", "wallGrain", "worn", "building", "ceiling", "ceilingColour", "ceilingShine", "ceilingGrain", "ceilingTint", "skylight", "roof", "bench", "floor", "floorColour", "floorShine", "floorGrain", "floorTint", "surface", "canvasEdge", "glow", "lens"];
export function finishChoices(from: RoomChoices): RoomChoices {
  const found: RoomChoices = {};
  const known = (key: keyof RoomOptions, table: Record<string, Choice>) => typeof from[key] === "string" && Object.hasOwn(table, from[key]);
  if (known("walls", WALLS)) {
    found.walls = from.walls;
    found.wallColour = WALLS[from.walls!].colour;
  }
  if (known("ceiling", CEILINGS)) {
    found.ceiling = from.ceiling;
    if (CEILINGS[from.ceiling!].colour) found.ceilingColour = CEILINGS[from.ceiling!].colour;
  }
  if (known("floor", FLOORS)) {
    found.floor = from.floor;
    found.floorColour = FLOORS[from.floor!].tone;
    found.floorShine = FLOORS[from.floor!].shine;
    found.floorGrain = FLOOR_GRAIN;
  }
  for (const key of ["wallColour", "ceilingColour", "floorColour"] as const) {
    if (typeof from[key] === "string" && HEX.test(from[key])) found[key] = from[key].toLowerCase();
  }
  for (const key of ["wallShine", "wallGrain", "worn", "ceilingShine", "ceilingGrain", "floorShine", "floorGrain"] as const) {
    if (typeof from[key] === "number" && Number.isFinite(from[key])) found[key] = clamp(from[key], 0, 1);
  }
  for (const key of ["ceilingTint", "floorTint"] as const) if (known(key, TINTS)) found[key] = from[key];
  if (known("skylight", SKYLIGHTS)) found.skylight = from.skylight;
  if (known("roof", ROOFS)) found.roof = from.roof;
  if (known("bench", BENCHES)) found.bench = from.bench;
  if (known("surface", SURFACES)) found.surface = from.surface;
  if (known("canvasEdge", CANVAS_EDGES)) found.canvasEdge = from.canvasEdge;
  for (const key of ["building", "glow", "lens"] as const) if (typeof from[key] === "boolean") found[key] = from[key];
  return found;
}

// The same for the blinds: whether they hang, how far they are turned, their cloth's colour and how much light it lets through.
// The corner windows' blinds are a choice of their own, turned by themselves (D1072).
export const BLIND_KEYS: (keyof RoomOptions)[] = ["blinds", "blindTurn", "blindColour", "blindSheer", "cornerBlinds", "cornerBlindTurn"];
export function blindChoices(from: RoomChoices): RoomChoices {
  const found: RoomChoices = {};
  for (const key of ["blinds", "cornerBlinds"] as const) {
    if (typeof from[key] === "string" && Object.hasOwn(BLINDS, from[key])) found[key] = from[key];
  }
  for (const key of ["blindTurn", "blindSheer", "cornerBlindTurn"] as const) {
    if (typeof from[key] === "number" && Number.isFinite(from[key])) found[key] = clamp(from[key], 0, 1);
  }
  if (typeof from.blindColour === "string" && HEX.test(from.blindColour)) found.blindColour = from.blindColour.toLowerCase();
  return found;
}

// The same for the glass to the garden (D1069): each room's window wall, each corner window by itself, the season outside and which garden it is.
export const GLASS_KEYS = ["garden", "cornerWest", "cornerEast", "garden2", "corner2West", "corner2East"] as const satisfies readonly GlassName[];
export const GARDEN_KEYS: (keyof RoomOptions)[] = [...GLASS_KEYS, "season", "outside"];
export function gardenChoices(from: RoomChoices): RoomChoices {
  const found: RoomChoices = {};
  for (const key of GLASS_KEYS) if (typeof from[key] === "boolean") found[key] = from[key];
  if (typeof from.season === "string" && Object.hasOwn(SEASONS, from.season)) found.season = from.season;
  if (typeof from.outside === "string" && Object.hasOwn(OUTSIDES, from.outside)) found.outside = from.outside;
  return found;
}
