// The garden outside the showroom's window wall: a formal garden with a long pool on the room's axis, clipped
// hedges and topiary, lawns, flower beds, trees, a sculpture, and the country beyond. It lives: wind moves
// through it in gusts, the fountains play, birds come and go, and it has four seasons and three lights.
//
// The room hands it a place (the glass wall) and asks three things of it each frame: move on, take the
// sun's shadow picture, and be drawn (also upside down, for the picture the floor mirrors).
// Photographs of real leaves, bark, stone, lawn and sky are its materials (ambientCG, public domain);
// its shapes are grown here from seeds, so the same garden comes up every time.

import * as THREE from "three";
import * as S from "./garden-shaders";
import { SONGBIRD, SWALLOW } from "./garden-birds";
import type { Birds, BirdsDescribed, Crown, Perch } from "./garden-birds";
import { cardShapes, layGarden } from "./garden-layout";
import type { CardsHow, Card, Laid, PartName, Quad } from "./garden-layout";
import { GARDEN_DEEP, GROUNDS, halvesFor } from "./garden-site";
import type { GardenHouse } from "./garden-site";
import { clamp, ease, lerp } from "./garden-plants";
import type { HangingPlan } from "./hanging";
import type { Pair, Triple } from "./options";
import { cloudPass } from "./sky";

/** The garden's four seasons: the names in `YEAR`. */
export type GardenSeason = "spring" | "summer" | "autumn" | "winter";
/** The room's three lights, as `lightOf` reads them. */
export type GardenMood = "daylight" | "evening" | "spotlight";
/** The skies there are pictures of: the names in `SKIES`. */
type SkyName = GardenSeason | "evening" | "night";
/** What of a season can stand part-way to the next (see `mixed`). */
interface Year { flutter: number; leaf: number; turn: number; snow: number; fresh: number; blossom: number; dry: number; ice: number; litter: number; flowers: Quad; petals: number; leaves: number; flakes: number; wind: number; birds: number }
interface Season extends Year { sky: GardenSeason; sun: Triple }
interface Sky { gain: number; fill: number; sun: number; mean: Triple; low: Triple; high: Triple }
/** What the garden is made of: a shape, or many cards drawn as one. */
type Built = THREE.Mesh<THREE.BufferGeometry, THREE.Material> & { isInstancedMesh?: true };
/** Cards whose leaves are drawn twice: for their depths, then for their colours (see `material`). */
type Leaves = THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
/** The garden's light (see `lightOf`); with a year, where the garden stands; and a turn from one such to another. */
interface Light { sky: SkyName; gain: number; sunHigh: number; skyLight: Triple; sun: Triple; lamps: Triple; lit: number; insideSky: Triple; haze: number; veil: number; inside: { sun: number; sky: number }; cloud: number; cover: number; hazeColour: Triple; over: Triple; ground: Triple }
interface State { light: Light; year: Year }
interface Fade { from: State; to: State; t: number; long: number }

// What each season is. leaf: how much leaf the trees carry; turn: autumn colour; flowers: lavender, the
// white shrub, tulips, asters; petals, leaves and flakes: what falls; wind: how hard it blows; flutter: how
// many butterflies are about.
const YEAR: Record<GardenSeason, Season> = {
  spring: { flutter: 0.6, leaf: 0.9, turn: 0, snow: 0, fresh: 1, blossom: 1, dry: 0, ice: 0, litter: 0, flowers: [0.3, 0.35, 1, 0], petals: 1, leaves: 0, flakes: 0, wind: 0.4, birds: 1, sky: "spring", sun: [1.92, 1.8, 1.56] },
  summer: { flutter: 1, leaf: 1, turn: 0, snow: 0, fresh: 0, blossom: 0, dry: 0, ice: 0, litter: 0, flowers: [1, 1, 0, 0.2], petals: 0, leaves: 0, flakes: 0, wind: 0.34, birds: 1, sky: "summer", sun: [2.05, 1.88, 1.56] },
  autumn: { flutter: 0.25, leaf: 0.82, turn: 1, snow: 0, fresh: 0, blossom: 0, dry: 0.65, ice: 0, litter: 1, flowers: [0.25, 0.5, 0, 1], petals: 0, leaves: 1, flakes: 0, wind: 0.62, birds: 0.8, sky: "autumn", sun: [2.0, 1.68, 1.24] },
  winter: { flutter: 0, leaf: 0, turn: 1, snow: 1, fresh: 0, blossom: 0, dry: 1, ice: 1, litter: 0, flowers: [0, 0, 0, 0], petals: 0, leaves: 0, flakes: 1, wind: 0.26, birds: 0.4, sky: "winter", sun: [1.4, 1.33, 1.26] },
};

// The skies: which half-panorama, how bright it is shown, how high its sun stands, and what the picture
// measures as its mean colour, the colour low on its horizon and the colour straight overhead (worked out
// when the pictures were made).
const SKIES: Record<SkyName, Sky> = {
  spring: { gain: 2.6, fill: 1.45, sun: 41.3, mean: [0.143, 0.195, 0.24], low: [0.199, 0.265, 0.306], high: [0.032, 0.069, 0.109] },
  summer: { gain: 1.45, fill: 0.72, sun: 38.1, mean: [0.351, 0.44, 0.525], low: [0.414, 0.468, 0.522], high: [0.207, 0.295, 0.397] },
  autumn: { gain: 1.4, fill: 0.66, sun: 39.6, mean: [0.367, 0.456, 0.537], low: [0.447, 0.509, 0.541], high: [0.191, 0.304, 0.421] },
  winter: { gain: 1.3, fill: 0.72, sun: 30.1, mean: [0.494, 0.558, 0.627], low: [0.455, 0.504, 0.557], high: [0.462, 0.537, 0.619] },
  evening: { gain: 1.1, fill: 0.55, sun: 7, mean: [0.302, 0.243, 0.279], low: [0.536, 0.417, 0.384], high: [0.162, 0.194, 0.278] },
  night: { gain: 1.3, fill: 1.2, sun: 45.2, mean: [0.026, 0.033, 0.041], low: [0.014, 0.018, 0.024], high: [0.005, 0.015, 0.028] },
};
/** Of the sun a cloud takes so much comes back from the whole sky, on whatever faces up. */
const CLOUDED = 0.4;
const OPENS_AT = 108; // the garden's clock when it is planted: the sun is out then, and for most of the minute after
const SUN_ROUND = (62 * Math.PI) / 180; // the sun stands 62 degrees south of east, as it does in every sky picture: it lights the garden from the side

// The garden's light for a season and one of the room's three lights. The numbers are what a camera set for
// a sunlit garden would record: white stone in the sun comes out just short of white, grass in the sun a
// middle tone, anything in shade a quarter of that and bluer, and the sky brighter than all but the stone.
// On a clear day the sun gives a level ground some four times what the whole sky does, and it is that
// which makes a day look sunny: shadows with an edge, and a garden brighter than the room it is seen from.
// `veil` is how much of the room the window's glass is seen to mirror: next to nothing against a sunlit
// garden, all there is to see against a dark one. `inside` is how much of the sun and the sky come indoors.
function lightOf(season: GardenSeason, mood: GardenMood): Light {
  const year = YEAR[season];
  const name = mood === "evening" ? "evening" : mood === "spotlight" ? "night" : year.sky;
  const sky = SKIES[name];
  const low = sky.low.map((v) => v * sky.gain);
  const made = { sky: name, gain: sky.gain, sunHigh: sky.sun, skyLight: sky.mean.map((v) => v * sky.fill) } as Light;
  if (name === "evening") {
    made.sun = [0.46, 0.25, 0.12];
    made.lamps = [1.1, 0.8, 0.45];
    made.lit = 0.92;
    // At dusk the ground is lit by what is overhead, and that has gone blue while the horizon is still rose:
    // it is against that cool, thin light that a lamp looks warm and its pool of light bright. The room goes
    // on getting the sky's whole light through its window.
    made.insideSky = made.skyLight;
    made.skyLight = sky.mean.map((v, k) => lerp(v, sky.high[k], 0.6) * sky.fill * 0.9) as Triple;
    made.haze = 0.0018;
    made.veil = 0.3;
    made.inside = { sun: 0, sky: 0.6 };
  } else if (name === "night") {
    made.sun = [0.05, 0.066, 0.1];
    made.lamps = [1.3, 0.95, 0.55];
    made.lit = 1;
    made.haze = 0.0014;
    made.veil = 0.62;
    made.inside = { sun: 0, sky: 0.3 };
  } else {
    made.sun = year.sun;
    made.lamps = [0, 0, 0];
    made.lit = 0;
    made.haze = season === "winter" ? 0.0034 : season === "autumn" ? 0.002 : 0.0011;
    made.veil = 0.12;
    made.inside = { sun: 1.05, sky: 1 };
  }
  made.insideSky = made.insideSky ?? made.skyLight;
  // How much of the sun a passing cloud takes: more under the broken skies of spring and autumn.
  made.cloud = made.lamps[0] > 0 ? 0 : { spring: 0.5, summer: 0.36, autumn: 0.5, winter: 0.3 }[season];
  // How much of the sky its clouds take, for whoever looks up at it through a roof window: a fair summer's
  // day, the broken skies of spring and autumn, a white winter sky, a few clouds at dusk, none to see at night.
  made.cover = name === "night" ? 0 : name === "evening" ? 0.45 : { spring: 0.52, summer: 0.42, autumn: 0.55, winter: 0.82 }[season];
  made.hazeColour = low.map((v) => v * 0.96) as Triple;
  // What a window in the roof shows, beside what it shows on a summer's day. In the evening and at night the
  // room has its own sky for that.
  const summer = SKIES.summer;
  made.over = name === "evening" || name === "night" ? [1, 1, 1] : (sky.high.map((v, k) => clamp((v * sky.gain) / (summer.high[k] * summer.gain), 0.25, 2.4)) as Triple);
  made.ground = made.skyLight.map((v, k) => v * [0.3, 0.34, 0.22][k] + made.sun[k] * [0.07, 0.09, 0.04][k]) as Triple;
  return made;
}

/** What the room hands the garden: see `createGarden` for what each is. */
export interface GardenSetup {
  base: string;
  inside: {
    /** The sun's light on the glass of the window wall, once it has been worked out (`shadeSize.y` is 1 from then on). */
    shade: THREE.IUniform<THREE.Texture | null>;
    shadeSize: THREE.IUniform<THREE.Vector2>;
    /** The garden's wind and its clock, for a room that asks. */
    wind?: THREE.IUniform<THREE.Vector4>;
    time?: THREE.IUniform<number>;
    /** Which way the sun stands: the garden hands the room its own number. */
    sunWay: THREE.IUniform<THREE.Vector3>;
    /** What the garden gives the room: the sun through the glass, the sky's light and the ground's. */
    sunLight: THREE.IUniform<THREE.Color>;
    skyLight: THREE.IUniform<THREE.Color>;
    groundLight: THREE.IUniform<THREE.Color>;
    /** The garden as a mirror shows it through the window wall: its sky and its ground. */
    seenHigh: THREE.IUniform<THREE.Color>;
    seenLow: THREE.IUniform<THREE.Color>;
    /** How much of the room the window's glass is seen to mirror. */
    veil: THREE.IUniform<number>;
    /** What the room's own lamps send out through the glass: the room keeps this number up to date. */
    glow?: THREE.IUniform<THREE.Color>;
    /** What a window in the roof shows, beside what it shows on a summer's day. */
    over?: THREE.IUniform<THREE.Color>;
    /** How much of the sky its clouds take, for whoever looks up at it through a roof window. */
    cover?: THREE.IUniform<number>;
    /** The garden's picture of itself for the room's mirrors, and where it was taken (`seenAt.w`: 1 for 512 dots, 2 for 1,024). */
    seen: THREE.IUniform<THREE.Texture | null>;
    seenAt: THREE.IUniform<THREE.Vector4>;
  };
  glass?: { pars: string; uniforms: Record<string, THREE.IUniform> };
  season?: GardenSeason;
  mood?: GardenMood;
  /** A page larger than a phone's: the garden's pictures of itself are taken finer. */
  roomy?: boolean;
  onChange: () => void;
  onPicture?: () => void;
}

/** The garden, as the room holds it. */
export interface Garden {
  group: THREE.Group;
  /** The garden is ready when its pictures and its first sky are here. */
  ready: Promise<void>;
  /**
   * Lays the garden out before a stretch of the house's east wall so long (along z) and so high, its middle
   * at `origin`: the wall of the rooms that have glass. `house` is the house behind it, where a room looks
   * out of it on other sides too (a corner window, `GardenHouse`). The garden's grounds then go round the
   * ends of the house that have one, and its west: a terrace, lawns, a bed, hedges and trees.
   */
  layout(origin: { x: number; y: number; z: number }, length: number, height: number, house?: GardenHouse | null): void;
  /** For a garden that lies otherwise behind each room's window, as a photographed one does (D1080): the rooms, once they are built. */
  look?(plan: HangingPlan): void;
  /** The layer each part of the garden is on, round a house; and how far from the middle of the glass wall, along it, the part before it stands. */
  parts: { east: number; round: number };
  reach(side?: number): number;
  /** What only the garden's own pictures are drawn with (its shadows, the light on the ground), for whoever has the programs made beforehand. */
  apart(): THREE.Group;
  /** Moves the garden on to `at` (milliseconds). True while something in it moves. */
  update(at: number, most?: number): boolean;
  /**
   * Takes the pictures of the sun's shadows when the garden has changed (or `must`). Asked once a frame, before
   * the garden is drawn; most frames it has nothing to do.
   */
  shadows(must?: boolean): void;
  /** The garden upside down, for the picture the floor mirrors; or the right way up again. */
  flip(on: boolean): void;
  /**
   * The garden by itself as an eye of the room's sees it, in that eye's own picture, drawn as the garden's
   * picture of itself for the room's mirrors is. False while the garden is not laid out: nothing is drawn.
   */
  picture(eye: THREE.CubeCamera): boolean;
  /** The picture the pool mirrors: the floor's own, when there is one this frame. */
  mirror(texture: THREE.Texture | null, otherWayUp?: boolean, size?: THREE.Vector2): void;
  /** Where the sky is hung: round the visitor's own eye. */
  follow(camera: THREE.Camera): void;
  /** Where the sun stands by day for a look that has a sun of its own (the photoreal room's, D1080); with null where the garden has it. */
  sun(way: Triple | null): void;
  /**
   * Draws the garden by itself into the renderer's target, as `camera` sees it through a glass that mirrors nothing of the room: the photoreal
   * look adds that itself. `air`: how much more the air between takes for each metre than it does in the garden's own look. `share`: so much of the sun
   * is let by, by that look's own clouds instead of the garden's.
   */
  drawn(camera: THREE.Camera, air?: number, share?: number): void;
  setSeason(name: GardenSeason, instant?: boolean): void;
  setMood(name: GardenMood, instant?: boolean): void;
  /** How much the garden may cost: the room's sharpness step, and how many dots the room is drawn with. */
  setDetail(level: number, dots?: number): void;
  /** Stops the garden's clock (and starts it again): for a picture of it that must come out the same twice. */
  pause(on: boolean, at?: number | null): void;
  /** Moves the birds on by so many seconds while the clock is stopped: for a film taken a picture at a time. */
  step(dt: number): void;
  settle(): void;
  fading(): boolean;
  describe(): {
    season: GardenSeason;
    mood: GardenMood;
    cards: number;
    shapes: number;
    half: number;
    leaves: "not asked yet" | "depths first" | "plain";
    pictures: number;
    frames: number;
    sun: number;
    birds: BirdsDescribed | null;
    lamps: { count: number; inTheirLight: number; workedOut: number; lit: number };
  };
  dispose(): void;
}

/**
 * @param renderer the room's own
 * @param setup
 *   `base` is where the garden's pictures lie; `inside` are the room's numbers for the garden's light
 *   indoors, which the garden keeps up to date; `glass` is what stands between the garden and the eye (the
 *   lines that say what the window's glass does to what is seen through it, and their numbers);
 *   `onChange` asks the room for another frame; `onPicture` tells it the garden has taken a new picture of
 *   itself for the room's mirrors (`inside.seen`, taken at `inside.seenAt`).
 */
export function createGarden(renderer: THREE.WebGLRenderer, setup: GardenSetup): Garden {
  const group = new THREE.Group();
  group.name = "garden";
  let season: GardenSeason = setup.season && YEAR[setup.season] ? setup.season : "summer";
  let mood: GardenMood = setup.mood ?? "daylight";
  const glassPars = setup.glass?.pars ?? S.NO_GLASS;
  const glassNumbers = setup.glass?.uniforms ?? {};
  let detail = 0;
  let drawnLarge = false; // the room is drawn with five million dots or more
  // The garden's own time, in seconds. It opens at a moment when no cloud stands before the sun (cloudOver),
  // and stays there for a visitor who asked for stillness.
  let clock = OPENS_AT;
  let lastNow = 0;
  let paused = false;
  let halves = { north: 15, south: 15 }; // from the axis to the hedge on either side
  // The house the garden lies round, when the room has a corner window to see more of it than lies before the
  // glass wall: how far its grounds reach west of the glass, and none while there is nothing to see there.
  let around = 0;
  // Round a house the garden is two parts. What lies before the glass wall (east of it) is seen through that
  // wall; what lies south and west of the house only through a corner window. Each part is on a layer of its
  // own, and the room gives its eye the layers its glass looks at (`PARTS`): the other part is not drawn.
  // The woods far off and the ground are both parts'. Pictures taken from elsewhere (the sun's, the lamps',
  // the mirrors') take everything.
  const PARTS = { east: 1, round: 2 };
  const partAt = (x: number) => (around > 0 ? (x < 0 ? "round" : "east") : null);
  let disposed = false;
  let frames = 0;

  // ---------------------------------------------------------------- numbers every surface shares

  const U = {
    uTime: { value: OPENS_AT },
    uWind: { value: new THREE.Vector4(Math.cos(0.5), Math.sin(0.5), 0.35, 0) },
    uOrigin: { value: new THREE.Vector3() },
    uFlip: { value: 1 },
    uCut: { value: 0 },
    uSunWay: { value: new THREE.Vector3(0.6, 0.6, -0.4).normalize() },
    uSunLight: { value: new THREE.Color(3.4, 3.2, 2.8) },
    uSkyLight: { value: new THREE.Color(0.7, 0.9, 1.1) },
    uGroundLight: { value: new THREE.Color(0.3, 0.35, 0.2) },
    uHaze: { value: new THREE.Vector4(0.8, 0.9, 1, 0.004) },
    uYear: { value: new THREE.Vector4(1, 0, 0, 0) },
    uYear2: { value: new THREE.Vector4(0, 0, 0, 0) },
    uShade: { value: null as THREE.Texture | null },
    uShadeAt: { value: new THREE.Matrix4() },
    uShadeSize: { value: new THREE.Vector2(1 / 2048, 0) },
    uShadeWide: { value: 0.002 },
    uShadeScale: { value: new THREE.Vector2(0.02, 0.02) },
    uSpare: { value: 0 },
    uSunSeen: { value: null as THREE.Texture | null },
    uSunOnGround: { value: null as THREE.Texture | null },
    uSunOnGroundAt: { value: new THREE.Vector4(0, 0, 1, 1) },
    uSunOnGroundIs: { value: 0 },
    uSkyA: { value: null as THREE.Texture | null },
    uSkyB: { value: null as THREE.Texture | null },
    uSkyMix: { value: new THREE.Vector3(0, 1, 1) },
    uLampLight: { value: new THREE.Color(0, 0, 0) },
    uLampAir: { value: null as THREE.Texture | null },
    uLampWay: { value: null as THREE.Texture | null },
    uLampGround: { value: null as THREE.Texture | null },
    uLampFrom: { value: new THREE.Vector4(0, 0, 0, 0) },
    uLampOver: { value: new THREE.Vector3(1, 1, 1) },
    // What the room's own lamps send out through the glass: the room keeps this number up to date.
    uRoomLight: setup.inside.glow ?? { value: new THREE.Color(0, 0, 0) },
    uRoof: { value: null as THREE.Texture | null },
    uRoofAt: { value: new THREE.Vector4(0, 0, 1, 1) },
    uRoofIs: { value: 0 },
    uCloud: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBounceStone: { value: new THREE.Color(0.42, 0.4, 0.36) },
    uBounceLawn: { value: new THREE.Color(0.1, 0.17, 0.05) },
    uOwnPicture: { value: null as THREE.Texture | null },
    uOwnPictureAt: { value: new THREE.Vector4(0, 0, 0, 0) },
    uLaid: { value: new THREE.Vector4(15, 34, 0, 0) },
  };
  const flowersNow = { value: new THREE.Vector4(1, 1, 0, 0) };
  const mirrorIs = { value: new THREE.Vector4(0, 0, 2, 2) };
  const mirrorPicture = { value: null as THREE.Texture | null };
  const jets = { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] };

  // The sun's shadow picture: the garden's depth as the sun sees it. It is taken with the garden held still,
  // once for each state of the garden (a season, a light, a size), not once a frame: a picture of leaves
  // taken again while they move comes out different in every leaf-sized dot each time, and its shadows
  // flicker. What the wind does to a shadow is worked out where the shadow falls instead (gDrift).
  const shadeDepth = new THREE.DepthTexture(4, 4);
  shadeDepth.compareFunction = THREE.LessEqualCompare;
  shadeDepth.magFilter = THREE.LinearFilter;
  shadeDepth.minFilter = THREE.LinearFilter;
  const shade = new THREE.WebGLRenderTarget(4, 4, { depthTexture: shadeDepth, depthBuffer: true, format: THREE.RedFormat });
  const shadeCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 200);
  let shadeStale = true;
  // The same view, small and in colours: how high whatever the sun sees stands (red, a sixteenth of it) and
  // how far it gives to the wind (green). Read blurred: a crown gives, a planter does not.
  const smooth = { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter };
  const sunSeen = new THREE.WebGLRenderTarget(512, 512, smooth);
  // The sun's light on the ground, and on the glass of the window wall, worked out from those two pictures
  // (see BAKE_FRAGMENT). The ground and the room read their sunlight from these: one look each, already soft.
  const groundLight = new THREE.WebGLRenderTarget(8, 6, smooth);
  groundLight.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const glassLight = new THREE.WebGLRenderTarget(setup.roomy ? 1024 : 512, setup.roomy ? 512 : 256, smooth);
  glassLight.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const stretch = { uFrom: { value: new THREE.Vector3() }, uAcross: { value: new THREE.Vector3(1, 0, 0) }, uUp: { value: new THREE.Vector3(0, 0, 1) }, uTaps: { value: new THREE.Vector2(48, 1) } };
  const lightWork = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { ...U, ...stretch }, vertexShader: S.BAKE_VERTEX, fragmentShader: S.BAKE_FRAGMENT, depthTest: false, depthWrite: false }));
  lightWork.frustumCulled = false;
  const lightCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  let glass = { length: 7.5, height: 3.6 };
  // The garden from straight above: how high whatever stands at each place reaches (a sixteenth of it, in
  // red). Read blurred, it says how much of the sky a place sees: the shade under a crown, at a hedge's foot.
  const roof = new THREE.WebGLRenderTarget(512, 512, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  const roofCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 31);

  // The lamps' light (see LAMP_FRAGMENT): worked out the first time the lamps are lit, for the ground and for
  // a box of air over the garden cut into levels, close together near the ground and far apart high up.
  // Every surface then looks its lamplight up, however many lamps there are.
  const LAMP_BOX = { from: -1, long: 58, high: 18, levels: 28 };
  let lampAir: THREE.WebGL3DRenderTarget | null = null;
  let lampWay: THREE.WebGL3DRenderTarget | null = null;
  let lampGround: THREE.WebGLRenderTarget | null = null;
  let lampData: THREE.DataTexture | null = null;
  let blockData: THREE.DataTexture | null = null;
  let lampsStale = true;
  let lampsWorked = 0;
  let laidLamps: Laid = { lamps: [], blocks: [], near: 0, pool: [0, 0, 0, 0], jets: [] };
  const lampWork = new THREE.Mesh(
    lightWork.geometry,
    new THREE.ShaderMaterial({
      uniforms: {
        uLampData: { value: null as THREE.DataTexture | null },
        uBlockData: { value: null as THREE.DataTexture | null },
        uCounts: { value: new THREE.Vector3() },
        uFrom: { value: new THREE.Vector3() },
        uAcross: { value: new THREE.Vector3() },
        uUp: { value: new THREE.Vector3() },
        uWhat: { value: 0 },
        uGlassIs: { value: new THREE.Vector4(7.5, 3.6, 0, 0) },
        uPoolIs: { value: new THREE.Vector4() },
        uJetAt: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
      },
      vertexShader: S.BAKE_VERTEX,
      fragmentShader: S.LAMP_FRAGMENT,
      depthTest: false,
      depthWrite: false,
    }),
  );
  lampWork.frustumCulled = false;
  const glints = { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 0, 0)) };

  // What a mirror indoors shows of the garden: a picture of all of it, taken six ways from just outside the
  // glass, on the axis, at the height of an eye. It is taken again when the season or the light has turned;
  // what moves from one moment to the next (birds, falling leaves, the fountains' spray) is left out of it.
  // On a large screen each of the six is a thousand dots a side, on a phone half that. Whoever looks the
  // garden up in it is told which (`seenAt.w`: 1 for 512 dots, 2 for 1,024).
  const seenSide = setup.roomy ? 1024 : 512;
  const seenPicture = new THREE.WebGLCubeRenderTarget(seenSide, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace });
  const seenCamera = new THREE.CubeCamera(0.3, 480, seenPicture);
  for (const taking of [shadeCamera, lightCamera, roofCamera, seenCamera]) taking.layers.enableAll();
  let seenStale = true;
  let seenHalf = false; // taken once half-way through a turn of the season, and again at its end
  let seenTaken = 0;
  setup.inside.sunWay.value = U.uSunWay.value;

  // ---------------------------------------------------------------- pictures

  const loader = new THREE.TextureLoader();
  const sharp = Math.min(16, renderer.capabilities.getMaxAnisotropy());
  const held: THREE.Texture[] = []; // every picture, to let go of at the end
  let waiting = 0;
  let resolveReady: () => void;
  const ready = new Promise<void>((resolve) => {
    resolveReady = resolve;
  });
  const arrived = () => {
    waiting -= 1;
    setup.onChange?.();
    if (waiting <= 0) resolveReady();
  };
  function picture(name: string, { colour = true, repeat = true, aniso = 4 }: { colour?: boolean; repeat?: boolean; aniso?: number } = {}) {
    waiting += 1;
    const made = loader.load(new URL(`${name}.webp`, setup.base).href, arrived, undefined, arrived);
    if (colour) made.colorSpace = THREE.SRGBColorSpace;
    if (repeat) made.wrapS = made.wrapT = THREE.RepeatWrapping;
    made.anisotropy = Math.min(aniso, sharp);
    held.push(made);
    return made;
  }
  const P = {
    gravel: picture("gravel-c", { aniso: 16 }),
    gravelN: picture("gravel-n", { colour: false, aniso: 8 }),
    lawn: picture("lawn-c", { aniso: 16 }),
    lawnN: picture("lawn-n", { colour: false, aniso: 8 }),
    bark: picture("bark-c"),
    barkN: picture("bark-n", { colour: false }),
    stone: picture("stone-c", { aniso: 16 }),
    litter: picture("litter"),
    hedge: picture("hedge-c"),
    hedgeN: picture("hedge-n", { colour: false }),
    yewFace: picture("yewface-c"),
    yewFaceN: picture("yewface-n", { colour: false }),
    lime: picture("lime-c", { repeat: false }),
    limeN: picture("lime-n", { colour: false, repeat: false }),
    maple: picture("maple-c", { repeat: false }),
    mapleN: picture("maple-n", { colour: false, repeat: false }),
    mapleTurned: picture("maple-autumn-c", { repeat: false }),
    beech: picture("beech-c", { repeat: false }),
    beechN: picture("beech-n", { colour: false, repeat: false }),
    yew: picture("yew-c", { repeat: false }),
    yewN: picture("yew-n", { colour: false, repeat: false }),
    blossom: picture("blossom-c", { repeat: false }),
    twigs: picture("twigs-c", { repeat: false }),
    grass: picture("grass-c", { repeat: false }),
    flowers: picture("flowers-c", { repeat: false }),
    ripple: picture("water-n", { colour: false }),
  };

  // A sky is a large picture: it is fetched when its season or its light is first asked for, and the
  // garden only turns to it once it is here.
  const skies = new Map<SkyName, THREE.Texture>();
  function skyOf(name: SkyName) {
    if (!skies.has(name)) {
      const made = loader.load(new URL(`sky-${name}.webp`, setup.base).href, () => {
        made.userData.here = true;
        const then = made.userData.then;
        made.userData.then = null;
        then?.();
        setup.onChange?.();
      }, undefined, () => {
        // A sky that will not come is left dark; the garden still opens.
        made.userData.here = true;
        const then = made.userData.then;
        made.userData.then = null;
        then?.();
      });
      made.colorSpace = THREE.SRGBColorSpace;
      made.generateMipmaps = false;
      made.minFilter = THREE.LinearFilter;
      made.wrapS = made.wrapT = THREE.ClampToEdgeWrapping;
      skies.set(name, made);
    }
    return skies.get(name)!;
  }

  // ---------------------------------------------------------------- materials

  const casters: Built[] = []; // what throws a shadow
  function material(vertex: string, fragment: string, uniforms: Record<string, THREE.IUniform> = {}, { defines = {}, side = THREE.FrontSide, leaves = false, casts = true, depthsFirst = false }: { defines?: Record<string, unknown>; side?: THREE.Side; leaves?: boolean; casts?: boolean; depthsFirst?: boolean } = {}) {
    const lines = fragment.replace("//GLASS", glassPars);
    const made = new THREE.ShaderMaterial({ uniforms: { ...U, ...glassNumbers, ...uniforms }, vertexShader: vertex, fragmentShader: lines, defines: depthsFirst ? { ...defines, DEPTHS_FIRST: 1 } : defines, side });
    if (leaves) made.alphaToCoverage = !depthsFirst;
    if (depthsFirst) {
      // A crown is leaf behind leaf, eight deep. Drawn once for their depths alone, which is cheap, and then
      // for their colours only where a leaf is the nearest thing, each pixel is worked out once, not eight times.
      const first = new THREE.ShaderMaterial({ uniforms: made.uniforms, vertexShader: vertex, fragmentShader: lines, defines: { ...defines, DEPTH_ONLY: 1 }, side });
      first.alphaToCoverage = true;
      first.colorWrite = false;
      made.userData.first = first;
      // The colours go only where the depths were written: where this very leaf is the nearest.
      made.depthWrite = false;
      made.depthFunc = THREE.EqualDepth;
    }
    if (casts) {
      made.userData.depth = new THREE.ShaderMaterial({ uniforms: made.uniforms, vertexShader: vertex, fragmentShader: lines, defines: { ...defines, DEPTH_ONLY: 1 }, side: THREE.DoubleSide });
    }
    return made;
  }
  const v4 = (x: number, y: number, z: number, w: number) => ({ value: new THREE.Vector4(x, y, z, w) });
  const tint = (r: number, g: number, b: number) => ({ value: new THREE.Color(r, g, b) });
  // `patchy` is how unevenly a ground is coloured over metres: a lawn a good deal, laid stone hardly.
  const ground = (map: THREE.Texture, normalMap: THREE.Texture, lay: Quad, colour: Triple, patchy = 0.55, defines: Record<string, unknown> = {}) =>
    material(S.SOLID_VERTEX, S.GROUND_FRAGMENT, { uMap: { value: map }, uNormalMap: { value: normalMap }, uLitter: { value: P.litter }, uPatch: { value: P.lawn }, uPatchy: { value: patchy }, uLay: v4(...lay), uTint: tint(...colour) }, { casts: false, defines });
  const M: Record<string, THREE.ShaderMaterial> = {
    sky: material(S.SKY_VERTEX, S.SKY_FRAGMENT, {}, { side: THREE.BackSide, casts: false }),
    lawn: ground(P.lawn, P.lawnN, [2.1, 1, 1, 0.05], [0.68, 0.6, 1.25]),
    meadow: ground(P.lawn, P.lawnN, [3.7, 0, 0, 0.04], [0.86, 0.6, 1.5], 0.8),
    gravel: ground(P.gravel, P.gravelN, [1.5, 0, 1, 0.06], [0.74, 0.72, 0.68], 0.35),
    soil: ground(P.gravel, P.gravelN, [0.9, 0, 1, 0.02], [0.2, 0.15, 0.11]),
    paving: ground(P.stone, P.gravelN, [1.9, 0, 0, 0.2], [0.8, 0.81, 0.82], 0.1, { SLABS: 1 }),
    stone: material(S.SOLID_VERTEX, S.STONE_FRAGMENT, { uMap: { value: P.stone }, uNormalMap: { value: P.gravelN }, uLay: v4(0.5, 0.04, 1, 0.12), uTint: tint(0.72, 0.7, 0.66) }),
    dark: material(S.SOLID_VERTEX, S.STONE_FRAGMENT, { uMap: { value: P.stone }, uNormalMap: { value: P.gravelN }, uLay: v4(0.5, 0, 1, 0.3), uTint: tint(0.11, 0.085, 0.06) }),
    bark: material(S.SOLID_VERTEX, S.STONE_FRAGMENT, { uMap: { value: P.bark }, uNormalMap: { value: P.barkN }, uLay: v4(1, 0.9, 1, 0.03), uTint: tint(0.62, 0.56, 0.5) }, { defines: { SWAYS: 1 } }),
    hills: material(S.SOLID_VERTEX, S.HILL_FRAGMENT, { uMap: { value: P.yewFace }, uPatch: { value: P.lawn } }, { casts: false }),
    beechHedge: material(S.SOLID_VERTEX, S.HEDGE_FRAGMENT, { uMap: { value: P.hedge }, uNormalMap: { value: P.hedgeN }, uLay: v4(1.15, 1, 0, 0.1), uTint: tint(0.64, 0.74, 0.54) }, { defines: { SHIMMERS: 1 } }),
    boxHedge: material(S.SOLID_VERTEX, S.HEDGE_FRAGMENT, { uMap: { value: P.hedge }, uNormalMap: { value: P.hedgeN }, uLay: v4(0.55, 0, 0, 0.14), uTint: tint(0.5, 0.66, 0.42) }),
    yewHedge: material(S.SOLID_VERTEX, S.HEDGE_FRAGMENT, { uMap: { value: P.yewFace }, uNormalMap: { value: P.yewFaceN }, uLay: v4(1.25, 0, 0, 0.06), uTint: tint(0.43, 0.57, 0.45) }),
    water: material(S.SOLID_VERTEX, S.WATER_FRAGMENT, { uRipple: { value: P.ripple }, uMirror: mirrorPicture, uMirrorIs: mirrorIs, uJets: jets, uGlints: glints, uGlintLight: tint(6, 4.6, 3) }, { casts: false }),
    lens: material(S.SOLID_VERTEX, S.LENS_FRAGMENT, { uTint: tint(9, 7.2, 4.9) }, { casts: false }),
    metal: material(S.SOLID_VERTEX, S.METAL_FRAGMENT, { uTint: tint(0.92, 0.62, 0.36), uGroundSeen: tint(0.16, 0.19, 0.1) }),
  };
  M.sky.depthWrite = false;
  // The leaves: one material to a kind of tree. `kind` is: loses its leaves, is the bare twig, blossoms, flutter.
  const leafy = (map: THREE.Texture, normalMap: THREE.Texture | null, kind: Quad, leaf: Quad, colour: Triple, gold: Triple, rust: Triple, more: { turned?: THREE.Texture; bloom?: THREE.Texture } = {}) =>
    material(
      S.CARD_VERTEX,
      S.CARD_FRAGMENT,
      { uMap: { value: map }, uNormalMap: { value: normalMap }, uMapTurned: { value: more.turned ?? null }, uMapBloom: { value: more.bloom ?? null }, uKind: v4(...kind), uCells: { value: new THREE.Vector2(2, 2) }, uLeaf: v4(...leaf), uTint: tint(...colour), uGold: tint(...gold), uRust: tint(...rust) },
      { side: THREE.DoubleSide, leaves: true, depthsFirst: true },
    );
  Object.assign(M, {
    lime: leafy(P.lime, P.limeN, [1, 0, 0, 1], [0, 1, 0.85, 0.2], [0.6, 0.7, 0.56], [0.95, 0.7, 0.1], [0.72, 0.42, 0.08]),
    maple: leafy(P.maple, P.mapleN, [1, 0, 0, 1], [1, 1, 0.9, 0.18], [0.56, 0.68, 0.5], [0.9, 0.3, 0.08], [0.7, 0.12, 0.05], { turned: P.mapleTurned }),
    cherry: leafy(P.lime, P.limeN, [1, 0, 1, 1], [0, 1, 0.9, 0.2], [0.58, 0.68, 0.5], [0.95, 0.42, 0.1], [0.75, 0.16, 0.06], { bloom: P.blossom }),
    far: leafy(P.lime, P.limeN, [1, 0, 0, 0.6], [0, 0, 0.7, 0.08], [0.52, 0.62, 0.52], [0.9, 0.62, 0.12], [0.66, 0.34, 0.08]),
    twigs: leafy(P.twigs, null, [0, 1, 0, 0.5], [0, 0, 0, 0.02], [1, 1, 1], [1, 1, 1], [1, 1, 1]),
    beechFuzz: leafy(P.beech, P.beechN, [0, 0, 0, 0.5], [0, 1, 0.5, 0.14], [0.66, 0.78, 0.56], [0.52, 0.25, 0.08], [0.42, 0.18, 0.06]),
    boxFuzz: leafy(P.beech, P.beechN, [0, 0, 0, 0.3], [0, 1, 0.4, 0.18], [0.5, 0.68, 0.42], [1, 1, 1], [1, 1, 1]),
    yewFuzz: leafy(P.yew, P.yewN, [0, 0, 0, 0.35], [0, 1, 0.35, 0.08], [0.45, 0.59, 0.46], [1, 1, 1], [1, 1, 1]),
  });
  // A beech hedge turns copper in autumn and keeps its leaves: its sprays turn with it.
  M.beechFuzz.uniforms.uKind.value.x = 0;
  M.beechFuzz.userData.copper = true;
  const tufty = (map: THREE.Texture, cells: Pair, show: THREE.IUniform<THREE.Vector4>, leaf: Quad, colour: Triple) =>
    material(S.TUFT_VERTEX, S.TUFT_FRAGMENT, { uMap: { value: map }, uCells: { value: new THREE.Vector2(...cells) }, uShow: show, uLeaf: v4(...leaf), uTint: tint(...colour) }, { side: THREE.DoubleSide, leaves: true });
  M.grass = tufty(P.grass, [2, 1], v4(1, 1, 1, 1), [1, 0, 0.7, 0.12], [0.8, 0.95, 0.66]);
  M.flowers = tufty(P.flowers, [2, 2], flowersNow, [0, 0, 0.5, 0.08], [1, 1, 1]);

  const falling = (colour: Triple, colour2: Triple, roundness: number, defines: Record<string, unknown> = {}) => {
    const made = material(S.FALL_VERTEX, S.FALL_FRAGMENT, { uFalls: v4(0, 1, 1, 0.012), uTint: tint(...colour), uTint2: tint(...colour2), uRoundness: { value: roundness } }, { side: THREE.DoubleSide, leaves: true, casts: false, defines });
    return made;
  };
  M.petals = falling([0.95, 0.78, 0.82], [0.98, 0.9, 0.9], 0.75);
  M.leaves = falling([0.8, 0.42, 0.08], [0.62, 0.16, 0.05], 0);
  M.flakes = falling([0.95, 0.96, 1], [0.9, 0.93, 1], 1, { FACES_EYE: 1 });
  M.flakes.uniforms.uFalls.value.set(0, 1.4, 0.6, -5);
  M.spray = material(S.SPRAY_VERTEX, S.SPRAY_FRAGMENT, {}, { casts: false });
  M.spray.transparent = true;
  M.spray.depthWrite = false;
  M.spray.blending = THREE.CustomBlending;
  M.spray.blendSrc = THREE.OneFactor;
  M.spray.blendDst = THREE.OneMinusSrcAlphaFactor;
  M.bird = material(S.BIRD_VERTEX, S.BIRD_FRAGMENT, {}, { side: THREE.DoubleSide, casts: false, defines: SONGBIRD.defines });
  M.swallow = material(S.BIRD_VERTEX, S.BIRD_FRAGMENT, {}, { side: THREE.DoubleSide, casts: false, defines: SWALLOW.defines });
  // A bird's own shadow darkens what is already drawn beneath it.
  M.birdShade = material(S.BLOB_VERTEX, S.BLOB_FRAGMENT, {}, { casts: false });
  M.birdShade.transparent = true;
  M.birdShade.depthWrite = false;
  M.birdShade.blending = THREE.CustomBlending;
  M.birdShade.blendSrc = THREE.ZeroFactor;
  M.birdShade.blendDst = THREE.SrcColorFactor;
  M.birdShade.polygonOffset = true;
  M.birdShade.polygonOffsetFactor = -2;
  M.birdShade.polygonOffsetUnits = -4;
  M.flutter = material(S.FLUTTER_VERTEX, S.FLUTTER_FRAGMENT, { uFlutter: v4(1, 0.075, 0, 0) }, { side: THREE.DoubleSide, leaves: true, casts: false });
  const glowing = (size: number, wanders: number, colour: Triple) => {
    const made = material(S.GLOW_VERTEX, S.GLOW_FRAGMENT, { uGlowIs: v4(size, wanders, 0, 0), uTint: tint(...colour) }, { casts: false });
    made.transparent = true;
    made.depthWrite = false;
    made.blending = THREE.CustomBlending;
    made.blendSrc = THREE.OneFactor;
    made.blendDst = THREE.OneFactor;
    return made;
  };
  M.halo = material(S.HALO_VERTEX, S.HALO_FRAGMENT, { uTint: tint(1, 0.8, 0.55) }, { casts: false });
  M.halo.transparent = true;
  M.halo.depthWrite = false;
  M.halo.blending = THREE.CustomBlending;
  M.halo.blendSrc = THREE.OneFactor;
  M.halo.blendDst = THREE.OneFactor;
  M.fireflies = glowing(0.1, 1, [0.75, 1, 0.3]);
  for (const [name, made] of Object.entries(M)) made.name = name;

  // ---------------------------------------------------------------- shapes

  let built: Built[] = []; // what the garden is made of just now
  // What is drawn first hides what is drawn after it, and what is hidden costs nothing: so the near and the
  // cheap go first (the terrace, the gravel, the hedges), the far and the wide last (the meadow beyond the
  // hedges, the hills, the sky), each of those worked out only where it still shows.
  // The house is the room's to draw. Out here it only throws its shadow and takes some of the sky from the
  // terrace at its foot: a shape that is in the sun's picture and in no other.
  const houseMat = new THREE.MeshBasicMaterial({ visible: false });
  houseMat.userData.depth = M.stone.userData.depth;
  const ORDER: Record<string, number> = { paving: 0.6, stone: 0.6, dark: 0.6, metal: 0.6, gravel: 0.7, soil: 0.7, lawn: 0.7, water: 0.7, boxHedge: 0.8, yewHedge: 0.8, beechHedge: 0.8, bark: 0.8, meadow: 2, hills: 3 };
  function add(geometry: THREE.BufferGeometry, mat: THREE.Material, { casts = true, order = 1, part = null }: { casts?: boolean; order?: number; part?: PartName | null } = {}) {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.frustumCulled = false;
    if (part) mesh.layers.set(PARTS[part]);
    mesh.renderOrder = order !== 1 ? order : (ORDER[mat.name] ?? 1);
    group.add(mesh);
    built.push(mesh);
    if (casts && mat.userData.depth) casters.push(mesh);
    return mesh;
  }
  const flat = (x0: number, x1: number, z0: number, z1: number, y: number, mat: THREE.Material) => {
    const made = new THREE.PlaneGeometry(x1 - x0, z1 - z0);
    made.rotateX(-Math.PI / 2);
    made.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
    return add(made, mat, { casts: false });
  };

  // The cards that leaves, tufts and lights are drawn on (`garden-layout.ts`).
  const shapes = cardShapes();

  const local = new THREE.Matrix4();
  const vx = new THREE.Vector3();
  const vy = new THREE.Vector3();
  const vz = new THREE.Vector3();
  const toHouse = new THREE.Vector3();
  // Many cards drawn as one. Each of `list` is { p, d, s, cell, c (its chance), flex, out, crown }.
  // `faces` is a place the cards turn their broad side to, more or less: a clump of leaf is never seen
  // edge-on from the house, where it would show as a line.
  function cards(base: THREE.BufferGeometry, mat: THREE.ShaderMaterial, list: Card[], rand: () => number, { casts = true, thins = true, faces = null, kind = null, blooms = false, part = null, whole = false }: CardsHow = {}) {
    if (list.length === 0) return null;
    if (around > 0 && !part && !whole) {
      // Round a house each part gets cards of its own.
      for (const name of ["east", "round"] as const) {
        cards(base, mat, list.filter((card) => partAt(card.p[0]) === name), rand, { casts, thins, faces, kind, blooms, part: name });
      }
      return null;
    }
    // In no order, so that drawing only the first so many of them thins the whole evenly.
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(rand() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    const geometry = base.clone();
    const mesh = new THREE.InstancedMesh(geometry, mat, list.length);
    const info = new Float32Array(list.length * 4);
    const crown = new Float32Array(list.length * 4);
    const clump = new Float32Array(list.length * 4);
    list.forEach((card, n) => {
      vy.set(card.d[0], card.d[1], card.d[2]).normalize();
      let roll = (card.roll ?? rand()) * Math.PI * 2;
      vx.set(0, 1, 0);
      if (Math.abs(vy.y) > 0.92) vx.set(1, 0, 0);
      if (faces) {
        // Its stalk leans out of the line of sight, and its face turns to the house, give or take.
        toHouse.set(faces[0] - card.p[0], faces[1] - card.p[1], faces[2] - card.p[2]).normalize();
        vy.addScaledVector(toHouse, -0.6 * vy.dot(toHouse)).normalize();
        vz.copy(toHouse).addScaledVector(vy, -toHouse.dot(vy)).normalize();
        vx.crossVectors(vy, vz).normalize();
        roll = (rand() - 0.5) * 1.5;
      } else {
        vx.cross(vy).normalize();
        vz.crossVectors(vx, vy);
      }
      // Turned about its own stalk by as much as chance has it.
      const c = Math.cos(roll);
      const s = Math.sin(roll);
      const ax = vx.clone().multiplyScalar(c).addScaledVector(vz, s);
      const az = vz.clone().multiplyScalar(c).addScaledVector(vx, -s);
      local.makeBasis(ax.multiplyScalar(card.s), vy.clone().multiplyScalar(card.h ?? card.s), az.multiplyScalar(card.s));
      local.setPosition(card.p[0], card.p[1], card.p[2]);
      mesh.setMatrixAt(n, local);
      info.set([card.cell ?? Math.floor(rand() * 4), card.c ?? rand(), card.flex ?? 1, card.out ?? 1], n * 4);
      crown.set(card.crown ?? [card.p[0], card.p[1] - 1, card.p[2], 0], n * 4);
      clump.set(card.clump ?? card.crown ?? [card.p[0], card.p[1] - 1, card.p[2], 0], n * 4);
    });
    geometry.setAttribute("aClump", new THREE.InstancedBufferAttribute(clump, 4));
    geometry.setAttribute("aInfo", new THREE.InstancedBufferAttribute(info, 4));
    geometry.setAttribute("aCrown", new THREE.InstancedBufferAttribute(crown, 4));
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    if (part) mesh.layers.set(PARTS[part]);
    if (kind) mesh.userData.kind = kind;
    if (blooms) mesh.userData.blooms = true;
    mesh.userData.full = list.length;
    mesh.userData.thins = thins;
    group.add(mesh);
    built.push(mesh);
    if (casts) casters.push(mesh);
    if (mat.userData.first) {
      const first = new THREE.InstancedMesh(geometry, mat.userData.first, list.length);
      first.instanceMatrix = mesh.instanceMatrix;
      first.frustumCulled = false;
      if (part) first.layers.set(PARTS[part]);
      first.renderOrder = 0.5;
      group.add(first);
      built.push(first);
      mesh.userData.first = first;
    }
    return mesh;
  }

  // ---------------------------------------------------------------- the garden itself

  const perches: Perch[] = []; // where a bird may land: on the ground or not, how far it may wander there, and what the place is
  const roofs: Crown[] = []; // the crowns of the trees, which a swallow flies round
  let birds: Birds | null = null;

  function clear() {
    for (const mesh of built) {
      group.remove(mesh);
      mesh.geometry.dispose();
    }
    built = [];
    casters.length = 0;
    perches.length = 0;
    roofs.length = 0;
    birds = null;
  }

  // Where the fountains fall and the lamps stand, in the garden's own metres.
  let jetAt: Quad[] = [];
  let laidFor: string | number | null = null;

  // Stands the garden somewhere: its middle on the floor, at the middle of the glass.
  function place(origin: { x: number; y: number; z: number }) {
    group.position.set(origin.x, origin.y, origin.z);
    U.uOrigin.value.set(origin.x, origin.y, origin.z);
    jetAt.forEach(([x, z, , strength], k) => jets.value[k].set(x + origin.x, z + origin.z, strength, 0));
    fitShadows();
    seenStale = true;
  }

  /**
   * Lays the garden out before a stretch of the house's east wall so long (along z) and so high, its middle
   * at `origin`: the wall of the rooms that have glass. `house` is the house behind it, where a room looks
   * out of it on other sides too (a corner window, `GardenHouse`). The garden's grounds then go round the
   * ends of the house that have one, and its west: a terrace, lawns, a bed, hedges and trees.
   */
  function layout(origin: { x: number; y: number; z: number }, length: number, height: number, house: GardenHouse | null = null) {
    glass = { length, height };
    // The same garden stands before any wall of about this length: it is only moved.
    const wanted = halvesFor(length, house);
    const key = house ? `${wanted.north}/${wanted.south}/${house.wide.toFixed(2)}/${house.north.toFixed(2)}/${house.south.toFixed(2)}/${house.ends.north ? "n" : ""}${house.ends.south ? "s" : ""}/${length.toFixed(2)}` : `${wanted.north}`;
    if (laidFor === key) {
      lampsStale = true;
      place(origin);
      return;
    }
    laidFor = key;
    clear();
    halves = wanted;
    // The grounds round the house reach so far west of the glass (`GROUNDS` beyond its west wall).
    around = house ? house.wide + GROUNDS : 0;
    U.uLaid.value.set(halves.south, GARDEN_DEEP, halves.north, 0);
    // What is planted and built, and where, is in `garden-layout.ts`.
    const made = layGarden({ M, houseMat, add, flat, cards, partAt, glints, perches, roofs, shapes }, { length, height, house, halves, around });
    jetAt = made.jetAt;
    laidLamps = made.laid;
    lampsStale = true;
    birds = made.birds;
    for (const mesh of birds.meshes) {
      group.add(mesh);
      built.push(mesh);
    }
    settled = false;

    place(origin);
    applyDetail();
    apply(now, 1);
  }

  // ---------------------------------------------------------------- birds

  // What they look like and how they live is in `garden-birds.ts`. Here: how many the season and the hour leave in the
  // garden. The first time it is asked, those who are away are simply not there; after that they fly off and back.
  let settled = false;
  function moveBirds(dt: number, share: number) {
    if (!birds) return;
    if (!settled) {
      birds.settle(share);
      settled = true;
    }
    birds.move(dt, share, U.uSunWay.value);
  }

  // ---------------------------------------------------------------- light, seasons, time

  // Where the garden's light and its year stand, and where they are going.
  let now: State = { light: lightOf(season, mood), year: { ...YEAR[season] } };
  let fade: Fade | null = null;
  let skyFrom = now.light.sky;
  const numbers = <T extends number[]>(a: T, b: T, t: number) => a.map((v, k) => lerp(v, b[k], t)) as T;
  function mixed(from: State, to: State, t: number): State {
    const light = { sky: to.light.sky, gain: to.light.gain } as Light;
    for (const key of ["sun", "skyLight", "insideSky", "lamps", "hazeColour", "ground", "over"] as const) light[key] = numbers(from.light[key], to.light[key], t);
    light.lit = lerp(from.light.lit, to.light.lit, t);
    light.haze = lerp(from.light.haze, to.light.haze, t);
    light.cloud = lerp(from.light.cloud, to.light.cloud, t);
    light.cover = lerp(from.light.cover, to.light.cover, t);
    light.veil = lerp(from.light.veil, to.light.veil, t);
    light.sunHigh = lerp(from.light.sunHigh, to.light.sunHigh, t);
    light.inside = { sun: lerp(from.light.inside.sun, to.light.inside.sun, t), sky: lerp(from.light.inside.sky, to.light.inside.sky, t) };
    const year = {} as Year;
    for (const key of ["leaf", "turn", "snow", "fresh", "blossom", "dry", "ice", "litter", "petals", "leaves", "flakes", "wind", "birds", "flutter"] as const) year[key] = lerp(from.year[key], to.year[key], t);
    year.flowers = numbers(from.year.flowers, to.year.flowers, t);
    return { light, year };
  }
  const sunWay = (high: number): Triple => {
    const up = (high * Math.PI) / 180;
    return [Math.cos(up) * Math.cos(SUN_ROUND), Math.sin(up), Math.cos(up) * Math.sin(SUN_ROUND)];
  };
  let ownSun: Triple | null = null; // where another look has the sun by day
  function apply(state: State, skyShare: number) {
    const { light, year } = state;
    U.uSunWay.value.set(...(ownSun && mood === "daylight" ? ownSun : sunWay(light.sunHigh)));
    U.uSunLight.value.setRGB(...light.sun);
    U.uSkyLight.value.setRGB(...light.skyLight);
    U.uGroundLight.value.setRGB(...light.ground);
    U.uHaze.value.set(...light.hazeColour, light.haze);
    U.uLampLight.value.setRGB(light.lit, light.lit, light.lit);
    U.uCloud.value.x = light.cloud;
    // What the ground throws back: stone a warm grey, lawn its green (fresher in spring, strewn with leaves
    // in autumn), and both nearly everything under snow.
    const white = [0.8, 0.84, 0.9];
    U.uBounceStone.value.setRGB(...([0.42, 0.4, 0.36].map((v, k) => lerp(v, white[k], year.snow)) as Triple));
    U.uBounceLawn.value.setRGB(...([0.1 + 0.05 * year.litter, 0.17 + 0.03 * year.fresh - 0.04 * year.litter, 0.05].map((v, k) => lerp(v, white[k], year.snow)) as Triple));
    U.uYear.value.set(year.leaf, year.turn, year.snow, year.fresh);
    U.uYear2.value.set(year.blossom, year.dry, year.ice, year.litter);
    U.uWind.value.z = year.wind;
    flowersNow.value.set(...year.flowers);
    const a = skyOf(skyFrom);
    const b = skyOf(light.sky);
    U.uSkyA.value = a;
    U.uSkyB.value = b;
    U.uSkyMix.value.set(skyFrom === light.sky ? 0 : skyShare, SKIES[skyFrom].gain, SKIES[light.sky].gain);
    M.petals.uniforms.uFalls.value.x = year.petals;
    M.leaves.uniforms.uFalls.value.x = year.leaves;
    M.flakes.uniforms.uFalls.value.x = year.flakes;
    const night = clamp((light.lamps[0] - 0.2) / 1.2, 0, 1);
    M.fireflies.uniforms.uGlowIs.value.z = clamp((light.lamps[0] - 1.6) / 0.25, 0, 1) * (1 - year.snow) * (1 - year.fresh) * clamp(1 - year.turn, 0, 1) * 1.6;
    // Butterflies fly by day.
    M.flutter.uniforms.uFlutter.value.x = year.flutter * (1 - night);
    for (const mesh of built) {
      // Leaves that have all fallen, and twigs that are all in leaf, are not drawn at all.
      if (mesh.userData.kind === "leaf") mesh.visible = year.leaf > 0.001 || (mesh.userData.blooms && year.blossom > 0.001);
      if (mesh.userData.kind === "twigs") mesh.visible = year.leaf < 0.999;
      if (mesh.userData.kind === "petals") mesh.visible = year.petals > 0.001;
      if (mesh.userData.kind === "leaves") mesh.visible = year.leaves > 0.001;
      if (mesh.userData.kind === "flakes") mesh.visible = year.flakes > 0.001;
      if (mesh.userData.kind === "lamps") mesh.visible = night > 0.001;
      if (mesh.userData.kind === "fireflies") mesh.visible = M.fireflies.uniforms.uGlowIs.value.z > 0.001;
      if (mesh.userData.kind === "flutter") mesh.visible = M.flutter.uniforms.uFlutter.value.x > 0.001;
    }
    // What the garden gives the room: the sun through the glass, and the sky's light.
    const inside = setup.inside;
    insideSun = light.sun.map((v) => v * light.inside.sun);
    inside.sunLight.value.setRGB(...(insideSun.map((v) => v * cloudOver()) as Triple));
    inside.skyLight.value.setRGB(...(light.insideSky.map((v) => v * 0.9 * light.inside.sky) as Triple));
    inside.groundLight.value.setRGB(...(light.ground.map((v, k) => (v + light.sun[k] * [0.12, 0.14, 0.08][k] * (1 + year.snow * 2)) * light.inside.sky) as Triple));
    inside.seenHigh.value.setRGB(...(light.hazeColour.map((v, k) => lerp(v, light.skyLight[k] * 2, 0.3)) as Triple));
    inside.seenLow.value.setRGB(...(light.ground.map((v, k) => v * 0.9 + light.sun[k] * [0.07, 0.1, 0.04][k] * (1 + year.snow * 4)) as Triple));
    inside.veil.value = light.veil;
    inside.over?.value.setRGB(...light.over);
    if (inside.cover) inside.cover.value = light.cover;
    birdShare = year.birds * (1 - clamp(light.lamps[0] / 1.2, 0, 1));
  }
  let birdShare = 1;
  let insideSun = [0, 0, 0];
  // How much of the sun reaches the window wall just now: the same clouds as the garden's own (gCloud).
  function cloudOver() {
    const amount = U.uCloud.value.x;
    if (amount < 0.001) return 1;
    const wind = U.uWind.value;
    return cloudPass(U.uOrigin.value.x * 0.011 - wind.x * clock * 0.085, U.uOrigin.value.z * 0.011 - wind.y * clock * 0.085, clock, amount);
  }

  function change(instant: boolean) {
    const to = { light: lightOf(season, mood), year: { ...YEAR[season] } };
    const sky = skyOf(to.light.sky);
    if (!sky.userData.here) {
      // Its sky is still on the way: the garden turns when it has come.
      sky.userData.then = () => change(instant);
      return;
    }
    seenHalf = false;
    if (instant) {
      now = to;
      fade = null;
      skyFrom = to.light.sky;
      apply(now, 1);
      seenStale = true;
    } else {
      // The sky that shows now stays under the one that comes: a fade that is cut short starts from what is seen.
      if (fade && fade.t > 0.5) skyFrom = fade.to.light.sky;
      fade = { from: now, to, t: 0, long: 3.2 };
    }
    setup.onChange?.();
  }

  /** Moves the garden on to `at` (milliseconds). True while something in it moves. */
  function update(at: number, most = 0.1) {
    const before = lastNow || at;
    const dt = lastNow ? clamp((at - lastNow) / 1000, 0, most) : 0;
    lastNow = at;
    if (!paused) clock += dt;
    U.uTime.value = clock;
    if (setup.inside.time) setup.inside.time.value = clock;
    if (setup.inside.wind) setup.inside.wind.value.copy(U.uWind.value);
    if (fade) {
      // A turn of the season takes its three seconds even where frames come slowly.
      fade.t = Math.min(1, fade.t + clamp((at - before) / 1000, 0, 0.5) / fade.long);
      now = mixed(fade.from, fade.to, ease(fade.t));
      apply(now, ease(fade.t));
      if (fade.t >= 0.5 && !seenHalf) {
        seenHalf = true;
        seenStale = true;
      }
      if (fade.t >= 1) {
        skyFrom = fade.to.light.sky;
        now = fade.to;
        fade = null;
        apply(now, 1);
        seenStale = true;
      }
      fitShadows();
    }
    if (seenStale && laidFor !== null) takeSeen();
    if (!paused) moveBirds(Math.min(dt, 0.1), birdShare); // birds never take a longer step than a slow frame's
    // A cloud over the sun dims the patches it lays on the room's floor too.
    setup.inside.sunLight.value.setRGB(...(insideSun.map((v) => v * cloudOver()) as Triple));
    frames += 1;
    return !paused || fade !== null;
  }

  // ---------------------------------------------------------------- shadows

  const corner = new THREE.Vector3();
  function fitShadows() {
    const way = U.uSunWay.value;
    const o = U.uOrigin.value;
    const middle = new THREE.Vector3(o.x + 22, o.y + 3, o.z);
    shadeCamera.position.copy(middle).addScaledVector(way, 90);
    shadeCamera.up.set(0, 1, 0);
    shadeCamera.lookAt(middle);
    shadeCamera.updateMatrixWorld();
    const seenFrom = shadeCamera.matrixWorldInverse.copy(shadeCamera.matrixWorld).invert();
    const low = new THREE.Vector3(Infinity, Infinity, Infinity);
    const high = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
    for (const x of [around ? -around - 6 : -6, 50]) {
      for (const y of [-0.5, 16]) {
        for (const z of [-halves.north - 9, halves.south + 9]) {
          corner.set(o.x + x, o.y + y, o.z + z).applyMatrix4(seenFrom);
          low.min(corner);
          high.max(corner);
        }
      }
    }
    shadeCamera.left = low.x;
    shadeCamera.right = high.x;
    shadeCamera.bottom = low.y;
    shadeCamera.top = high.y;
    shadeCamera.near = Math.max(1, -high.z - 2);
    shadeCamera.far = -low.z + 2;
    shadeCamera.updateProjectionMatrix();
    U.uShadeAt.value.multiplyMatrices(shadeCamera.projectionMatrix, shadeCamera.matrixWorldInverse);
    U.uShadeWide.value = 0.12 / Math.max(1, high.x - low.x);
    U.uShadeScale.value.set(1 / Math.max(1, high.x - low.x), 1 / Math.max(1, high.y - low.y));
    shadeStale = true;
  }

  /**
   * Takes the pictures of the sun's shadows when the garden has changed (or `must`). Asked once a frame, before
   * the garden is drawn; most frames it has nothing to do.
   */
  function shadows(must = false) {
    if (!depthsFirstAsked && laidFor !== null) askDepthsFirst();
    if (lampsStale && laidFor !== null && U.uLampLight.value.r > 0.0005) lampsOn();
    const there = U.uShadeSize.value.y > 0.5;
    if (there && !shadeStale && !must) return;
    // While a season turns, leaves come and go: the pictures follow every few frames, worked out more roughly.
    const every = detail >= 3 ? 4 : detail === 2 ? 3 : 2;
    if (there && fade && !must && frames % every !== 0) return;
    // A picture cannot be looked at while it is being taken.
    U.uShade.value = null;
    U.uSunSeen.value = null;
    U.uSunOnGround.value = null;
    setup.inside.shade.value = null;
    depthsFrom(shadeCamera, shade);
    depthsFrom(shadeCamera, sunSeen);
    U.uShade.value = shadeDepth;
    U.uSunSeen.value = sunSeen.texture;
    U.uShadeSize.value.y = 1;
    lightOn(fade ? 12 : 48);
    shadeStale = fade !== null;
  }

  // Works out the lamps' light on the ground and in the air (see LAMP_FRAGMENT): once for a garden as it is
  // laid out, and only when its lamps are first lit.
  function lampsOn() {
    lampsStale = false;
    const { lamps, blocks, near, pool, jets: fountains } = laidLamps;
    const lampNumbers = new Float32Array(Math.max(1, lamps.length) * 16);
    lamps.forEach((lamp, k) => lampNumbers.set([...lamp.at, lamp.kind, ...lamp.aim, lamp.reach, ...lamp.colour.map((v) => v * lamp.power), lamp.edge, ...(lamp.crown ?? [0, 0, 0, 0])], k * 16));
    const blockNumbers = new Float32Array(Math.max(1, blocks.length) * 8);
    blocks.forEach((thing, k) => blockNumbers.set([...thing.low, thing.kind, ...thing.high, 0], k * 8));
    lampData?.dispose();
    blockData?.dispose();
    lampData = new THREE.DataTexture(lampNumbers, 4, Math.max(1, lamps.length), THREE.RGBAFormat, THREE.FloatType);
    blockData = new THREE.DataTexture(blockNumbers, 2, Math.max(1, blocks.length), THREE.RGBAFormat, THREE.FloatType);
    lampData.needsUpdate = true;
    blockData.needsUpdate = true;
    const wide = halves.north + halves.south + 16;
    const from = -halves.north - 8;
    const across = LAMP_BOX.long * 2;
    const deep = Math.round(wide * 2);
    if (!lampAir || !lampWay || !lampGround || lampAir.width !== across || lampAir.height !== deep) {
      lampAir?.dispose();
      lampWay?.dispose();
      lampGround?.dispose();
      const level = () => {
        const made = new THREE.WebGL3DRenderTarget(across, deep, LAMP_BOX.levels, { depthBuffer: false });
        made.texture.minFilter = THREE.LinearFilter;
        made.texture.magFilter = THREE.LinearFilter;
        made.texture.wrapS = made.texture.wrapT = made.texture.wrapR = THREE.ClampToEdgeWrapping;
        return made;
      };
      lampAir = level();
      lampWay = level();
      // The ground: four centimetres to a dot before a desktop's window wall, six on a phone.
      const fine = setup.roomy ? 1536 : 1024;
      lampGround = new THREE.WebGLRenderTarget(fine, Math.round((fine * wide) / LAMP_BOX.long), { ...smooth, depthBuffer: false });
      lampGround.texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    }
    const work = lampWork.material.uniforms;
    work.uLampData.value = lampData;
    work.uBlockData.value = blockData;
    work.uCounts.value.set(lamps.length, blocks.length, near);
    work.uGlassIs.value.set(glass.length, glass.height, 0, 0);
    work.uPoolIs.value.set(...pool);
    fountains.forEach(([x, z, strength], k) => work.uJetAt.value[k]?.set(x, z, strength, 0));
    work.uAcross.value.set(LAMP_BOX.long, 0, 0);
    work.uUp.value.set(0, 0, wide);
    // A picture cannot be looked at while it is being made.
    U.uLampAir.value = null;
    U.uLampWay.value = null;
    U.uLampGround.value = null;
    U.uLampFrom.value.w = 0;
    const target = renderer.getRenderTarget();
    work.uFrom.value.set(LAMP_BOX.from, 0.01, from);
    work.uWhat.value = 0;
    renderer.setRenderTarget(lampGround);
    renderer.render(lampWork, lightCamera);
    for (let k = 0; k < LAMP_BOX.levels; k += 1) {
      work.uFrom.value.set(LAMP_BOX.from, LAMP_BOX.high * ((k + 0.5) / LAMP_BOX.levels) ** 2, from);
      work.uWhat.value = 1;
      renderer.setRenderTarget(lampAir, k);
      renderer.render(lampWork, lightCamera);
      work.uWhat.value = 2;
      renderer.setRenderTarget(lampWay, k);
      renderer.render(lampWork, lightCamera);
    }
    renderer.setRenderTarget(target);
    U.uLampAir.value = lampAir.texture;
    U.uLampWay.value = lampWay.texture;
    U.uLampGround.value = lampGround.texture;
    U.uLampFrom.value.set(LAMP_BOX.from, 0, from, 1);
    U.uLampOver.value.set(1 / LAMP_BOX.long, 1 / LAMP_BOX.high, 1 / wide);
    lampsWorked += 1;
    seenStale = true;
  }

  // Works out the sun's light on the ground and on the glass (see BAKE_FRAGMENT), asking the sun's disc so often.
  function lightOn(taps: number) {
    const o = U.uOrigin.value;
    const way = U.uSunWay.value;
    const target = renderer.getRenderTarget();
    const x0 = o.x - (around ? around + 2.5 : 7);
    const x1 = o.x + 37;
    const z0 = o.z - halves.north - 2.5;
    const z1 = o.z + halves.south + 2.5;
    stretch.uFrom.value.set(x0, o.y + 0.02, z0);
    stretch.uAcross.value.set(x1 - x0, 0, 0);
    stretch.uUp.value.set(0, 0, z1 - z0);
    stretch.uTaps.value.set(taps, 1);
    renderer.setRenderTarget(groundLight);
    renderer.render(lightWork, lightCamera);
    // The glass: the room asks about the place a ray of sun crosses it (a hand's width out, clear of the frame).
    stretch.uFrom.value.set(o.x + way.x * 0.25, o.y + way.y * 0.25, o.z - glass.length / 2 + way.z * 0.25);
    stretch.uAcross.value.set(0, 0, glass.length);
    stretch.uUp.value.set(0, glass.height, 0);
    stretch.uTaps.value.set(taps, 0);
    renderer.setRenderTarget(glassLight);
    renderer.render(lightWork, lightCamera);
    renderer.setRenderTarget(target);
    U.uSunOnGround.value = groundLight.texture;
    U.uSunOnGroundAt.value.set(x0, z0, 1 / (x1 - x0), 1 / (z1 - z0));
    U.uSunOnGroundIs.value = 1;
    setup.inside.shade.value = glassLight.texture;
    setup.inside.shadeSize.value.y = 1;
  }

  // Draws whatever throws a shadow, and nothing else, as depths (and heights) seen from somewhere.
  function depthsFrom(eye: THREE.Camera, into: THREE.WebGLRenderTarget) {
    const hidden: Built[] = [];
    for (const mesh of built) {
      if (!casters.includes(mesh) && mesh.visible) {
        mesh.visible = false;
        hidden.push(mesh);
      }
    }
    for (const mesh of casters) {
      mesh.userData.shown = mesh.material;
      mesh.material = mesh.material.userData.depth;
    }
    const shown = group.visible;
    const flipped = U.uFlip.value;
    const cut = U.uCut.value;
    group.visible = true;
    U.uFlip.value = 1;
    U.uCut.value = 1;
    U.uWind.value.w = 1; // held still (see gSway)
    const target = renderer.getRenderTarget();
    const colour = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(into);
    renderer.clear();
    renderer.render(group, eye);
    renderer.setRenderTarget(target);
    renderer.setClearColor(colour, alpha);
    U.uWind.value.w = 0;
    U.uCut.value = cut;
    U.uFlip.value = flipped;
    group.visible = shown;
    for (const mesh of casters) mesh.material = mesh.userData.shown;
    for (const mesh of hidden) mesh.visible = true;
  }

  // Takes the picture from straight above (see `roof`): once for each state of the garden, with the room's
  // mirror picture.
  function takeRoof() {
    const o = U.uOrigin.value;
    const x0 = o.x - (around ? around + 6 : 3);
    const x1 = o.x + 49;
    const z0 = o.z - halves.north - 9;
    const z1 = o.z + halves.south + 9;
    roofCamera.position.set((x0 + x1) / 2, o.y + 30, (z0 + z1) / 2);
    roofCamera.up.set(0, 0, -1);
    roofCamera.lookAt((x0 + x1) / 2, o.y, (z0 + z1) / 2);
    roofCamera.left = -(x1 - x0) / 2;
    roofCamera.right = (x1 - x0) / 2;
    roofCamera.top = (z1 - z0) / 2;
    roofCamera.bottom = -(z1 - z0) / 2;
    roofCamera.updateProjectionMatrix();
    roofCamera.updateMatrixWorld();
    U.uRoof.value = null;
    U.uRoofIs.value = 0;
    depthsFrom(roofCamera, roof);
    U.uRoof.value = roof.texture;
    U.uRoofAt.value.set(x0, z1, x1 - x0, -(z1 - z0));
    U.uRoofIs.value = 1;
  }

  // Where the sky is hung, and the leaves' two drawings kept in step.
  function hang(eye: THREE.Vector3) {
    for (const mesh of built) {
      if (mesh.userData.sky) mesh.position.set(eye.x - group.position.x, 0, eye.z - group.position.z);
      if (mesh.userData.first) {
        mesh.userData.first.visible = mesh.visible;
        mesh.userData.first.count = mesh.count;
      }
    }
  }

  // Draws the garden by itself six ways from where `eye` stands, as a mirror indoors shows it: all of it, the
  // sun out, its leaves cut out hard, and without what moves from one moment to the next.
  function drawSeen(eye: THREE.CubeCamera) {
    const cloud = U.uCloud.value.x;
    U.uCloud.value.x = 0;
    const shown = group.visible;
    const flipped = U.uFlip.value;
    const cut = U.uCut.value;
    const hidden = built.filter((mesh) => mesh.userData.lives && mesh.visible);
    for (const mesh of hidden) mesh.visible = false;
    group.visible = true;
    U.uFlip.value = 1;
    U.uCut.value = 1;
    hang(eye.position);
    const target = renderer.getRenderTarget();
    eye.update(renderer, group);
    renderer.setRenderTarget(target);
    U.uCut.value = cut;
    U.uFlip.value = flipped;
    U.uCloud.value.x = cloud;
    group.visible = shown;
    for (const mesh of hidden) mesh.visible = true;
  }

  // Takes the picture the room's mirrors look the garden up in (see `seenPicture`).
  function takeSeen() {
    seenStale = false;
    takeRoof();
    shadows(true);
    const o = U.uOrigin.value;
    setup.inside.seen.value = null; // a picture cannot be looked at while it is being taken
    U.uOwnPicture.value = null;
    seenCamera.position.set(o.x + 0.6, o.y + 1.6, o.z);
    drawSeen(seenCamera);
    setup.inside.seen.value = seenPicture.texture;
    U.uOwnPicture.value = seenPicture.texture;
    U.uOwnPictureAt.value.set(seenCamera.position.x, seenCamera.position.y, seenCamera.position.z, seenSide / 512);
    setup.inside.seenAt.value.set(seenCamera.position.x, seenCamera.position.y, seenCamera.position.z, seenSide / 512);
    seenTaken += 1;
    setup.onPicture?.();
  }

  // Leaves are drawn for their depths and then for their colours where those depths lie (see `material`).
  // That holds only if this machine works out a leaf's place the same both times. Asked once, on the garden
  // as it stands: the leaves drawn both ways into a small picture and counted. If the colours do not arrive
  // where the depths are, leaves are drawn the plain way from then on: once, each pixel as often as it takes.
  let depthsFirstAsked = false;
  function askDepthsFirst() {
    depthsFirstAsked = true;
    const twice = built.filter((mesh): mesh is Leaves => mesh.userData.first);
    if (twice.length === 0) return;
    const plain = () => {
      for (const mesh of twice) {
        const first = mesh.userData.first;
        group.remove(first);
        built.splice(built.indexOf(first), 1);
        mesh.userData.first = null;
      }
      for (const made of new Set(twice.map((mesh) => mesh.material))) {
        delete made.defines.DEPTHS_FIRST;
        made.depthWrite = true;
        made.depthFunc = THREE.LessEqualDepth;
        made.alphaToCoverage = true;
        made.needsUpdate = true;
        made.userData.first.dispose();
        made.userData.first = null;
      }
    };
    let small: THREE.WebGLRenderTarget | null = null;
    const target = renderer.getRenderTarget();
    const was = new Map(built.map((mesh) => [mesh, mesh.visible]));
    const flipped = U.uFlip.value;
    try {
      // For trying the plain way out by hand: the page's address says so.
      if (globalThis.location?.search.includes("plain-leaves")) throw new Error("asked for");
      small = new THREE.WebGLRenderTarget(128, 128);
      const from = new THREE.PerspectiveCamera(60, 1, 0.25, 480);
      from.layers.enableAll();
      from.position.set(group.position.x - 4, 1.6, group.position.z);
      from.lookAt(group.position.x + 30, 7, group.position.z);
      from.updateMatrixWorld();
      U.uFlip.value = 1;
      const count = (both: boolean) => {
        for (const mesh of built) mesh.visible = false;
        for (const mesh of twice) {
          mesh.visible = both;
          mesh.userData.first.visible = true;
          mesh.userData.first.count = mesh.count;
          mesh.userData.first.material.colorWrite = !both;
        }
        renderer.setRenderTarget(small);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        renderer.render(group, from);
        const seen = new Uint8Array(128 * 128 * 4);
        renderer.readRenderTargetPixels(small!, 0, 0, 128, 128, seen);
        let sum = 0;
        for (let i = 3; i < seen.length; i += 4) if (seen[i] > 127) sum += 1;
        return sum;
      };
      const colour = renderer.getClearColor(new THREE.Color());
      const alpha = renderer.getClearAlpha();
      const depths = count(false);
      const colours = count(true);
      renderer.setClearColor(colour, alpha);
      for (const mesh of twice) mesh.userData.first.material.colorWrite = false;
      if (depths > 60 && colours < depths * 0.96) plain();
    } catch {
      plain();
    }
    for (const mesh of built) mesh.visible = was.get(mesh) ?? mesh.visible;
    U.uFlip.value = flipped;
    renderer.setRenderTarget(target);
    small?.dispose();
  }

  function applyDetail() {
    // Drawn with five million dots or more (a desktop screen at its sharpest), the room shows a shadow's
    // edge to the centimetre: the picture is twice as fine each way there.
    // Taken once, not once a frame, the shadow picture can be fine on any machine: only a phone on its lower
    // steps keeps it small.
    const size = setup.roomy ? (detail === 0 && drawnLarge ? 4096 : 2048) : detail >= 2 ? 1024 : 2048;
    if (shade.width !== size) {
      // The picture is made again at its new size: until it has been taken there is none to look at.
      U.uShade.value = null;
      shade.setSize(size, size);
      U.uShadeSize.value.x = 1 / size;
      U.uShadeSize.value.y = 0;
      shadeStale = true;
    }
    // The ground's light: two centimetres to a dot on a desktop, four on a phone.
    const wide = setup.roomy ? (detail === 0 && drawnLarge ? 3072 : 2048) : 1024;
    if (groundLight.width !== wide) {
      U.uSunOnGround.value = null;
      U.uSunOnGroundIs.value = 0;
      groundLight.setSize(wide, Math.round(wide * 0.75));
      shadeStale = true;
    }
    U.uSpare.value = detail >= 2 ? 1 : 0;
    const share = [1, 0.85, 0.6, 0.45][detail] ?? 1;
    for (const mesh of built) {
      if (mesh.isInstancedMesh && mesh.userData.thins) mesh.count = Math.max(1, Math.round(mesh.userData.full * share));
    }
  }

  // ---------------------------------------------------------------- what the room asks

  // The garden is ready when its pictures and its first sky are here.
  waiting += 1;
  const firstSky = skyOf(now.light.sky);
  if (firstSky.userData.here) arrived();
  else firstSky.userData.then = arrived;
  apply(now, 1);

  return {
    group,
    ready,
    layout,
    /** The layer each part of the garden is on, round a house; and how far from the middle of the glass wall, along it, the part before it stands. */
    parts: PARTS,
    apart() {
      const all = new THREE.Group();
      for (const { geometry, material, isInstancedMesh, visible } of casters) {
        const depth = (material as THREE.Material).userData.depth;
        if (visible) all.add(isInstancedMesh ? new THREE.InstancedMesh(geometry, depth, 1) : new THREE.Mesh(geometry, depth));
      }
      // The lamps' light is worked out once they are lit.
      if (U.uLampLight.value.r > 0.0005) all.add(lampWork.clone());
      return all.add(lightWork.clone());
    },
    reach: (side = 1) => (side < 0 ? halves.north : halves.south) + 9,
    update,
    shadows,
    /** The garden upside down, for the picture the floor mirrors; or the right way up again. */
    flip(on) {
      group.scale.y = on ? -1 : 1;
      U.uFlip.value = on ? -1 : 1;
      U.uCut.value = on ? 1 : 0;
    },
    picture(eye) {
      if (laidFor === null) return false;
      eye.layers.enableAll(); // every part of the garden, whichever the visitor's own eye looks at just now
      drawSeen(eye);
      return true;
    },
    /** The picture the pool mirrors: the floor's own, when there is one this frame. */
    mirror(texture, otherWayUp, size) {
      mirrorPicture.value = texture;
      mirrorIs.value.set(texture ? 1 : 0, otherWayUp ? 1 : 0, size ? size.x : 2, size ? size.y : 2);
    },
    /** Where the sky is hung: round the visitor's own eye. */
    follow(camera) {
      hang(camera.position);
    },
    sun(way) {
      if (way === ownSun) return;
      ownSun = way;
      apply(now, 1);
      fitShadows();
      seenStale = true;
    },
    drawn(camera, air = 0, share) {
      const veil = setup.inside.veil.value;
      const haze = U.uHaze.value.w;
      const shown = group.visible;
      const target = renderer.getRenderTarget();
      setup.inside.veil.value = 0;
      U.uHaze.value.w = haze + air;
      group.visible = true;
      hang(camera.position);
      shadows();
      const [sun, sky, ground] = [U.uSunLight, U.uSkyLight, U.uGroundLight].map(({ value }) => value);
      const kept = [sun, sky, ground].map((light) => light.clone());
      const cloud = U.uCloud.value.x;
      if (share !== undefined) {
        // What a cloud takes of the sun it gives back in part, from all over the sky: a garden under one is no darker by half, and has no shadows with an edge.
        const given = CLOUDED * (1 - share) * sun.g;
        sky.setRGB(sky.r + 0.96 * given, sky.g + given, sky.b + 1.04 * given);
        ground.addScalar(0.12 * given);
        sun.multiplyScalar(share);
        U.uCloud.value.x = 0;
      }
      mirrorIs.value.set(0, 0, 2, 2);
      renderer.setRenderTarget(target);
      renderer.render(group, camera);
      [sun, sky, ground].forEach((light, i) => light.copy(kept[i]));
      U.uCloud.value.x = cloud;
      group.visible = shown;
      setup.inside.veil.value = veil;
      U.uHaze.value.w = haze;
    },
    setSeason(name, instant = false) {
      if (!YEAR[name] || name === season) return;
      season = name;
      change(instant);
    },
    setMood(name, instant = false) {
      if (name === mood) return;
      mood = name;
      change(instant);
    },
    /** How much the garden may cost: the room's sharpness step, and how many dots the room is drawn with. */
    setDetail(level, dots = 0) {
      const large = dots >= 5e6;
      if (level === detail && large === drawnLarge) return;
      detail = level;
      drawnLarge = large;
      applyDetail();
    },
    /** Stops the garden's clock (and starts it again): for a picture of it that must come out the same twice. */
    pause(on, at = null) {
      paused = on;
      if (at !== null) clock = at;
      U.uTime.value = clock;
      if (setup.inside.time) setup.inside.time.value = clock;
      if (on) moveBirds(0, birdShare);
    },
    /** Moves the birds on by so many seconds while the clock is stopped: for a film taken a picture at a time. */
    step(dt) {
      moveBirds(dt, birdShare);
    },
    settle() {
      if (!fade) return;
      now = fade.to;
      skyFrom = fade.to.light.sky;
      fade = null;
      apply(now, 1);
      fitShadows();
      seenStale = true;
    },
    fading: () => fade !== null,
    describe: () => ({
      season,
      mood,
      cards: built.filter((mesh) => mesh.isInstancedMesh && mesh.material.colorWrite).reduce((sum, mesh) => sum + mesh.count, 0),
      shapes: built.length,
      half: Math.max(halves.north, halves.south),
      leaves: !depthsFirstAsked ? "not asked yet" : built.some((mesh) => mesh.userData.first) ? "depths first" : "plain",
      pictures: seenTaken,
      frames,
      sun: Number(cloudOver().toFixed(2)),
      birds: birds?.describe() ?? null,
      lamps: { count: laidLamps.lamps.length, inTheirLight: laidLamps.blocks.length, workedOut: lampsWorked, lit: Number(U.uLampLight.value.r.toFixed(2)) },
    }),
    dispose() {
      if (disposed) return;
      disposed = true;
      clear();
      for (const made of Object.values(M)) {
        made.userData.depth?.dispose();
        made.dispose();
      }
      for (const made of held) made.dispose();
      for (const made of skies.values()) made.dispose();
      shade.dispose();
      shadeDepth.dispose();
      sunSeen.dispose();
      groundLight.dispose();
      glassLight.dispose();
      lightWork.geometry.dispose();
      lightWork.material.dispose();
      lampWork.material.dispose();
      lampAir?.dispose();
      lampWay?.dispose();
      lampGround?.dispose();
      lampData?.dispose();
      blockData?.dispose();
      setup.inside.shade.value = null;
      setup.inside.shadeSize.value.y = 0;
      seenPicture.dispose();
      roof.dispose();
      if (setup.inside.seen) setup.inside.seen.value = null;
      if (setup.inside.seenAt) setup.inside.seenAt.value.w = 0;
      for (const card of Object.values(shapes)) card.dispose();
    },
  };
}
