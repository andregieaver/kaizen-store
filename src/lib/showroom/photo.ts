// The photoreal look (D1080): draws the room out of its solid pieces (`solid.ts`), lit by what the tracer worked out for this very room, with
// every reflection followed through it (`photo-shaders.ts`). It is fetched only where the owner chose it and the room's light is there, and
// takes the ordinary drawing's place in `room.ts`, which keeps the visitor, the plan and the works' pictures.
//
// On the move each picture has at most one straight mirror ray a dot. When the visitor stands still, pictures with scattered rays add up over a
// second or two into one without grain, and then nothing of the room is drawn any more. What is seen through its glass, which moves by itself,
// is drawn apart from it (`Outside`) and laid under that picture some fifteen times a second for as long as any of it is in view.
//
// The graphics card's programs take a computer seconds to make, some a minute, and the page never waits for them (`programs.ts`). They come in
// lots (`photo-kinds.ts`): with the first the look is on, with the second what the room mirrors comes in softly, and those of the pictures at
// rest are made while the visitor looks round. Another floor, a first mirror or paint polished till it is one needs others: they are made while
// the room stays as it was, and then all of it changes over in one picture.

import * as THREE from "three";

import { aimed } from "./aimed";
import { benchLight, benchShape, LEATHER, leatherOf } from "./bench";
import { OAK, oakShape } from "./bench-oak";
import { asDrawn, byHand, cutCards, cutsOf } from "./by-hand";
import type { Garden } from "./garden";
import { glassBright, glassNumbers, SUNNY } from "./glass-light";
import { glassOf } from "./glass-pieces";
import type { Glass } from "./glass-pieces";
import { DICE_SIDE, dice } from "./glsl/dice";
import { DULL_FROM, PRESSES, waysFrom } from "./glsl/dull";
import { TALL } from "./glsl/floor";
import { CUTS } from "./glsl/frames";
import { platesLaid } from "./glsl/mirror";
import { ROUND, ROUND_BOX } from "./glsl/round";
import { benchesOf } from "./hanging";
import type { HangingPlan } from "./hanging";
import { readRoom } from "./light-map";
import type { LitRoom, WrittenRoom } from "./light-map";
import { CANVAS_EDGES, whiteMetal, YELLOW } from "./options";
import type { HungFrame, OutsideKey, RoomOptions, Triple } from "./options";
import { FADED, FIRST, lingers } from "./pace";
import { behindGlass, painted } from "./pictures";
import { photoGarden } from "./photo-garden";
import { LOOKS, WINDY } from "./photographed/pane";
import { pipesOf, shadeOf } from "./breaks";
import { looseOf, markNumbers, marksOf, platesAmong } from "./marks";
import { ceilingOf, covedOf, groupOf, kindsOf, lotsOf, paintsOf, raysIn, wordsOf } from "./photo-kinds";
import type { Group, Kind, Words } from "./photo-kinds";
import { asSeen, amounts, barsOf, cameraFor, FLOOR_SCANS, glowOf, hasMirror, labelTone, LIGHTS, madeOf, mirrorsOf, MOODS, onSheet, ownNumber, photoLook, railsOf, scanFor, SCANNED, SUN_WAY, thrownMore, veilOf, WIDE } from "./photo-look";
import type { Felt, LightName, Made, Mirrors, PhotoLook } from "./photo-look";
import { planFor } from "./photo-plan";
import { ample, thisDevice } from "./sharpness";
import * as S from "./photo-shaders";
import { roofSky, strays, straysIn, sunBy } from "./photo-sky";
import { fence, kitsOf, programsOf } from "./programs";
import { FAR_ROWS, farSlats, RAY_WIDTH, raysOf } from "./rays";
import { cardName } from "./room-timed";
import { flanksOf } from "./slats";
import { outerCorners, trianglesOf } from "./seams";
import { SHINES, signOf } from "./signs";
import { breaksOf, BRIGHT, cross, leafOf, LEDGE, LEVER, STUFFS, unit } from "./solid";
import type { HungBox } from "./solid";
import { closesFor, doorNumbers, drawnPieces, HUNG_DOTS, hungNumbers, leafNumbers, roofNumbers, roomsRound, roundOf, shaded, sizeTold, squaresOf, standNumbers, widensFor, within } from "./straight";
import type { DrawnPiece, RoofNumbers, View } from "./straight";
import type { PlaqueCell } from "./textures";
import { allAlong, PULLED, tracePieces, tracesOf } from "./worn";

/** Whoever walks on takes it along until what is two metres off has moved by so many dots. */
const LEAVES = 2.5;
/** How far beside one another those pictures are taken, in dots: the bell's own measure. */
const BESIDE = 0.4;
/** How far off a piece may be from the room the light was traced for, in metres. */
const SAME = 0.006;
/** What no visitor sees as it is in the pieces: the dark behind a work, and what stands in for a bench (`bench.ts`). */
const unseen = ({ stuff, at }: Pick<DrawnPiece, "stuff" | "at">) => stuff === "back" || stuff === "seat" || (stuff === "steel" && at[0] === BRIGHT);
/** The side of the picture of how a painted wall leans. */
const PLASTER = 1024;

export interface PhotoWork { key: string; frame: HungFrame; /** Its own words say that no brush made it; or that it was painted in oil or the like. */ flat?: boolean; oil?: boolean; /** The plaque's place on the sheet of plaques, and its card's size. */ cell: PlaqueCell }
/** What hangs flat on a wall over its paint: a sold work's sticker, the store's name. */
export interface PhotoDecal { geometry: THREE.BufferGeometry; matrix: THREE.Matrix4; map: THREE.Texture; tint: Triple }
export interface PhotoRoom { plan: HangingPlan; /** What its own numbers come from (`measuresOf()`). */ measures: readonly number[]; works: PhotoWork[]; /** The same works as things in the way of the light. */ boxes: readonly HungBox[]; plaques: HTMLCanvasElement; sticker: { mesh: THREE.InstancedMesh; map: THREE.Texture } | null; decals: PhotoDecal[] }

/**
 * Something seen through the room's glass: the sky, the garden. Each draws what comes through its own panes into one layer, in the look's own
 * measure of light and as the glass lets it through: its tint, and what it mirrors away, taken off. Where a pane ends, and what stands before
 * it, is the room's picture's to know.
 */
export interface Outside {
  /** Whether it needs the layer as large as the picture on any screen: a sky is soft enough at half its size on a large one. */
  fine: boolean;
  /** Whether any of its glass is in the picture. */
  seen(camera: THREE.PerspectiveCamera): boolean;
  /** Whether it changes by itself just now. */
  moves(): boolean;
  /** Draws it into the layer, which is the renderer's target already. `clock`: seconds, which stand still for who asked for stillness. `look`, `of`: a photographed garden is put together of several looks; which one this is, and how many of those before it count. */
  draw(camera: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget, clock: number, look?: number, of?: number): void;
}
/** The garden before the room's windows, as the room holds it, and its picture of itself for what mirrors it (`garden.ts`). */
export interface GardenSeen {
  /** None while none of the room's glass is in view. */
  made: () => Garden | null;
  /** Which garden is there, whatever the owner has chosen: a photograph may still be on its way, or not have come. */
  outside: () => OutsideKey;
  /** Whether this device draws it often enough for it to move while the visitor stands still. */
  lively: () => boolean;
  picture: THREE.IUniform<THREE.Texture | null>;
  at: THREE.IUniform<THREE.Vector4>;
}
/** While the pictures at rest still add up, so many milliseconds at least lie between two of what is outside. */
const OUTSIDE_GAP = 60;
/** And in a finished room the glow round what is very bright is taken anew no more often than this: only the clouds have moved. */
const GLOW_GAP = 800;
/** While the owner drags a slider the room is looked at anew from its middle no more often than this. */
const ROUND_GAP = 250;
/** Milliseconds for the page between the first uses of two programs; for how long the visitor has to have stood still before one; and how long one waits for that. */
const TURN = 40;
const STANDS = 150;
const WAITS = 1200;
/** Whoever has the short programs of the look within so many milliseconds has its first long ones soon as well. A Mac that was a second over them took nine to use the long ones for the first time. */
const QUICK = 500;
/** The small picture of what a dull floor mirrors is written in whole numbers (glsl/dull.ts). */
const PACKED = { format: THREE.RGBAIntegerFormat, type: THREE.UnsignedIntType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;

/** What the room mirrors comes into its picture within so many milliseconds, and the look itself over the ordinary one. */
const COMES = 330;
const TURNS = 500;
/** What comes in softly: a share that goes from nothing to one over so many milliseconds as it is asked for, once a picture. No picture takes more than 50 of them, for the first drawn with new programs may take long. */
const softly = (time: number) => {
  let [share, at] = [0, Infinity];
  return () => {
    const now = performance.now();
    share = Math.min(1, share + Math.min(50, Math.max(0, now - at)) / time);
    at = now;
    return share * share * (3 - 2 * share);
  };
};

/** Where on the sheet of labels one of them lies: its left and its foot, and how much of it is its. */
const labelAt = ({ u0, u1, v0, v1 }: PlaqueCell): [number, number, number, number] => [u0, v0, u1 - u0, v1 - v0];
const lettersOf = (map: THREE.Texture | null, tint: Triple) => ({ uMap: { value: map }, uTint: { value: new THREE.Vector3(...tint) } });

/** Bradford: from the light the camera takes for white to the screen's own white. */
function whiteBalance(white: Triple): THREE.Matrix3 {
  const toCones = new THREE.Matrix3()
    .set(0.8951, 0.2664, -0.1614, -0.7502, 1.7135, 0.0367, 0.0389, -0.0685, 1.0296)
    .multiply(new THREE.Matrix3().set(0.4124564, 0.3575761, 0.1804375, 0.2126729, 0.7151522, 0.072175, 0.0193339, 0.119192, 0.9503041));
  const from = new THREE.Vector3(...white).applyMatrix3(toCones);
  const to = new THREE.Vector3(1, 1, 1).applyMatrix3(toCones);
  return toCones.clone().invert().multiply(new THREE.Matrix3().set(to.x / from.x, 0, 0, 0, to.y / from.y, 0, 0, 0, to.z / from.z)).multiply(toCones);
}

async function pictureAt(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = "async";
  image.crossOrigin = "anonymous";
  image.src = url;
  await image.decode();
  return image;
}

function smaller(picture: HTMLImageElement, wide: number, high: number): HTMLCanvasElement {
  const canvas = Object.assign(document.createElement("canvas"), { width: wide, height: high });
  const g = canvas.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(picture, 0, 0, wide, high);
  return canvas;
}

/** Whether a room as it is hung now is the one a light was traced for: every piece in its place. */
export function sameRoom(now: LitRoom, traced: LitRoom): boolean {
  if (now.version !== traced.version || now.pieces.length !== traced.pieces.length) return false;
  const near = (a: readonly number[], b: readonly number[]) => a.every((v, i) => Math.abs(v - b[i]) < SAME);
  return now.pieces.every((p, i) => {
    const q = traced.pieces[i];
    return p.stuff === q.stuff && p.work === q.work && near(p.o, q.o) && near(p.u, q.u) && near(p.v, q.v);
  });
}

export function createPhoto(renderer: THREE.WebGLRenderer, setup: { materials: string; light: string; felt: Felt; options: RoomOptions; sharp: number; phone: boolean; calm: () => boolean; /** Whether the visitor is on their way, in whichever look. */ moves: () => boolean; changed: () => void; /** Until the ordinary look has all it is drawn with. */ first: Promise<unknown>; /** Whether the room waits for this look, and nobody sees it meanwhile. */ leads: () => boolean; /** Where the room has windows. */ garden: GardenSeen | null; /** Another light is on show already, and this one takes its place. */ again: boolean }) {
  const made: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(thing: T): T => {
    made.push(thing);
    return thing;
  };
  let gone = false;
  const plan = planFor(setup.phone, ample(thisDevice()));
  const programs = keep(programsOf(renderer, undefined, setup.leads));
  const card = cardName(renderer);
  const page = new THREE.Vector2();
  /** Metal and Vulkan make their own code of a program for each number of looks that smooths the edges, and a walk would stand still for it. */
  const coded = /Metal|Apple|Vulkan/.test(card);
  /** With how many looks at each dot that is done in a picture of so many dots. There it goes by the page, of which the finest such picture has this share of the dots each way. */
  const edges = (dots: number, share = 1) => plan.edges(coded ? renderer.getDrawingBufferSize(page).x * page.y * share ** 2 : dots);

  // ---------------------------------------------------------------- what every surface is drawn with

  const nothing = keep(new THREE.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1));
  nothing.needsUpdate = true;
  // Read dot for dot, and the same on every device: no smoothing, no smaller copies.
  const chances = keep(new THREE.DataTexture(dice(), DICE_SIDE, DICE_SIDE));
  chances.needsUpdate = true;
  const garden = setup.garden ? keep(photoGarden(renderer, { ...setup.garden, edges: (dots) => edges(dots, plan.garden), fine: plan.mirrored.fine })) : null;
  const four = () => Array.from({ length: SUNNY }, () => new THREE.Vector4());
  const uniforms = {
    ...(garden && setup.garden ? { uGarden: setup.garden.picture, uGardenAt: setup.garden.at, uGardenLit: garden.lit, ...garden.mirrored } : {}),
    uGlassAt: { value: four() },
    uGlassWay: { value: four() },
    uGlassBars: { value: four() },
    uGlassRow: { value: four() },
    uDice: { value: chances as THREE.Texture },
    uOwn: { value: new THREE.Vector2(-1, -1) },  // below 0: not known yet
    uBoxes: { value: null as THREE.Texture | null },
    uPieces: { value: null as THREE.Texture | null },
    uHung: { value: null as THREE.Texture | null },
    uLight: { value: null as THREE.Texture | null },
    uThrown: { value: new THREE.Matrix4() },
    uFloor: { value: null as THREE.Texture | null },
    uOak: { value: null as THREE.Texture | null },
    uSkyLow: { value: null as THREE.Texture | null },
    uPlaster: { value: null as THREE.Texture | null },
    uSmall: { value: null as THREE.Texture | null },
    // Each work has its own. The one program they share is tried before any hangs, and a picture it was never told of would be looked for where another kind of picture lies: a strict browser draws black then.
    uPicture: { value: nothing as THREE.Texture },
    uCard: { value: nothing as THREE.Texture },
    uCardFine: { value: 1 },
    uMirror: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uTone: { value: STUFFS.map(() => new THREE.Vector4()) },
    uFine: { value: STUFFS.map(() => new THREE.Vector2()) },
    uStripLit: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uLensLit: { value: new THREE.Vector3() },
    uSkyLit: { value: new THREE.Vector3() },
    uAfter: { value: new THREE.Vector3() },
    uSunLit: { value: new THREE.Vector3() },
    uHazy: { value: 0 },
    uPasses: { value: new THREE.Vector2() },
    uSunWay: { value: new THREE.Vector3(...SUN_WAY) },
    uRoof: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uPanes: { value: new THREE.Vector2(1, 1) },
    uRim: { value: new THREE.Vector4() },
    uBars: { value: new THREE.Vector4() },
    uGlazed: { value: new THREE.Vector3(1, 1, 2) },
    uAloft: { value: new THREE.Vector4() },
    uRails: { value: new THREE.Vector4() },
    uHigh: { value: new THREE.Vector2() },
    uWalls: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uFitted: { value: true },
    uLaid: { value: new THREE.Vector2() },
    uDoor: { value: new THREE.Vector4() },
    uStands: { value: standNumbers([]).map((one) => new THREE.Vector4(...one)) },
    uLeaf: { value: new THREE.Vector4(...leafNumbers(null)) },
    uPipes: { value: pipesOf([]).map((one) => new THREE.Vector3(...one)) },
    uYears: { value: 1 },
    uMarks: { value: markNumbers([]).map((one) => new THREE.Vector4(...one)) },
    uLining: { value: new THREE.Vector4() },
    uHaze: { value: 0 },
    uUsual: { value: 1 },
    uMany: { value: [0, 0] },
    uFrame: { value: 0 },
    uThrift: { value: false },
    uRound: { value: false },
    uMiddle: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uReach: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uRoundAt: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uDot: { value: 0.001 },
    uEye: { value: new THREE.Vector3() },
    uBalance: { value: new THREE.Matrix3() },
    uUnbalance: { value: new THREE.Matrix3() },
    uMirrored: { value: 0 },
    uOpen: { value: 0 },
    uShows: garden?.shows ?? { value: 1 },
    uDeep: { value: 1 },
    uHeld: { value: 1 },
    uCast: { value: new THREE.Vector3(1, 1, 1) },
  };
  let traced: LitRoom | null = null;
  let sunless: ReturnType<typeof shaded> | null = null; // what of it the sun lights less than it was traced: reckoned once, for a slider mixes the lights anew at every step
  let laid = setup.options.floor; // the floor that is drawn
  let kind: Kind = { words: {}, rays: {} }; // the room as the programs in use know it, and what of it is drawn by itself: known once its pieces are
  let groups: Group[] = [];
  const kindFor = (options: RoomOptions): Kind => ({ words: kindsOf(traced?.pieces ?? [], { floor: options.floor, mirrors: hasMirror(options), garden: garden !== null, suited: options.workFrames.some((one) => one !== null && one !== "canvas") }), rays: raysIn(options) });
  const silvered = () => kind.words.MIRRORS === 1;
  const seenDull = { uDull: { value: null as THREE.Texture | null }, uDullDot: { value: new THREE.Vector2(1, 1) } };
  // The clouds as a mirror shows them stand still with its picture: those behind the roof's panes go on.
  const inMirror = { uClouds: { value: null as THREE.Texture | null }, uDrift: { value: new THREE.Vector4() }, uAge: { value: 0 }, uBare: { value: 1 } };
  const lining = { uSlats: { value: nothing as THREE.Texture }, uPassage: { value: null as THREE.Texture | null }, uLined: { value: false } };
  const surface = (defines: Words, own: Record<string, THREE.IUniform> = {}) =>
    new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.PHOTO_VERTEX, fragmentShader: S.PHOTO_FRAGMENT, uniforms: { ...uniforms, ...inMirror, ...lining, ...(defines.DULL ? null : seenDull), ...own }, defines, depthWrite: false });
  const sky = keep(roofSky(renderer, uniforms));
  /** What is seen through the room's glass, the furthest first. */
  const outside: Outside[] = [...(garden ? [garden.outside] : []), sky.outside];
  /**
   * What lies flat on a wall: the stickers (`many`: one drawing of all of them) and the lettering, in the light the wall behind them has. None of
   * it is left to chance, so at rest they are drawn as on a walk.
   */
  const letter = (map: THREE.Texture, tint: Triple, many: boolean, seenIn = -1, of = kind) =>
    // In a mirror they are turned round, and so is the side they are seen from.
    new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.LETTERS_VERTEX, fragmentShader: S.LETTERS_FRAGMENT, uniforms: { ...uniforms, ...lettersOf(map, tint), uIn: { value: seenIn } }, defines: wordsOf(of, many ? ["MANY"] : []), side: seenIn < 0 ? THREE.FrontSide : THREE.DoubleSide, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
  // What the walls have been through since they were built (worn.ts): each trace takes its share of whatever light is there, and the stickers lie over it.
  const worn = new THREE.Mesh(
    undefined,
    keep(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.WORN_VERTEX, fragmentShader: S.WORN_FRAGMENT, uniforms: { uPaint: { value: new THREE.Vector3(1, 1, 1) }, uWorn: { value: 1 } }, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, polygonOffset: true, polygonOffsetFactor: -PULLED, polygonOffsetUnits: -1 })),
  );
  worn.matrixAutoUpdate = worn.frustumCulled = false;
  worn.renderOrder = -1;
  let marks: { mended: ReturnType<typeof marksOf>; loose: ReturnType<typeof looseOf> } = { mended: [], loose: [] };
  /** How much of what a room's years left on its walls there is, from 0 to 1: the traces, and what the walls' own program draws of them (`uYears`). Of the places that were mended there are fewer then; a duct stays, for that was put there. */
  function age(much: number) {
    worn.material.uniforms.uWorn.value = uniforms.uYears.value = much;
    worn.visible = much > 0;
    markNumbers(marks.mended.filter(({ lot }) => lot <= much), marks.loose).forEach((one, i) => uniforms.uMarks.value[i].set(...one));
  }
  // The benches: a mesh of their own, where all the rest of a room is flat pieces.
  const benched = { uLeather: { value: nothing as THREE.Texture }, uBoards: { value: nothing as THREE.Texture }, uBenchLit: { value: nothing as THREE.Texture }, uBlack: { value: 1 } };
  const benchPaint = (of: Kind, words: readonly string[]) =>
    new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: of.words.OAKEN ? S.OAK_VERTEX : S.BENCH_VERTEX, fragmentShader: of.words.OAKEN ? S.OAK_FRAGMENT : S.BENCH_FRAGMENT, uniforms: { ...uniforms, ...inMirror, ...lining, ...benched }, defines: wordsOf(of, words), depthWrite: false });
  const benchNear = (of: Kind) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: of.words.OAKEN ? S.OAK_VERTEX : S.BENCH_VERTEX, fragmentShader: "void main() {}", uniforms: { uStands: uniforms.uStands, uLeather: benched.uLeather }, colorWrite: false });
  // Drawn first, and only how near everything is: then each dot's rays are followed once, for what is seen there.
  const nearMaterial = keep(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.PHOTO_VERTEX, fragmentShader: S.NEAR_FRAGMENT, uniforms: { uEye: uniforms.uEye, uDot: uniforms.uDot }, colorWrite: false }));

  const whole: THREE.BufferGeometry = keep(new THREE.PlaneGeometry(2, 2));
  const plane = new THREE.Mesh(whole);
  plane.frustumCulled = false;
  const sheet = new THREE.Scene();
  sheet.add(plane);
  const flatCamera = new THREE.Camera();
  const pass = (fragmentShader: string, own: Record<string, THREE.IUniform>, vertexShader = S.FLAT_VERTEX) => keep(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: own, depthTest: false, depthWrite: false }));
  /** What such a pass draws is added to what is there. */
  const adding = (material: THREE.RawShaderMaterial) => Object.assign(material, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
  function run(material: THREE.RawShaderMaterial, target: THREE.WebGLRenderTarget | null, over = false, where = whole) {
    plane.material = material;
    plane.geometry = where;
    const clears = renderer.autoClear;
    if (over) renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.render(sheet, flatCamera);
    renderer.autoClear = clears;
  }

  // ---------------------------------------------------------------- the light

  let mixed: THREE.WebGLRenderTarget | null = null;
  let sizeKnown = () => {};
  const sized = new Promise<void>((known) => (sizeKnown = known));
  const sheets = new Map<LightName, [THREE.Texture, THREE.Texture]>();
  let keepSheets = false; // the owner is at the dimmers: every kind of light stays on the graphics card
  let look: PhotoLook | null = null;
  let opened = 0; // how far the camera is open for the light the works hang in, in stops
  let [deepened, dimmed] = [1, 0]; // how deep it shows the shadows, and whether it is dark away from the works
  let [boxes, door]: [readonly HungBox[], ReturnType<typeof doorNumbers>] = [[], [0, 0, 0, 0]]; // the works, and the opening between the two rooms
  let roof: RoofNumbers | null = null;
  let glasses: Glass[] = [];
  const mix = adding(
    pass(
      S.MIX_FRAGMENT,
      {
        uLow: { value: null },
        uFull: { value: null },
        uWeight: { value: new THREE.Vector3() },
        uOwn: { value: new THREE.Vector3() },
        uRun: { value: new THREE.Vector3() },
        uNext: { value: new THREE.Vector3() },
        uSuns: { value: 0 },
        uRound: { value: false },
      },
      S.MIX_VERTEX,
    ),
  );
  /** The sign over the service door is lit from within: what it has of that, and the wall close round it, is added to the sheet as well. */
  const sign = adding(pass(S.SIGN_FRAGMENT, { uShines: { value: 0 }, uSign: { value: new THREE.Vector3() }, uAlong: { value: new THREE.Vector3() } }, S.MIX_VERTEX));
  /** The flanks of a passage's slats, whose light was traced with a step at half their height. */
  const flanks = adding(pass(S.FLANK_FRAGMENT, { uLow: mix.uniforms.uLow, uFull: mix.uniforms.uFull, uWeight: { value: new THREE.Vector3() }, uSuns: mix.uniforms.uSuns }, S.FLANK_VERTEX));
  let flanked: THREE.BufferGeometry | null = null;
  /** Evens one kind of light there, which lies on the sheet with that weight. */
  function evenFlanks(weight: Triple) {
    if (!flanked) {
      const drawn = flanksOf(traced!.pieces, mixed!.width);
      flanked = keep(new THREE.BufferGeometry());
      for (const [name, n] of [["position", 3], ["own", 4], ["front", 4], ["up", 1]] as const) flanked.setAttribute(name, new THREE.BufferAttribute(drawn[name], n));
    }
    if (!flanked.attributes.position.count) return;
    flanks.uniforms.uWeight.value.set(...weight);
    run(flanks, mixed, false, flanked);
  }
  const corrections = new Map<LightName | "round" | "round in the sun" | "sign", THREE.BufferGeometry>();
  /** What of the room is drawn on a light's sheet once more, by itself: some of the light is taken back there, or other light put in its place. */
  function correct(name: LightName | "round" | "round in the sun" | "sign", drawing: () => ReturnType<typeof squaresOf>, by = mix) {
    let drawn = corrections.get(name);
    if (!drawn) {
      const { position, place } = drawing();
      drawn = keep(new THREE.BufferGeometry());
      drawn.setAttribute("position", new THREE.BufferAttribute(position, 3));
      drawn.setAttribute("place", new THREE.BufferAttribute(place, 3));
      corrections.set(name, drawn);
    }
    if (drawn.attributes.position.count) run(by, mixed, false, drawn);
  }

  const lightPicture = async (name: string) => {
    const map = new THREE.Texture(await pictureAt(`${setup.light}/${name}.webp`));
    map.format = THREE.RedFormat;
    map.colorSpace = THREE.NoColorSpace;
    map.generateMipmaps = false;
    map.minFilter = map.magFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    return map;
  };
  async function sheetsOf(name: LightName): Promise<[THREE.Texture, THREE.Texture]> {
    const held = sheets.get(name);
    if (held) return held;
    const pair = await Promise.all([lightPicture(`${name}-low`), lightPicture(name)]);
    if (keepSheets) sheets.set(name, pair);
    return pair;
  }
  const shows = (weight: Triple) => Math.max(...weight) > 1e-5;
  let mixing = 0;
  /** Adds the kinds of light up as strong as the look has them. Those that are off are never fetched. */
  async function mixLights(): Promise<void> {
    const asked = (mixing += 1);
    if (!look) return;
    const { lights, passage, beside } = look;
    const on = LIGHTS.filter((name) => shows(lights[name]) || (name === beside && shows(passage)));
    // The sheets set out along with all the rest: only adding them up waits for the room's numbers.
    const [pairs] = await Promise.all([Promise.all(on.map(sheetsOf)), sized]);
    if (gone || asked !== mixing) return;
    const before = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    const clears = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setClearColor(0x000000, 0);
    renderer.setRenderTarget(mixed);
    renderer.clear(true, false, false);
    const { uLow, uFull, uWeight, uOwn, uRun, uNext, uSuns, uRound } = mix.uniforms;
    const side = mixed!.width;
    on.forEach((name, i) => {
      [uLow.value, uFull.value] = pairs[i];
      uWeight.value.set(...onSheet(name, lights[name], setup.felt[name]));
      uSuns.value = name === "sun" ? 1 : 0;
      run(mix, mixed);
      const less = name === "sun" ? (sunless ??= shaded(traced!.pieces, ceilingOf(traced!.pieces))) : null;
      uRound.value = true;
      correct(less ? "round in the sun" : "round", () => {
        // The lamps of the second room have none of the sun's to share.
        const dark = new Set(less?.cells.map(({ piece }) => piece));
        return roundOf(traced!.pieces.filter((piece) => !dark.has(piece)), side);
      });
      uRound.value = false;
      if (less) {
        uNext.value.set(...less.run);
        correct(name, () => squaresOf(less.cells, side));
        uNext.value.set(0, 0, 0);
      }
      if (name === beside) {
        // What lies in the passage has strips of its own: its samples get their light, and lose that of the others.
        const { run: along, cells } = within(traced!);
        uOwn.value.set(...onSheet(name, passage, setup.felt[name]));
        uRun.value.set(...along);
        correct(name, () => squaresOf(cells, side));
        uRun.value.set(0, 0, 0);
      }
      evenFlanks(onSheet(name, name === beside ? passage : lights[name], setup.felt[name]));
      if (!keepSheets) for (const map of pairs[i]) map.dispose();
    });
    const shone = signOf(traced!.pieces);
    if (shone) {
      sign.uniforms.uSign.value.set(...shone.middle);
      sign.uniforms.uAlong.value.set(...shone.along);
      correct("sign", () => squaresOf(shone.cells, side), sign);
    }
    renderer.setRenderTarget(null);
    renderer.setClearColor(before, alpha);
    renderer.autoClear = clears;
    stale = roundDue = true;
    setup.changed();
  }

  // ---------------------------------------------------------------- the room's pieces

  const scene = new THREE.Scene();
  // The room and all that lies flat on it are drawn in one go: after each go a card puts the whole picture away and fetches it again.
  const letters = new THREE.Group();
  const twins = [new THREE.Group(), new THREE.Group()]; // the same letters as the mirror floor shows them, and the mirror ceiling
  const dullScene = new THREE.Scene(); // the same room, for the small picture of what its dull floor mirrors
  // What is drawn with other programs on a walk than at rest, and until those of the walk are there (`paintsOf`).
  let drawn: { mesh: THREE.Mesh; early: THREE.Material; walked: THREE.Material; still: THREE.Material }[] = [];
  let dressed: { material: THREE.RawShaderMaterial; words: (of: Kind) => readonly string[] }[] = []; // all of that, and the words of its program beside the room's
  const rebuilt: { dispose(): void }[] = [];
  const once = <T extends { dispose(): void }>(thing: T): T => {
    rebuilt.push(thing);
    return thing;
  };
  let hung: { work: PhotoWork; index: number; own: Record<string, THREE.IUniform>; shown: THREE.Texture | null }[] = [];
  let small: { map: THREE.DataArrayTexture; side: number; pen: CanvasRenderingContext2D } | null = null;

  function shapeOf(pieces: readonly DrawnPiece[], outer: ReadonlyMap<DrawnPiece, readonly boolean[]>): THREE.BufferGeometry {
    const cut = pieces.map((p) => trianglesOf(p, outer.get(p)!, cutsOf(boxes[p.work], p)));
    const count = cut.reduce((sum, { corners }) => sum + corners.length, 0);
    const [place, normal, at, light, disc, info, near, sides, beyond, askew] = [3, 3, 2, 2, 3, 1, 4, 2, 3, 3].map((n) => new Float32Array(count * n));
    const index: number[] = [];
    let first = 0;
    pieces.forEach((p, i) => {
      const [n, across, up] = [cross(p.u, p.v), p.u, p.v].map(unit);
      const { lit } = p;
      // Which way a corner is moved to make a piece a hair larger than it is (seams.ts): how far is the vertex shader's to say.
      cut[i].corners.forEach(([s, t, a, b], k) => {
        const v = first + k;
        const corner: Triple = [p.o[0] + p.u[0] * s + p.v[0] * t, p.o[1] + p.u[1] * s + p.v[1] * t, p.o[2] + p.u[2] * s + p.v[2] * t];
        place.set(corner, v * 3);
        if (p.work >= 0) askew.set(byHand(boxes[p.work], p.work, p.stuff, corner), v * 3);
        beyond.set([across[0] * a + up[0] * b, across[1] * a + up[1] * b, across[2] * a + up[2] * b], v * 3);
        normal.set(n, v * 3);
        at.set([p.at[0] + p.at[2] * s, p.at[1] + p.at[3] * t], v * 2);
        light.set([lit[0] + lit[2] * s, lit[1] + lit[3] * t], v * 2);
        disc.set([2 * s - 1, 2 * t - 1, p.hole], v * 3);
        info[v] = STUFFS.indexOf(p.stuff) + 64 * (p.work + 1);
        near.set(p.near, v * 4);
        sides.set(sizeTold(p), v * 2);
      });
      index.push(...cut[i].triangles.map((k) => first + k));
      first += cut[i].corners.length;
    });
    const shape = once(new THREE.BufferGeometry());
    for (const [name, values, n] of [["position", place, 3], ["normal", normal, 3], ["at", at, 2], ["light", light, 2], ["disc", disc, 3], ["info", info, 1], ["near", near, 4], ["size", sides, 2], ["beyond", beyond, 3], ["askew", askew, 3]] as const) shape.setAttribute(name, new THREE.BufferAttribute(values, n));
    shape.setIndex(index);
    return shape;
  }
  const numbers = (values: Float32Array<ArrayBuffer>, rows: number, wide = RAY_WIDTH) => {
    const map = once(new THREE.DataTexture(values, wide, rows, THREE.RGBAFormat, THREE.FloatType));
    map.minFilter = map.magFilter = THREE.NearestFilter;
    map.needsUpdate = true;
    return map;
  };

  /** Hangs the room the light was traced for. */
  function build(room: PhotoRoom, options: RoomOptions) {
    if (!traced) return;
    for (const thing of rebuilt.splice(0)) thing.dispose();
    scene.clear();
    letters.clear();
    for (const twin of twins) twin.clear();
    dullScene.clear();
    drawn = [];
    dressed = [];
    const cut = cutCards(traced.pieces, room.boxes, room.works.map(({ cell }) => cell.size), options.plaques);
    const broken = breaksOf(room.plan, options), spots = aimed(traced.spots, cut.works);
    const pieces = drawnPieces({ ...traced, pieces: cut.pieces, spots }, cut.works, room.plan.rooms);
    // What stands on a label is looked up by the piece a mirror's ray meets: so that one says where on the sheet of labels its own lies.
    const rays = raysOf(pieces.map((piece) => (piece.stuff === "card" && piece.at[2] > 0 ? { ...piece, at: labelAt(room.works[piece.work].cell) } : piece)));
    uniforms.uBoxes.value = numbers(rays.boxes, rays.boxRows);
    uniforms.uPieces.value = numbers(rays.pieces, rays.pieceRows);
    // The strips on the ledges are seen in a mirror ceiling alone, and shine on nothing a visitor sees straight.
    const strips = traced.pieces.filter((p) => p.stuff === "strip" && !(p.o[1] > room.plan.rooms[0].h - LEDGE.under - LEDGE.thick));
    const told = hungNumbers(spots, cut.works.map(asDrawn), strips, traced.spots, spots.map((spot) => shadeOf(broken, room.plan.rooms[0], spot.at)));
    const lamps = Math.max(room.boxes.length, spots.length);
    uniforms.uHung.value = numbers(told, Math.max(1, lamps + strips.length), HUNG_DOTS);
    uniforms.uMany.value = [lamps, strips.length];
    glares.geometry = once(new THREE.BufferGeometry()).setAttribute("position", new THREE.BufferAttribute(new Float32Array(traced.spots.flatMap((_, i) => [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].flatMap(([x, y]) => [x, y, i]))), 3));
    roof = roofNumbers(room.plan.rooms, SUN_WAY, options.roof);
    roof.roof.forEach((one, i) => uniforms.uRoof.value[i].set(...one));
    uniforms.uPanes.value.set(...roof.panes);
    uniforms.uRim.value.set(...roof.rim);
    uniforms.uBars.value.set(...roof.bars);
    uniforms.uGlazed.value.set(...roof.glazed);
    uniforms.uHigh.value.set(...roof.high);
    // Where the walls stand and the opening in them is: paint is filled into their corners and worn on its edges.
    roof.walls.forEach((one, i) => uniforms.uWalls.value[i].set(...one));
    uniforms.uLaid.value.set(...platesLaid(roof.walls));
    // Kept while the page is open: a work the owner moves or scales must not change the floor under it.
    if (uniforms.uOwn.value.x < 0) uniforms.uOwn.value.set(...ownNumber(room.measures));
    balance(options);
    [boxes, door] = [cut.works, doorNumbers(room.plan.passage)];
    uniforms.uDoor.value.set(...door);
    // The way people take round a bench is worn into the floor; where there is none, they walk straight through.
    standNumbers(traced.pieces.some(({ stuff }) => stuff === "seat") ? benchesOf(room.plan) : []).forEach((one, i) => uniforms.uStands.value[i].set(...one));
    // The light may have been made before a room had a service door: there is none without its lever.
    const lever = traced.pieces.some(({ stuff, at }) => stuff === "plate" && Math.round(at[0] / 10) === LEVER);
    uniforms.uLeaf.value.set(...leafNumbers(lever ? leafOf(room.plan, options.plaques) : null));
    pipesOf(broken).forEach((one, i) => uniforms.uPipes.value[i].set(...one));
    uniforms.uFitted.value = room.plan.building !== false;
    const lots = [uniforms.uOwn.value.x, uniforms.uOwn.value.y] as const, loose = looseOf(room.plan, options.plaques, lots, platesAmong(traced.pieces, "socket"), options.floor === "mirror");
    marks = { mended: marksOf(room.plan, options.plaques, lots, platesAmong(traced.pieces, "switch"), options.passage === "painted", loose), loose };
    age(options.worn);
    const { index, ...traces } = tracePieces([...tracesOf(room.plan, options.plaques, lots, platesAmong(traced.pieces), loose, marks.mended), ...allAlong(room.plan, options.plaques, lots)]);
    worn.geometry = once(new THREE.BufferGeometry()).setIndex(index);
    for (const [name, n] of [["position", 3], ["on", 3], ["what", 4]] as const) worn.geometry.setAttribute(name, new THREE.BufferAttribute(traces[name], n));
    scene.add(worn);
    glasses = garden ? glassOf(room.plan, options) : [];
    const glass = glassNumbers(glasses, SUN_WAY);
    for (const [name, rows] of [["uGlassAt", glass.at], ["uGlassWay", glass.way], ["uGlassBars", glass.bars], ["uGlassRow", glass.row]] as const) rows.forEach((row, i) => uniforms[name].value[i].set(...row));
    garden?.glaze(traced.pieces.filter((p) => p.stuff === "window"), room.plan);
    const slats = farSlats(traced);
    lining.uSlats.value = slats ? numbers(slats.values, FAR_ROWS, slats.count) : nothing;
    if (slats) uniforms.uLining.value.set(slats.first, slats.half, slats.high, slats.count);
    castSun();
    const own = (words: (of: Kind) => readonly string[], material: THREE.RawShaderMaterial) => {
      dressed.push({ material, words });
      return once(material);
    };
    const add = (group: Group, some: DrawnPiece[], its?: Record<string, THREE.IUniform>) => {
      if (some.length === 0) return;
      const shape = shapeOf(some, outer);
      const paints = paintsOf(group, kind);
      const paint = (when: keyof typeof paints) => own((of) => paintsOf(group, of)[when], surface(wordsOf(kind, paints[when]), its));
      const put = (into: THREE.Scene, paint: THREE.Material, order: number) => {
        const mesh = new THREE.Mesh(shape, paint);
        mesh.matrixAutoUpdate = false;
        mesh.renderOrder = order;
        into.add(mesh);
        return mesh;
      };
      // How near everything is goes first, in the same drawing: a second one would have the card put the whole picture away and fetch it again.
      put(scene, nearMaterial, -1);
      drawn.push({ mesh: put(scene, nearMaterial, 0), early: paint("early"), walked: paint("walked"), still: paint("still") });
      put(dullScene, nearMaterial, -1);
      if (group === "floor") put(dullScene, own(() => ["DULL"], surface(wordsOf(kind, ["DULL"]))), 0);
    };
    /** Sets the room's benches down: one mesh, drawn once for each of them. */
    const seat = (many: number) => {
      if (!kind.words.BENCHES || many === 0) return;
      const oaken = kind.words.OAKEN === 1;
      const { place, normal, on, index } = oaken ? oakShape() : benchShape();
      const shape = once(new THREE.InstancedBufferGeometry());
      for (const [name, values] of [["position", place], ["normal", normal], ["on", on]] as const) shape.setAttribute(name, new THREE.BufferAttribute(new Float32Array(values), 3));
      shape.setIndex(index);
      shape.instanceCount = many;
      const lit = benchLight(pieces, oaken ? OAK : LEATHER);
      benched.uBenchLit.value = numbers(lit.values, lit.rows, lit.wide);
      const put = (into: THREE.Scene, paint: THREE.Material, order: number) => {
        const mesh = new THREE.Mesh(shape, paint);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.renderOrder = order;
        into.add(mesh);
        return mesh;
      };
      const [near, walked] = [once(benchNear(kind)), own(() => [], benchPaint(kind, []))];
      put(scene, near, -1);
      drawn.push({ mesh: put(scene, near, 0), early: walked, walked, still: own(() => ["STILL"], benchPaint(kind, ["STILL"])) });
      put(dullScene, near, -1);
    };
    const parts = covedOf(pieces).filter((p) => !unseen(p)), corners = outerCorners(parts), outer = new Map(parts.map((p, i) => [p, corners[i]]));
    /** Hangs one work, or with -1 the room itself. */
    const hang = (work: number, its?: Record<string, THREE.IUniform>) => {
      const some = parts.filter((p) => p.work === work).map((piece) => ({ piece, group: groupOf(piece, room.plan.rooms[0].h) }));
      for (const group of groups) add(group, some.filter((one) => one.group === group).map(({ piece }) => piece), its);
    };
    hang(-1);
    seat(benchesOf(room.plan).length);
    sky.glaze(traced.pieces.filter((p) => p.stuff === "pane"), roof, room.plan.passage?.h ?? 0);
    // The works' small pictures, for the floor and the lacquer to show.
    const side = plan.small(room.works.length, silvered());
    const map = once(new THREE.DataArrayTexture(new Uint8Array(side * side * 4 * Math.max(1, room.works.length)).fill(120), side, side, Math.max(1, room.works.length)));
    map.colorSpace = THREE.SRGBColorSpace;
    map.generateMipmaps = true;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.anisotropy = Math.min(8, setup.sharp);
    map.needsUpdate = true;
    uniforms.uSmall.value = map;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = side;
    small = { map, side, pen: canvas.getContext("2d", { willReadFrequently: true })! };
    const cards = once(new THREE.CanvasTexture(room.plaques));
    cards.colorSpace = THREE.SRGBColorSpace;
    cards.anisotropy = setup.sharp;
    uniforms.uCard.value = cards;
    for (const { cell } of room.works.slice(0, 1)) uniforms.uCardFine.value = (0.7 * room.plaques.width * (cell.u1 - cell.u0)) / cell.size[0];
    hung = room.works.map((work, index) => {
      const cell = work.cell;
      const p = room.plan.placements[index];
      const its: Record<string, THREE.IUniform> = {
        uWork: { value: index },
        uPicture: { value: nothing },
        uCell: { value: new THREE.Vector4(...labelAt(cell)) },
        uHalf: { value: new THREE.Vector2(p.w / 2, p.h / 2) },
        uSheet: { value: new THREE.Vector2(...room.boxes[index].sheet) },
        uFacing: { value: new THREE.Vector3(p.nx, 0, p.nz) },
        uBar: { value: 0 },
        uGlassy: { value: 0 },
        uWood: { value: 0 },
        uStain: { value: new THREE.Vector4() },
        uCut: { value: new THREE.Vector4() },
        uGilt: { value: new THREE.Vector4() },
        uSides: { value: new THREE.Vector4() },
        uPainted: { value: 0 },
      };
      hang(index, its);
      return { work, index, own: its, shown: null };
    });
    void paint(options);
    stickers = [];
    [letters, ...twins].forEach((place, i) => {
      if (room.sticker) {
        const { mesh, map: words } = room.sticker;
        const many = new THREE.InstancedMesh(mesh.geometry, own(() => ["MANY"], letter(words, [1, 1, 1], true, i - 1)), mesh.instanceMatrix.count);
        many.instanceMatrix = mesh.instanceMatrix;
        many.frustumCulled = false;
        stickers.push({ many, mesh });
        place.add(many);
      }
      for (const decal of room.decals) {
        // A mirror moves its corners alone: cut into small squares it is broken at the joints overhead, and bends, as the wall it is on does.
        const { width, height } = (decal.geometry as THREE.PlaneGeometry).parameters;
        const mesh = new THREE.Mesh(i ? once(new THREE.PlaneGeometry(width, height, 72, 12)) : decal.geometry, own(() => [], letter(decal.map, decal.tint, false, i - 1)));
        mesh.matrixAutoUpdate = false;
        mesh.matrix.copy(decal.matrix);
        mesh.frustumCulled = i === 0;
        place.add(mesh);
      }
    });
    scene.add(letters, ...twins);
    stale = roundDue = true;
  }
  let stickers: { many: THREE.InstancedMesh; mesh: THREE.InstancedMesh }[] = [];

  let walkedAt = -Infinity; // when the visitor was last found on their way
  const triangle = keep(new THREE.InstancedMesh<THREE.BufferGeometry, THREE.Material>(keep(new THREE.BufferGeometry()), nearMaterial, 1));
  triangle.frustumCulled = false;
  triangle.setMatrixAt(0, new THREE.Matrix4());
  for (const [name, n] of Object.entries({ position: 3, uv: 2, normal: 3, at: 2, light: 2, disc: 3, info: 1, near: 4, size: 2, beyond: 3, askew: 3 })) triangle.geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * n), n));
  triangle.geometry.getAttribute("position").array.set([-1, -1, 0, 3, -1, 0, -1, 3, 0]);
  const later = (time: number) => new Promise((go) => setTimeout(go, time));
  let link = () => {};
  const linked = new Promise<void>((yes) => (link = yes));
  /**
   * Uses a program for the first time, for a single dot. Only then does the graphics card make its own code of it, and nothing new is shown
   * meanwhile: on a Mac for a second, when the look came on with all of its programs at once. So each is used by itself before the look needs
   * it, and while the visitor stands still, if they do; who does not see the room yet need not be spared. The code is made for one kind of
   * picture alone: this one is as the real ones are.
   */
  async function use(material: THREE.Material, lot: number) {
    if (lot === 0) link();
    const { DULL, STILL, MIRRORS } = (material as THREE.RawShaderMaterial).defines;
    const walks = moving?.samples ?? edges(renderer.getDrawingBufferSize(page).x * page.y);
    // What the room looks like from its middle has no smoothed edges (lookRound).
    for (const samples of DULL || STILL ? [0] : lot === 0 || MIRRORS ? [walks, 0] : [walks]) {
      const since = performance.now();
      // Those of the picture at rest are for who stands: whoever walks on and on is not held up for them. And who walks is asked for: by the last picture of the walk alone, one that took long would
      // have it that they stand.
      const stands = () => {
        const at = performance.now();
        if (setup.moves()) walkedAt = at;
        return setup.leads() || at - walkedAt >= STANDS || (lot < 2 && at - since >= WAITS);
      };
      do await later(setup.leads() ? 0 : TURN);
      while (!gone && !stands());
      if (gone) return;
      const into = new THREE.WebGLRenderTarget(1, 1, DULL ? PACKED : { type: THREE.HalfFloatType, samples });
      triangle.material = material;
      renderer.setRenderTarget(into);
      renderer.render(triangle, flatCamera);
      renderer.setRenderTarget(null);
      into.dispose();
      const done = fence(renderer);
      while (!done()) await later(setup.leads() ? 0 : TURN / 2);
    }
  }
  // One material for each program is kept for as long as the look is: whatever is hung later finds its own made.
  const kits = kitsOf(
    programs,
    (of: Kind, lot) => {
      const all = lotsOf(of, groups)[lot].map((words) => surface(words));
      if (lot === 0) all.push(...[true, false].map((many) => letter(nothing, [1, 1, 1], many, -1, of)));
      if (of.words.BENCHES && lot === 0) all.push(benchNear(of), benchPaint(of, []));
      if (of.words.BENCHES && lot === 2) all.push(benchPaint(of, ["STILL"]));
      return all.map(keep);
    },
    use,
  );
  let there = 0; // the last lot of its programs that is there for the room as it is
  let asked: Promise<boolean> | null = null; // the one after it
  let trying = false; // a picture is timed, and nothing is to be begun beside it
  /** Whether such a lot is there. It is begun when it is first asked for. */
  function has(lot: number): boolean {
    if (there >= lot) return true;
    if (trying || !kits.wants(kind)) return false; // another floor is on its way, and would have it refused
    const coming = kits.made(kind, lot);
    if (coming === asked) return false;
    asked = coming;
    const come = (all: boolean) => {
      if (!all || gone || coming !== asked) return;
      there = lot;
      setup.changed();
    };
    coming.then(come, () => undefined);
    return false;
  }
  /** Everything that hangs here changes over to the programs of another kind of room, which has them up to this lot by now. */
  function dress(next: Kind, lot: number) {
    kind = next;
    there = lot;
    asked = null;
    for (const { material, words } of dressed) {
      material.defines = wordsOf(kind, words(kind));
      material.needsUpdate = true;
    }
  }
  let laying = 0;
  /**
   * Lays a floor, and hangs the mirrors. Its picture may have to come first, and programs that know such a room: until all of it is there the
   * room stays as it is, and then everything changes in the same picture. Of several wishes only the last counts. The paint and the polish of
   * the floor that lies there are numbers, and follow the finger whatever is being made, as long as it stays as dull or as shiny as its programs know it.
   */
  async function lay(options: RoomOptions, { tone, rough, mirrors: shine, grain }: Made, mirrors: Mirrors): Promise<void> {
    const mine = (laying += 1);
    const { floor } = options;
    const i = STUFFS.indexOf("floor");
    const paints = () => {
      uniforms.uTone.value[i].set(...tone, rough);
      uniforms.uFine.value[i].set(shine, grain);
      stale = roundDue = true;
    };
    const scan = scanFor(floor, tone);
    if (floor === laid && raysIn(options).floor === kind.rays.floor && scans.get(scan.file) === uniforms.uFloor.value) paints();
    const wanted = kindFor(options);
    // A room that has lost its last mirror goes on with the programs it has.
    if (Object.entries(wanted.words).every(([word, value]) => kind.words[word] === value)) wanted.words = kind.words;
    const next = JSON.stringify(wanted) === JSON.stringify(kind) ? kind : wanted;
    kits.want(next);
    // What is all there is laid at once.
    if (next !== kind || !scans.has(scan.file)) {
      const lots = next === kind ? [] : [0, 1].map((lot) => kits.made(next, lot));
      const all = await Promise.all([scanOf(scan), ...lots]).then(([, ...made]) => made.every(Boolean), (error) => console.error("The floor did not come:", error));
      if (!all && !gone && mine === laying) {
        // The room stays as it is, and what it still waits for is begun after all.
        kits.want(kind);
        setup.changed();
      }
      if (!all || gone || mine !== laying) return;
      setup.changed();
    }
    if (next !== kind) dress(next, 1);
    laid = floor;
    uniforms.uFloor.value = scans.get(scan.file)!;
    [mirrors.floor, mirrors.ceiling].forEach((leaves, k) => uniforms.uMirror.value[k].set(...(leaves ?? [0, 0, 0]), leaves ? 1 : 0));
    paints();
  }

  /** The paints, the woods and the works' surface, which are numbers only. Done once the floor and the mirrors are there as well. */
  function paint(options: RoomOptions): Promise<void> {
    const stuffs = madeOf(options);
    STUFFS.forEach((stuff, i) => {
      if (stuff === "floor") return;
      const { tone, rough, mirrors, grain } = stuffs[stuff];
      uniforms.uTone.value[i].set(...tone, rough);
      uniforms.uFine.value[i].set(mirrors, grain);
    });
    const edge = CANVAS_EDGES[options.canvasEdge].colour;
    // The sides of a canvas as a mirror shows them: in their own colour, or the picture carried round.
    const side = STUFFS.indexOf("side");
    if (edge) uniforms.uTone.value[side].set(...amounts(edge), stuffs.side.rough);
    uniforms.uFine.value[side].y = edge ? 0 : 1;
    // And a label as grey as it is on a dark wall.
    uniforms.uTone.value[STUFFS.indexOf("card")].set(...labelTone(stuffs), stuffs.card.rough);
    for (const { work, own } of hung) {
      const { frame } = work;
      own.uBar.value = frame.bar;
      own.uGlassy.value = behindGlass(options.surface, frame, work) ? 1 : 0;
      const cut = "make" in frame ? frame : null;
      own.uWood.value = frame.key === "oak" || cut?.wood ? 1 : 0;
      if (cut) {
        // The program lays the scan of oak over it, which has a tone of its own.
        own.uStain.value.set(...(cut.wood ? (cut.tone.map((v, k) => v / SCANNED[k]) as Triple) : cut.tone), cut.rough);
        own.uCut.value.set(CUTS[cut.make], cut.gap || cut.slip || 0, cut.lot, cut.sunk);
        own.uGilt.value.set(...(cut.leaf ?? YELLOW), cut.leaf ? 1 : 0);
      } else {
        // The room's programs may know such frames from before: then this one is the room's again.
        own.uStain.value.set(...stuffs.frame.tone, stuffs.frame.rough);
        own.uCut.value.set(0, 0, 0, 0);
        own.uGilt.value.set(0, 0, 0, 0);
      }
      if (edge) own.uSides.value.set(...amounts(edge), 1);
      else own.uSides.value.set(0, 0, 0, 0);
    }
    stale = true;
    return lay(options, stuffs.floor, mirrorsOf(options));
  }

  /** The camera's white. It goes by a number of the showroom's own as well, which is known only when the room is. */
  function balance(options: RoomOptions) {
    if (!look) return;
    const { white, cast } = cameraFor(asSeen(options, setup.garden), look, setup.felt, uniforms.uOwn.value.x / 127.5 - 1);
    uniforms.uCast.value.set(...cast);
    uniforms.uBalance.value.copy(whiteBalance(white));
    uniforms.uUnbalance.value.copy(uniforms.uBalance.value).invert();
  }

  /** The lamps, the sky and the camera as the owner has them. `customising`: they are likely to change again. */
  function wear(options: RoomOptions, customising: boolean): Promise<void> {
    options = asSeen(options, setup.garden);
    look = photoLook(options);
    layeredFrom.elements.fill(0); // what is outside is looked at anew, in this light
    if (customising !== keepSheets) {
      keepSheets = customising;
      if (!customising) {
        for (const pair of sheets.values()) for (const map of pair) map.dispose();
        sheets.clear();
      }
    }
    look.strip.forEach((one, i) => uniforms.uStripLit.value[i].set(...one));
    uniforms.uLensLit.value.set(...look.lens);
    uniforms.uSkyLit.value.set(...look.seenSky);
    uniforms.uAfter.value.set(...look.afterglow);
    sky.uniforms.uBare.value = inMirror.uBare.value = look.bare;
    // Whoever comes in by day, or makes the evening one, has the first of the clouds before the sun.
    if (look.sun[1] > 0 && uniforms.uSunLit.value.y <= 0) [came, shone] = [performance.timeOrigin + performance.now(), -1];
    uniforms.uSunLit.value.set(...look.sun);
    uniforms.uAloft.value.set(...barsOf(look.sun[1] > 0, whiteMetal(options)));
    uniforms.uRails.value.set(...railsOf(whiteMetal(options)));
    uniforms.uHaze.value = look.haze;
    garden?.light(options.mood, options.season, options.outside);
    const { open, usual, deep, dim, works } = cameraFor(options, look, setup.felt);
    opened = open;
    deepened = deep;
    dimmed = dim;
    uniforms.uHeld.value = works;
    worn.material.uniforms.uPaint.value.set(...madeOf(options).wall.tone);
    age(options.worn);
    benched.uBlack.value = look.sun[1] > 0 && !kind.words.OAKEN ? works ** 1.6 : 1;
    // A camera opened for dark walls would show the sky at night as bright as a screen: it is held back as the works are, and the garden with it.
    if (look.sun[1] <= 0) for (const lit of [uniforms.uSkyLit, uniforms.uAfter, ...(garden ? [garden.lit] : [])]) lit.value.multiplyScalar(works);
    uniforms.uUsual.value = usual;
    sign.uniforms.uShines.value = usual * SHINES[look.sun[1] > 0 ? "day" : "evening"];
    balance(options);
    film.uniforms.uGlow.value = look.glow;
    half.uniforms.uBeyond.value = look.beyond;
    film.uniforms.uCorners.value = look.corners;
    return Promise.all([mixLights(), options.mood === "spotlight" ? null : clouds(), look.sun[1] > 0 ? dawns() : null]).then(() => undefined);
  }

  /** A work's picture as the room holds it just now, sharper or duller as the visitor comes and goes. */
  function picture(index: number, map: THREE.Texture | null) {
    const one = hung[index];
    if (!one || !map || one.shown === map) return;
    const first = one.shown === null;
    one.shown = map;
    one.own.uPicture.value = map;
    if (first && small && map.image) {
      const { pen, side, map: layers } = small;
      pen.setTransform(1, 0, 0, -1, 0, side);
      pen.drawImage(map.image as CanvasImageSource, 0, 0, side, side);
      const dots = pen.getImageData(0, 0, side, side).data;
      (layers.image.data as Uint8Array).set(dots, index * side * side * 4);
      one.own.uPainted.value = one.work.flat ? 0 : one.work.oil ? 1 : painted(dots);
      layers.needsUpdate = true;
      roundDue = true;
    }
    stale = true;
  }

  // ---------------------------------------------------------------- drawing

  const outer = { uOuter: { value: nothing as THREE.Texture }, uOuts: { value: false } };
  const film = pass(S.FILM_FRAGMENT, {
    ...outer,
    uStill: { value: null },
    uMoving: { value: null },
    uAround: { value: null },
    uMoves: { value: 1 },
    uWalked: { value: new THREE.Vector2(1, 1) },
    uGlow: { value: 0.03 },
    uLines: { value: new THREE.Vector3() },
    uCorners: { value: 0.1 },
    uAspect: { value: 1.5 },
    uBalance: uniforms.uBalance,
    uUnbalance: uniforms.uUnbalance,
    uOpen: uniforms.uOpen,
    uDeep: uniforms.uDeep,
  });
  const plaster = pass(S.PLASTER_FRAGMENT, {});
  const cloudy = pass(S.CLOUDS_FRAGMENT, { uFrom: { value: null } });
  const { uRoof, uPanes, uRim, uBars, uGlazed, uHigh, uSunWay, uOwn } = uniforms;
  const lets = pass(S.LETS_FRAGMENT, { uRoof, uPanes, uRim, uBars, uGlazed, uOwn, uSunWay });
  const patch = pass(S.PATCH_FRAGMENT, { uRoof, uHigh, uSunWay, uDisc: { value: null }, uLets: { value: null }, uHaze: { value: MOODS.daylight.haze } });
  const average = pass(S.AVERAGE_FRAGMENT, { uNow: { value: null }, uBefore: { value: nothing as THREE.Texture }, uShare: { value: 1 } });
  // Most cards add one picture to the sum of those before it by themselves: then that sum is held once, not twice.
  const fine = renderer.extensions.has("EXT_color_buffer_float");
  const adds = fine && renderer.extensions.has("EXT_float_blend");
  const laidOver = { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ConstantAlphaFactor, blendDst: THREE.OneMinusConstantAlphaFactor };
  if (adds) Object.assign(average, laidOver);
  // What the ordinary look showed last, laid over this one: the same program, in the screen's own colours.
  const last = Object.assign(pass(S.AVERAGE_FRAGMENT, { uNow: { value: null }, uBefore: { value: null }, uShare: { value: 1 } }), laidOver);
  const summed = () => sums[count % sums.length].texture;
  const { uMoving, uMoves } = film.uniforms;
  const half = pass(S.HALF_FRAGMENT, { ...outer, uMoving, uMoves, uOpen: uniforms.uOpen, uBeyond: { value: 0 }, uFrom: { value: null }, uStep: { value: new THREE.Vector2() }, uShare: { value: new THREE.Vector4() }, uPressed: { value: true } });
  const gather = pass(S.GATHER_FRAGMENT, { uPacked: { value: null }, uSeen: { value: null }, uFar: { value: null }, uSees: { value: new THREE.Matrix4() }, uWays: { value: new THREE.Matrix3() }, uEye: uniforms.uEye, uTall: { value: 1 } });
  const spread = pass(S.SPREAD_FRAGMENT, { uPacked: gather.uniforms.uPacked, uPresses: { value: 0 } });
  // The glow round what is bright: the picture halved again and again, and put together from the smallest up; and each lamp's own glare.
  const wider = adding(pass(S.WIDER_FRAGMENT, { uFrom: { value: null }, uStep: { value: new THREE.Vector2() } }));
  const halves = [0, 1, 2, 3, 4, 5, 6, 7].map(() => keep(new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false })));
  film.uniforms.uAround.value = halves[0].texture;
  const { uEye, uHung, uLensLit } = uniforms;
  const glare = keep(adding(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.GLARE_VERTEX, fragmentShader: S.GLARE_FRAGMENT, uniforms: { uHung, uLensLit, uOpen: { value: 0 }, uEye, uFrom: half.uniforms.uFrom, uMoving, uMoves, uSeen: { value: new THREE.Matrix4() }, uTall: { value: new THREE.Vector2() }, uShare: { value: 1 } }, depthTest: false, depthWrite: false })));
  const glares = new THREE.Mesh(whole, glare);
  glares.frustumCulled = false;
  const dazzle = new THREE.Scene();
  dazzle.add(glares);
  // And the lit edge of the pane in each lamp's mouth, for the glow.
  const edge = keep(adding(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.EDGE_VERTEX, fragmentShader: S.EDGE_FRAGMENT, uniforms: { uHung, uLensLit, uEye, uFrom: glare.uniforms.uFrom, uMoving, uMoves, uSeen: glare.uniforms.uSeen, uDots: { value: new THREE.Vector2() }, uShare: { value: 1 } }, side: THREE.DoubleSide, depthTest: false, depthWrite: false })));
  let moving: THREE.WebGLRenderTarget | null = null;
  let layer: THREE.WebGLRenderTarget | null = null; // what is seen through the glass
  let layered = 0; // when that was drawn last
  const layeredFrom = new THREE.Matrix4(); // and from where
  let looks = 0; // and, of a photographed garden, the how many-th look from there
  let glowed = 0; // when the glow was
  let shot: THREE.WebGLRenderTarget | null = null;
  let sums: THREE.WebGLRenderTarget[] = [];
  let count = 0; // how many pictures the still one is made of
  let turn = 0; // and how many have been drawn for it: more, where the sun has come or gone over it
  let [held, following] = [1, false]; // how much of the sun is in it, and whether it is being brought to what the sun is by now
  let most = plan.pictures;
  let stale = true; // something other than the visitor has changed since the last picture
  let openNow = 1;
  const seenFrom = new THREE.Matrix4();
  const nowFrom = new THREE.Matrix4();
  const size = new THREE.Vector2();
  const cleared = new THREE.Color();

  const fits = (target: THREE.WebGLRenderTarget | null, w: number, h: number) => target !== null && target.width === w && target.height === h;

  /** Everything that hangs here as the next picture of it is drawn. */
  function clothe(paintOf: (one: (typeof drawn)[number]) => THREE.Material) {
    for (const one of drawn) one.mesh.material = paintOf(one);
    for (const { many, mesh } of stickers) many.count = mesh.count;
    twins.forEach((twin, i) => (twin.visible = uniforms.uMirror.value[i].w > 0));
  }
  function render(camera: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget, what: THREE.Scene, atRest = false) {
    clothe(({ early, walked, still }) => (atRest ? still : there > 0 ? walked : early));
    camera.updateMatrixWorld();
    uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    uniforms.uDot.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / (target.height * camera.zoom);
    seenDull.uDullDot.value.set(1 / target.width, 1 / target.height);
    const clears = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(target);
    renderer.getClearColor(cleared);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    renderer.setClearColor(cleared, alpha);
    renderer.render(what, camera);
    renderer.autoClear = clears;
  }

  const laidOut = pass(S.ROUND_FRAGMENT, { uBox: { value: null }, uNear: { value: false }, uShut: { value: false }, uHole: { value: new THREE.Vector4() }, uUp: { value: 0 }, uSunny: { value: false }, uTone: uniforms.uTone, uSkyLit: uniforms.uSkyLit, uUsual: uniforms.uUsual });
  let roundDue = true; // something in the room has another colour or another light than when it was last looked at from its middle
  let rounded = -Infinity;
  let lined: THREE.WebGLCubeRenderTarget | null = null; // what black lacquer shows until its own programs look for it
  /** What each room looks like all round from its middle, for its matt walls to mirror on a walk (glsl/round.ts). */
  function lookRound() {
    if (!mixed || !roof) return;
    roundDue = false;
    rounded = performance.now();
    const side = mixed.width, places = [mixed.viewport, mixed.scissor];
    const box = new THREE.WebGLCubeRenderTarget(ROUND_BOX, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const look = (into: THREE.WebGLCubeRenderTarget, x: number, y: number, z: number) => {
      const eye = new THREE.CubeCamera(0.05, 90, into);
      uniforms.uEye.value.copy(eye.position.set(x, y, z));
      uniforms.uDot.value = 2 / into.width;
      eye.update(renderer, scene);
      return eye.position;
    };
    // What shiny things show from there no wall sees in them. A mirror floor or ceiling is half the room.
    clothe(({ early, walked }) => (silvered() && there > 0 ? walked : early));
    uniforms.uRound.value = true;
    uniforms.uFrame.value = 0;
    laidOut.uniforms.uBox.value = box.texture;
    laidOut.uniforms.uSunny.value = uniforms.uSunLit.value.y > 0 && !silvered();
    renderer.getClearColor(cleared);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    const high = uniforms.uHigh.value.y / 2;
    roomsRound(roof).forEach(({ walls: [left, right, far, near], hole: [across, along, wide, long] }, i) => {
      uniforms.uMiddle.value[i].copy(look(box, (left + right) / 2, high, (far + near) / 2));
      uniforms.uReach.value[i].set((right - left) / 2, high, (near - far) / 2);
      uniforms.uRoundAt.value[i].set(((i + 0.5) * ROUND) / side, (side + ROUND / 2) / mixed!.height, (ROUND / 2 - 1) / side, (ROUND / 2 - 1) / mixed!.height);
      laidOut.uniforms.uHole.value.set(across - (left + right) / 2, along - (far + near) / 2, wide, long);
      laidOut.uniforms.uUp.value = high;
      for (let k = 0; k < 4; k += 1) {
        laidOut.uniforms.uNear.value = k % 2 === 1;
        laidOut.uniforms.uShut.value = k > 1;
        for (const place of places) place.set((i + 2 * k) * ROUND, side, ROUND, ROUND);
        run(laidOut, mixed, true);
      }
    });
    for (const place of places) place.set(0, 0, side, side);
    uniforms.uRound.value = false;
    // Black lacquer has the rooms as they are seen from the middle of the passage, lamps and all (glsl/passage.ts).
    if (kind.words.LACQUER && uniforms.uMirrored.value < 1) {
      lining.uLined.value = false;
      lining.uPassage.value = null;
      lined ??= new THREE.WebGLCubeRenderTarget(size.x * size.y > 600_000 ? 512 : 256, { type: THREE.HalfFloatType });
      const { y: top, z: south, w: north } = uniforms.uDoor.value;
      look(lined, 0, top / 2, (south + north) / 2);
      lining.uPassage.value = lined.texture;
      lining.uLined.value = true;
    }
    renderer.setClearColor(cleared, alpha);
    renderer.setRenderTarget(null);
    box.dispose();
  }

  let dullMet: THREE.WebGLRenderTarget | null = null; // what one dot in four meets in a dull mirror, how far off it is, and the lamps
  let dullShot: THREE.WebGLRenderTarget | null = null; // the same but for the lamps, as it can be read between its dots
  let dullSoft: THREE.WebGLRenderTarget | null = null; // the same, as blurred as such a mirror shows it
  /** Whether the floor is one of those glsl/dull.ts takes care of. */
  const dullLies = () => laid === "mirror" || uniforms.uTone.value[STUFFS.indexOf("floor")].w >= DULL_FROM;
  /** Before a picture on the move: what the dull floor in it mirrors, or a mirror floor. */
  function takeDull(camera: THREE.PerspectiveCamera, w: number, h: number) {
    const [a, b] = [Math.ceil(w / 2), Math.ceil(h / 2)];
    if (!fits(dullShot, a, b)) {
      for (const target of [dullMet, dullShot, dullSoft]) target?.dispose();
      dullMet = new THREE.WebGLRenderTarget(a, b, PACKED);
      dullShot = new THREE.WebGLRenderTarget(a, b, { count: 2, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
      dullShot.textures[1].format = THREE.RGFormat;
      dullSoft = new THREE.WebGLRenderTarget(a, b, { type: THREE.HalfFloatType, depthBuffer: false });
      seenDull.uDull.value = dullSoft.texture;
    }
    render(camera, dullMet!, dullScene);
    gather.uniforms.uWays.value.fromArray(waysFrom(camera.projectionMatrix.elements, camera.matrixWorld.elements)).transpose();
    gather.uniforms.uPacked.value = dullMet!.texture;
    spread.uniforms.uPresses.value = laid === "mirror" ? PRESSES : 0;
    run(spread, dullShot);
    gather.uniforms.uTall.value = TALL[laid];
    gather.uniforms.uSees.value.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    gather.uniforms.uSeen.value = dullShot!.textures[0];
    gather.uniforms.uFar.value = dullShot!.textures[1];
    run(gather, dullSoft);
  }

  // The clouds go by the clock on the wall: who comes back a minute later finds them a minute further on.
  const clock = () => (setup.calm() ? 0 : (Date.now() / 1000) % 86400);
  const dotsOf = ({ x, y }: THREE.Vector2, share: number) => ({ width: Math.ceil(x * share), height: Math.ceil(y * share) });
  /** Draws the garden as the mirror floor and the mirror ceiling show it, for a picture of the room with so many dots that comes next. */
  function mirrorGarden(camera: THREE.PerspectiveCamera, dots: THREE.Vector2, share: number) {
    if (!garden || !silvered()) return;
    const [floor, ceiling] = uniforms.uMirror.value;
    garden.mirror(camera, [floor.w > 0 ? 0 : null, ceiling.w > 0 ? uniforms.uHigh.value.y : null], dotsOf(renderer.getDrawingBufferSize(size), plan.garden), dotsOf(dots, plan.garden), share);
  }

  /** Draws what is seen through the glass, for the picture that is shown next. While pictures add up at rest it need not be new each time; `again`: they are finished. */
  function lookOut(camera: THREE.PerspectiveCamera, atRest: boolean, again: boolean) {
    const now = performance.now();
    if (atRest && !again && now - layered < OUTSIDE_GAP) return;
    camera.updateMatrixWorld();
    const seen = outside.filter((one) => one.seen(camera));
    // A garden that stands still, on a device it is too much for, is drawn once for each place it is seen from.
    // A photographed one is drawn so many times, each a part of a dot aside, and they are put together. While the wind blows each look is of another moment, and only the last few count.
    const [there, same] = [garden !== null && seen.includes(garden.outside), atRest && layeredFrom.equals(seenFrom)], stands = there && (!garden!.outside.moves() || (garden!.outside.photographed() && setup.calm()));
    const put = there && garden!.outside.photographed() ? LOOKS : 1;
    if (same && stands && looks >= put - 1) return;
    looks = same && put > 1 ? looks + 1 : 0;
    layeredFrom.copy(seenFrom);
    layered = now;
    outer.uOuts.value = seen.length > 0;
    if (seen.length === 0) return;
    // On the move with as many dots as the room itself has then: a garden is the dearest thing in the picture.
    if (atRest) renderer.getDrawingBufferSize(size);
    else size.set(moving!.width, moving!.height);
    const share = seen.some((one) => one.fine) ? plan.garden : plan.sky(size.x * size.y);
    const [w, h] = [Math.ceil(size.x * share), Math.ceil(size.y * share)];
    if (!layer || !fits(layer, w, h)) {
      layer?.dispose();
      layer = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false });
      looks = 0;
    }
    outer.uOuter.value = layer.texture;
    uniforms.uEye.value.setFromMatrixPosition(camera.matrixWorld);
    const clears = renderer.autoClear;
    renderer.autoClear = false;
    renderer.setRenderTarget(layer);
    renderer.getClearColor(cleared);
    const alpha = renderer.getClearAlpha();
    renderer.setClearColor(0x000000, 0);
    if (looks === 0) renderer.clear();
    renderer.setClearColor(cleared, alpha);
    const time = clock();
    for (const one of seen) one.draw(camera, layer, time, looks, stands ? looks : Math.min(looks, WINDY));
    renderer.autoClear = clears;
  }

  /** What the lens scatters of a picture, for `film` to lay over it: as wide a share of a large picture as of a small one. Round a lit strip it thins out more slowly than round all else. */
  function scatter(camera: THREE.PerspectiveCamera, picture: THREE.Texture, width: number, height: number) {
    const shares = glasses.length && look!.sun[1] > 0 ? veilOf(height, halves.length) : glowOf(height, halves.length - 1, look!.close);
    const used = halves.slice(0, shares.length);
    let [from, w, h] = [picture, width, height];
    glare.uniforms.uSeen.value.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    for (const [k, target] of used.entries()) {
      const [a, b] = [Math.max(1, w >> 1), Math.max(1, h >> 1)];
      const share = shares[k] / (shares[k - 1] ?? 1);
      if (!fits(target, a, b)) target.setSize(a, b);
      half.uniforms.uFrom.value = from;
      half.uniforms.uPressed.value = k === 0;
      half.uniforms.uShare.value.set(share, share, share, k === 0 ? 1 / used.length : 1);
      half.uniforms.uStep.value.set(1 / w, 1 / h);
      run(half, target);
      // By day the lamps burn at a twelfth, and what their edges scatter is lost in the light of the sky.
      if (k === 0 && look!.lens[1] > 0 && !(look!.sun[1] > 0)) {
        edge.uniforms.uDots.value.set(a / 2, b / 2);
        edge.uniforms.uShare.value = shares[0] * look!.glow * glare.uniforms.uShare.value;
        run(edge, target, true, glares.geometry);
      }
      [from, w, h] = [target.texture, a, b];
    }
    const clears = renderer.autoClear;
    renderer.autoClear = false;
    for (let k = used.length - 1; k > 0; k -= 1) {
      wider.uniforms.uFrom.value = used[k].texture;
      wider.uniforms.uStep.value.set(1 / used[k].width, 1 / used[k].height);
      run(wider, used[k - 1]);
    }
    if (look!.lens[1] > 0) {
      const p = camera.projectionMatrix.elements;
      glare.uniforms.uFrom.value = picture;
      glare.uniforms.uTall.value.set(1 / p[0], 1 / p[5]);
      renderer.render(dazzle, flatCamera);
    }
    renderer.autoClear = clears;
  }

  /** Puts the picture on the screen: `moves` is how much of the moving one is still shown over the one at rest; `again`: it is the finished one, shown before. */
  function show(camera: THREE.PerspectiveCamera, moves: number, again = false) {
    lookOut(camera, again || count > 0, again);
    const now = performance.now();
    const still = count > 0 ? summed() : stood?.picture;
    uMoving.value = moving!.texture;
    uMoves.value = moves;
    film.uniforms.uStill.value = still ?? moving!.texture;
    if (look && look.glow > 0 && (!again || now - glowed > GLOW_GAP)) {
      glowed = now;
      // Of both pictures, as long as both are shown: a lamp's glare that changed over at once would give the moment away.
      if (still && moves < 1) scatter(camera, still, sums[0].width, sums[0].height);
      else scatter(camera, moving!.texture, moving!.width, moving!.height);
    }
    film.uniforms.uWalked.value.set(moving!.width, moving!.height);
    renderer.getDrawingBufferSize(size);
    film.uniforms.uAspect.value = size.x / size.y;
    run(film, null);
    if (leaving) leaves(leaving);
  }
  let leaving: { picture: THREE.Texture; from: THREE.Matrix4; comes: () => number } | null = null; // the ordinary look's last picture, while it still shows
  /** It goes softly for whoever stands still, and at once as they move. */
  function leaves({ picture, from, comes }: NonNullable<typeof leaving>) {
    last.uniforms.uNow.value = picture;
    last.blendAlpha = from.equals(seenFrom) ? 1 - comes() : 0;
    if (last.blendAlpha > 0) return run(last, null, true);
    picture.dispose();
    leaving = null;
  }
  let stops = 0; // when the first picture of the one at rest was made
  const movesNow = () => lingers(count, performance.now() - stops);
  let stood: { picture: THREE.Texture; much: number; from: THREE.Matrix4 } | null = null; // the picture at rest that the visitor walks away from, how much of it was on show, and from where
  /** How much of a walk's own picture is shown. A walk begins by less than a dot a picture, and what was seen at rest, put aside with the first of them, was seen to change: so it goes as the view leaves it. */
  function goes(camera: THREE.PerspectiveCamera): number {
    if (!stood) return 1;
    const p = camera.projectionMatrix.elements;
    const back = stood.from.clone().invert();
    const off = [-0.8, 0, 0.8].map((at) => {
      const q = new THREE.Vector3(at, at, p[14] / 2 - p[10]).applyMatrix4(back).applyMatrix4(seenFrom);
      return Math.hypot((q.x - at) * size.x, (q.y - at) * size.y) / 2;
    });
    const left = stood.much * (1 - Math.max(...off) / LEAVES);
    if (left <= 0) stood = null;
    return Math.min(1, 1 - left);
  }

  /** What the camera does for what is in the picture. By day it closes, by so many stops, where that is mostly sky or sunlit floor. In a dark room it opens, from 0 to 1, where no lit work is in it. */
  function asks(camera: THREE.PerspectiveCamera): [number, number] {
    if (!roof || !look || (look.sun[1] <= 0 && dimmed <= 0)) return [0, 0];
    camera.updateMatrixWorld();
    const m = camera.matrixWorld.elements;
    const high = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom;
    const view: View = { eye: [m[12], m[13], m[14]], ahead: [-m[8], -m[9], -m[10]], right: [m[0], m[1], m[2]], up: [m[4], m[5], m[6]], half: [high * camera.aspect, high] };
    const mirrors: [boolean, boolean] = [uniforms.uMirror.value[0].w > 0, uniforms.uMirror.value[1].w > 0];
    if (dimmed > 0) return [0, dimmed * widensFor(view, boxes, door, roof.high[1], mirrors)];
    // No further than a sunlit cloud asks for: under tinted glass it is not so bright.
    const most = Math.log2(0.62 * look.seenSky[1] * look.bare) + opened;
    return [Math.min(Math.max(0, most), closesFor(view, roof, SUN_WAY, glassBright(view, glasses, SUN_WAY, roof.walls, through), mirrors, through)), 0];
  }

  let [shut, wide] = [0, 0]; // how far it has closed for that by now, and opened
  let shutAt = 0;
  let before: number[] = new THREE.Matrix4().elements.slice(); // where the camera was then
  /** It takes a moment over it, as an eye does, so nobody sees it happen. A view that is not the last one's next step starts with it done. */
  function adapts(camera: THREE.PerspectiveCamera, open: number) {
    const wanted = asks(camera);
    const now = performance.now();
    const step = now - shutAt;
    const m = camera.matrixWorld.elements;
    const steps = step < 400 && m[8] * before[8] + m[9] * before[9] + m[10] * before[10] > 0.85 && Math.hypot(m[12] - before[12], m[14] - before[14]) < 0.8 && !setup.calm();
    [shut, wide] = [shut, wide].map((is, i) => (steps ? is + (wanted[i] - is) * (1 - Math.exp(-step * 0.0035)) : wanted[i]));
    shutAt = now;
    before = m.slice();
    const more = WIDE.stops * wide;
    uniforms.uOpen.value = opened + Math.log2(open) - shut + more;
    uniforms.uShows.value = 2 ** uniforms.uOpen.value;
    uniforms.uDeep.value = deepened * WIDE.deep ** wide;
    // What burns out glares no wider for it: the lamps and the strips are as bright as they were.
    glare.uniforms.uOpen.value = uniforms.uOpen.value - more;
    glare.uniforms.uShare.value = 2 ** -more / look!.glow;
    film.uniforms.uLines.value.set(...look!.lines).multiplyScalar(2 ** -more);
  }

  // When the visitor came into this day, and how many seconds later it was last asked how the sun shines. A room by lamplight has a clock too: from 1970 on, each step cost seconds.
  let [came, shone] = [performance.timeOrigin + performance.now(), -1];
  let [through, passed] = [1, 0]; // how much of it the clouds let by, and how far their rims have gone on
  /** For how many seconds the visitor has been in this day. Who asked for stillness has it as it is at first. */
  const since = () => (setup.calm() ? 0 : (Date.now() - came) / 1000);
  /**
   * The clouds take some of the sun and give it back. The picture at rest is begun with what there is of it then, and brought to what it is later (`strays`); who walks on sees the sun come
   * to that, no faster than it ever does. Some haze there always is, and a cloud is nowhere as thick as beside it: least evenly while its rim goes by.
   */
  function shines() {
    const now = since();
    const [wanted, step] = [sunBy(now), Math.min(Math.max(now - shone, 0), 0.1)];
    through = shone < 0 ? wanted : through + Math.min(Math.max(wanted - through, -0.12 * step), 0.12 * step);
    passed += step;
    shone = Math.max(now, 0);
    uniforms.uSunLit.value.set(...look!.sun).multiplyScalar(through);
    uniforms.uThrown.value.makeTranslation(...thrownMore(look!.lights.sun, through, setup.felt.sun));
    if (garden) garden.share.value = through;
    uniforms.uHazy.value = 0.12 + 0.7 * (1 - through);
    uniforms.uPasses.value.set(0.12 + 1.2 * Math.max(0, 1 - through) * Math.max(0, through - 0.64), 0.17 * passed);
  }

  let mirrored: (() => number) | null = null;
  /** How much of what the room mirrors there is in the next picture. Its programs are begun with the look's first one. */
  function mirrors(): number {
    if (!has(1)) return 0;
    mirrored ??= softly(COMES);
    return mirrored();
  }

  /** One picture while the visitor moves. `open`: how far their eye has opened up in the dark. `share`: how many of the page's dots each way it is drawn with; `thrift`: and that is not few enough. */
  function move(camera: THREE.PerspectiveCamera, open: number, { share, thrift }: { share: number; thrift: boolean }) {
    renderer.getDrawingBufferSize(size);
    if (stale || !fits(sums[0] ?? null, size.x, size.y)) stood = null;
    else if (count > FIRST) stood = { picture: summed(), much: 1 - movesNow(), from: seenFrom.clone() };
    // By steps of eight dots: a new picture to draw in is made only where the change is worth one.
    const [w, h] = share > 0.995 ? [size.x, size.y] : [size.x, size.y].map((dots) => Math.max(8, 8 * Math.round((dots * share) / 8)));
    const samples = thrift && !coded ? 2 : edges(w * h);
    if (!fits(moving, w, h) || moving!.samples !== samples) {
      moving?.dispose();
      moving = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples, resolveDepthBuffer: false });
    }
    openNow = open;
    shines();
    adapts(camera, open);
    uniforms.uThrift.value = thrift;
    uniforms.uFrame.value = 0;
    uniforms.uMirrored.value = mirrors();
    if (lined && uniforms.uMirrored.value >= 1) {
      lining.uLined.value = false;
      lining.uPassage.value = null;
      lined.dispose();
      lined = null;
    }
    if (roundDue && performance.now() - rounded > ROUND_GAP) lookRound();
    if (silvered()) sky.drift(clock(), inMirror);
    mirrorGarden(camera, new THREE.Vector2(w, h), thrift ? 0 : plan.mirrored.move);
    if (dullLies() && there > 0) takeDull(camera, w, h);
    render(camera, moving!, scene);
    count = 0;
    stale = following = false;
    seenFrom.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    renderer.getDrawingBufferSize(size);
    show(camera, goes(camera));
  }

  const settled = (camera: THREE.PerspectiveCamera) => {
    const [closed, opens] = asks(camera);
    return Math.abs(shut - closed) < 0.08 && Math.abs(wide - opens) < 0.06;
  };
  /** Whether the picture on show is still what the visitor sees from here. */
  function still(camera: THREE.PerspectiveCamera, open: number): boolean {
    camera.updateMatrixWorld();
    return !stale && moving !== null && open === openNow && settled(camera) && nowFrom.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse).equals(seenFrom);
  }

  /** One more picture for the one at rest, and shows it. False once there are enough, or while there can be none: then the one on show is only shown again. */
  function rest(camera: THREE.PerspectiveCamera): boolean {
    renderer.getDrawingBufferSize(size);
    // What the room mirrors is still coming in, or its walls are due: until that is there each picture is drawn anew.
    if (roundDue || (has(1) && uniforms.uMirrored.value < 1)) {
      move(camera, openNow, { share: 1, thrift: false });
      return true;
    }
    // As soon as it is clean the clouds go on over it, until the sun in it is the sun behind the glass. Where there are two sums every other one lies in the other. The garden in a mirror, a
    // picture of its own, is drawn anew once the sun has come to rest.
    const went = following;
    following = look!.sun[1] > 0 && count > plan.keeps && strays(held, sunBy(since()), following);
    if (following) {
      count = plan.keeps + ((count - plan.keeps) % 2);
      shines();
      adapts(camera, openNow);
    } else if (went) mirrorGarden(camera, size.clone(), plan.mirrored.rest(size.x * size.y, dullLies()));
    if (count >= most || !has(1) || !has(2)) {
      // As long as there is none the walk's own is drawn once more, as fine as it comes.
      if (count < most && (!fits(moving, size.x, size.y) || uniforms.uThrift.value)) move(camera, openNow, { share: 1, thrift: false });
      else {
        const moves = count === 0 ? 1 : movesNow();
        show(camera, moves, count === 0 || moves <= 0);
        return count > 0 && moves > 0;
      }
      return false;
    }
    if (!fits(shot, size.x, size.y)) {
      shot?.dispose();
      for (const target of sums) target.dispose();
      shot = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType });
      const type = fine ? THREE.FloatType : THREE.HalfFloatType;
      sums = (adds ? [0] : [0, 1]).map(() => new THREE.WebGLRenderTarget(size.x, size.y, { type, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
      count = 0;
    }
    if (count === 0) {
      stood = null;
      stops = performance.now();
      turn = 0;
      mirrorGarden(camera, size.clone(), plan.mirrored.rest(size.x * size.y, dullLies()));
    }
    const base = camera.projectionMatrix.clone();
    // Each picture is a little beside the last: bell-shaped round the dot, for a spread that ends sharply lets a pattern finer than the dots through as rings.
    const share = (v: number) => v - Math.floor(v);
    const aside = BESIDE * Math.sqrt(-2 * Math.log(1 - 0.989 * share(0.5 + (turn + 1) * 0.856674883)));
    const round = 2 * Math.PI * share(0.5 + (turn + 1) * 0.733891856);
    camera.projectionMatrix.elements[8] += (2 * aside * Math.cos(round)) / size.x;
    camera.projectionMatrix.elements[9] += (2 * aside * Math.sin(round)) / size.y;
    uniforms.uThrift.value = false;
    uniforms.uFrame.value = turn;
    render(camera, shot!, scene, true);
    camera.projectionMatrix.copy(base);
    average.uniforms.uNow.value = shot!.texture;
    if (adds) average.blendAlpha = 1 / (count + 1);
    else {
      average.uniforms.uBefore.value = summed();
      average.uniforms.uShare.value = 1 / (count + 1);
    }
    run(average, sums[(count + 1) % sums.length], adds);
    count += 1;
    turn += 1;
    held += (through - held) / count;
    show(camera, movesNow());
    return count < most;
  }

  // ---------------------------------------------------------------- fetching

  const material = async (name: string, colour: boolean) => {
    const picture = await pictureAt(`${setup.materials}${name}`);
    const [wide, high] = plan.scan(picture.naturalWidth, picture.naturalHeight);
    const map = keep(new THREE.Texture(wide < picture.naturalWidth ? smaller(picture, wide, high) : picture));
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.anisotropy = setup.sharp;
    map.needsUpdate = true;
    return map;
  };
  /** The pictures of floors that have been asked for, each by its file's name: two floors may share one. */
  const scans = new Map<string, THREE.Texture>(), sent = new Map<string, Promise<THREE.Texture>>();
  function scanOf({ file, colour }: ReturnType<typeof scanFor>): Promise<THREE.Texture> {
    const coming =
      sent.get(file) ??
      material(file, colour).then(
        (map) => {
          scans.set(file, map);
          return map;
        },
        (error) => {
          sent.delete(file);
          throw error;
        },
      );
    sent.set(file, coming);
    return coming;
  }
  /**
   * What there is by day alone, fetched and made once it is day: the sky's small picture, how bright each part of it is, in stops, finer than a
   * picture file holds, and the programs that draw the sun's patch.
   */
  let dawning: Promise<void> | null = null;
  const dawns = () => {
    const disc = async () => {
      const answer = await fetch(`${setup.materials}sky-disc.bin`);
      if (!answer.ok) throw new Error("The sky did not come");
      return new Uint16Array(await answer.arrayBuffer());
    };
    return (dawning ??= Promise.all([disc(), passes.then(() => programs.make([lets, patch]))]).then(
      ([three]) => {
        if (gone) return;
        const four = new Uint16Array((three.length / 3) * 4);
        for (let i = 0; i < three.length / 3; i += 1) four.set(three.subarray(i * 3, i * 3 + 3), i * 4);
        const map = keep(new THREE.DataTexture(four, S.SKY_SIDE, S.SKY_SIDE, THREE.RGBAFormat, THREE.HalfFloatType));
        map.needsUpdate = true;
        patch.uniforms.uDisc.value = map;
        castSun();
        setup.changed();
      },
      (error) => {
        dawning = null;
        throw error;
      },
    ));
  };
  /** What the roof lets by of the sun (`patch.ts`), drawn when both the room and the sky's small picture are there, and again when the roof is another one. */
  let [cast, casting]: [THREE.WebGLRenderTarget | null, string] = [null, ""];
  function castSun() {
    const now = JSON.stringify(roof);
    if (gone || !roof || !patch.uniforms.uDisc.value || now === casting) return;
    casting = now;
    cast ??= keep(new THREE.WebGLRenderTarget(S.PATCH.wide, S.PATCH.high, { type: THREE.HalfFloatType, depthBuffer: false }));
    const sharp = new THREE.WebGLRenderTarget(S.LETS_SIDE / 2, S.LETS_SIDE, { format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    run(lets, sharp);
    patch.uniforms.uLets.value = sharp.texture;
    run(patch, cast);
    renderer.setRenderTarget(null);
    sharp.dispose();
    uniforms.uSkyLow.value = cast.texture;
    stale = true;
  }
  /** The clouds, asked for by day and at dusk, for at night nobody would see them: their three pictures, put into one that goes on where it ends. Where they do not come the sky is clear. */
  let coming: Promise<void> | null = null;
  const clouds = () =>
    (coming ??= Promise.all([pictureAt(`${setup.materials}clouds.webp`), passes]).then(
      ([picture]) => {
        if (gone || picture.naturalHeight > renderer.capabilities.maxTextureSize) return;
        const from = new THREE.Texture(picture);
        from.format = THREE.RedFormat;
        from.flipY = false;
        from.generateMipmaps = false;
        // Read between its dots where fewer are asked for than it has.
        from.minFilter = from.magFilter = THREE.LinearFilter;
        from.needsUpdate = true;
        const made = keep(new THREE.WebGLRenderTarget(plan.clouds, plan.clouds, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(4, setup.sharp) }));
        cloudy.uniforms.uFrom.value = from;
        run(cloudy, made);
        renderer.setRenderTarget(null);
        from.dispose();
        sky.uniforms.uClouds.value = inMirror.uClouds.value = made.texture;
        setup.changed();
      },
      () => void (coming = null),
    ));
  // What goes over a whole picture, and what lies behind the glass: short programs, made before the room's own.
  const begun = setup.leads() ? Promise.resolve() : setup.first;
  const passes = begun.then(() => programs.make([mix, sign, flanks, worn.material, plaster, cloudy, nearMaterial, laidOut, spread, gather, film, half, wider, glare, edge, average, sky.material, ...(garden ? [garden.material] : [])]));
  /** Whether they were there at once, as they are where the browser's makers are quick: then the long ones will not be long either. */
  const quick = begun.then(() => {
    const since = performance.now();
    return Promise.race([passes.then(() => performance.now() - since < QUICK), later(QUICK).then(() => false)]);
  });
  /** The room's numbers. Its pieces say what it is made of, and so which programs it needs. */
  async function read() {
    const answer = await fetch(`${setup.light}/room.json`);
    if (!answer.ok) throw new Error("The room's light did not come");
    traced = readRoom((await answer.json()) as WrittenRoom);
    const high = ceilingOf(traced.pieces);
    groups = [...new Set(traced.pieces.filter((piece) => !unseen(piece)).map((piece) => groupOf(piece, high)))];
    dress(kindFor(setup.options), 0);
    kits.want(kind);
    return traced;
  }
  /** What the benches are of, where the room has any: the leather's own picture, or the boards of the wooden floors. */
  async function seated() {
    if (!kind.words.BENCHES) return;
    if (kind.words.OAKEN) return void (benched.uBoards.value = await scanOf(FLOOR_SCANS.oak));
    const picture = await pictureAt(`${setup.materials}bench.webp`);
    const { width, height } = picture;
    const canvas = Object.assign(document.createElement("canvas"), { width, height });
    const pen = canvas.getContext("2d", { willReadFrequently: true })!;
    pen.drawImage(picture, 0, 0);
    const { values, wide } = leatherOf(pen.getImageData(0, 0, width, height).data, width, height, THREE.DataUtils.toHalfFloat);
    const map = keep(new THREE.DataTexture(values, wide, height, THREE.RGBAFormat, THREE.HalfFloatType));
    map.generateMipmaps = true;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.anisotropy = Math.min(8, setup.sharp);
    map.needsUpdate = true;
    benched.uLeather.value = map;
  }
  const known = (async () => {
    // Light is added up in amounts finer than a screen's: without them there is no such look.
    if (!renderer.extensions.has("EXT_color_buffer_float") && !renderer.extensions.has("EXT_color_buffer_half_float")) throw new Error("This graphics card cannot add light up");
    return read();
  })();
  // A mirror floor or ceiling is half the room, and so is one polished till the room shows in it: the look waits for what is seen there, and has it from the first.
  // So does a light that takes the place of another: what was mirrored does not go away for it.
  const waits = () => setup.again || Boolean(kind.rays.floor || kind.rays.ceiling || kind.rays.walls);
  const ready = (async () => {
    const lit = async () => {
      const [{ size: side }] = await Promise.all([known, passes]);
      if (gone) return sizeKnown();
      // Over the sheet lies what each room looks like from its middle (lookRound): mixing the lights anew leaves that alone.
      mixed = keep(new THREE.WebGLRenderTarget(side, side + ROUND, { type: THREE.HalfFloatType, depthBuffer: false }));
      for (const part of [mixed.viewport, mixed.scissor]) part.set(0, 0, side, side);
      mixed.scissorTest = true;
      uniforms.uLight.value = mixed.texture;
      sizeKnown();
      // How a painted wall leans, dot for dot, is drawn once here rather than fetched.
      const bumps = keep(new THREE.WebGLRenderTarget(PLASTER, PLASTER, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: Math.min(8, setup.sharp) }));
      run(plaster, bumps);
      renderer.setRenderTarget(null);
      uniforms.uPlaster.value = bumps.texture;
    };
    const walked = Promise.all([known, setup.first]).then(async () => {
      await kits.made(kind, 0);
      if (!waits()) return;
      await kits.made(kind, 1);
      there = 1;
      mirrored = () => 1;
    });
    const [floor, oak] = await Promise.all([scanOf(scanFor(setup.options.floor, madeOf(setup.options).floor.tone)), material("oak.webp", true), lit(), walked, known.then(seated)]);
    Object.assign(uniforms.uFloor, { value: floor });
    Object.assign(uniforms.uOak, { value: oak });
  })();

  return {
    /** Done once it is known which room the light was traced for (`fits`), which is long before it can be drawn. */
    known,
    quick,
    /** Done once the programs it comes on with are made, and have only to be used for the first time. */
    linked,
    /** Whether it is on only once it mirrors all it is to mirror, which takes programs that a computer is long about. */
    waits,
    ready,
    /** Whether the room as it is hung now is the one this light was traced for. */
    fits: (room: LitRoom) => traced !== null && sameRoom(room, traced),
    build,
    paint,
    wear,
    picture,
    move,
    /** A walk's picture for nobody to see: it is timed (`walks` in `photo-room.ts`), so no more programs are begun beside it. */
    tried(...how: Parameters<typeof move>) {
      trying = true;
      move(...how);
      trying = false;
    },
    still,
    rest: (camera: THREE.PerspectiveCamera) => rest(camera) || leaving !== null,
    /** The look comes in softly over this picture of what the visitor saw until now. */
    over(picture: THREE.Texture, camera: THREE.PerspectiveCamera) {
      leaving?.picture.dispose();
      camera.updateMatrixWorld();
      leaving = { picture, from: camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse), comes: softly(TURNS) };
    },
    outside,
    /** In how many milliseconds a finished picture is to be shown again, for what goes on moving in it while the visitor stands still; 0: nothing does. */
    lives(camera: THREE.PerspectiveCamera, battery: boolean) {
      if (setup.calm()) return 0;
      if (outside.some((one) => one.moves() && one.seen(camera))) return plan.outside(battery);
      // The sun shines on where no glass is in view, too.
      return look && look.sun[1] > 0 && count > plan.keeps ? 1000 * Math.max(straysIn(since(), held), 0.2) : 0;
    },
    /** How many pictures the one at rest is made of: fewer where each takes long, and none where a clean one would never come. */
    enough: (pictures: number) => {
      most = pictures < FADED / 2 ? 0 : Math.max(FADED + 1, Math.min(plan.pictures, Math.round(pictures)));
    },
    /** How long the next picture at rest may wait, in milliseconds: the first have to take the walk's place at once. `battery`: the device runs on one. */
    wait: (battery: boolean) => (following ? plan.follow(battery) : count > FADED && movesNow() <= 0 && (setup.phone || battery) ? plan.gently : 0),
    dirty: () => {
      stale = true;
      layeredFrom.elements.fill(0); // and so is what is seen through the glass
    },
    making: () => there < (most > 0 ? 2 : 1),
    state: () => ({ samples: count === 0 ? 0 : Math.min(turn, most), of: most, mirrored: uniforms.uMirrored.value }),
    dispose() {
      gone = true;
      for (const thing of [...made, ...rebuilt, ...sums]) thing.dispose();
      for (const pair of sheets.values()) for (const map of pair) map.dispose();
      moving?.dispose();
      layer?.dispose();
      shot?.dispose();
      lined?.dispose();
      for (const target of [dullMet, dullShot, dullSoft]) target?.dispose();
      leaving?.picture.dispose();
    },
  };
}
export type Photo = ReturnType<typeof createPhoto>;
