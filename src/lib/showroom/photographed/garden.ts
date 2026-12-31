// The garden behind the photoreal room's glass as a photograph (D1080), where the owner chose one. A panorama of a real garden (Poly Haven, CC0) is thrown back onto the
// ground, the walls and the trees it was taken of, from the place its camera stood at, which lies in the room near the window. A visitor stays within a few metres of that
// place, so everything moves rightly against everything else as one walks. It stands in for the drawn garden (`garden.ts`) behind the same words, while the photoreal look has
// the room: the ordinary look draws none of it. How the pictures are made: `services/light/outside/`.

import * as THREE from "three";

import type { Garden, GardenSetup } from "../garden";
import { before } from "../mirrored-eye";
import type { HangingPlan } from "../hanging";
import type { MoodKey } from "../options";
import { afar, ROUND_AT, SEEN, SEEN_AT } from "./afar";
import { createEaves } from "./eaves";
import { DRIFTS, EDGE, FALLEN, GLASS, HOUSE, OUTDOORS_OF, startOf } from "./outdoors";
import { HELD, paneOf } from "./pane";
import { HORIZON, type PhotographedKey, picturesOf, PLACES } from "./places";
import { ahead, fileOf, isAhead, untilDone } from "../files";
import { ample, thisDevice } from "../sharpness";
import { REACH } from "./ground";
import { createTerrace } from "./terrace";
import { type GardenView, outOfGarden, viewsOf } from "./views";

/**
 * How the panorama lies in its pictures: across, the angle to the right of straight out; up, the angle over the horizon; each bent, so that it is
 * finest where one looks most: u = (f(a) - f(low)) / (f(high) - f(low)) with f(a) = a / sqrt(1 + (a / s)^2), in degrees. As the shader wants it:
 * f(low), 1 / (f(high) - f(low)) and 1 / s.
 */
const bend = (low: number, high: number, s: number): [number, number, number, number] => {
  const f = (a: number) => a / Math.sqrt(1 + (a / s) ** 2);
  return [f(low), 1 / (f(high) - f(low)), 1 / s, 0];
};
/**
 * The place the photograph was taken from is put into the room, to where one stands first (`stand` in `places.ts`), and all of the garden is turned round it (`uTurn`).
 * Each layer lies a little nearer than it is, for the depth alone: where a shrub's foot touches the ground neither may flicker through the other.
 */
const VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 projectionMatrix, viewMatrix;
uniform float uNearer;
uniform vec3 uEye;
uniform vec3 uStand;                 // where the photograph's own place lies in the room
uniform float uTurn;                 // how far it is turned round
out vec3 vPlace;
void main() {
  vPlace = position;
  vec3 d = position - uEye;
  float c = cos(uTurn), s = sin(uTurn);
  gl_Position = projectionMatrix * vec4((viewMatrix * vec4(uStand + vec3(d.x * c + d.z * s, d.y, d.z * c - d.x * s), 1.0)).xyz * uNearer, 1.0);
}`;
/** 0: the garden without what stands near, what lies behind that filled in; 1: what stands near (the shrubs, the wall); 2: what stands nearest (the flower bed). */
const fragment = (part: 0 | 1 | 2) => /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 vPlace;
out vec4 outColor;
uniform sampler2D uColour, uBehind, uMattes;   // the masks: what stands near, what stands nearest, and where leaves move
uniform vec3 uEye;
uniform vec4 uAcross, uUp;           // f(low), 1 / (f(high) - f(low)) and 1 / s of the bend each way
uniform vec4 uWind;                  // which way it blows, how hard, and its clock
uniform vec3 cameraPosition;
uniform vec3 uStand;
uniform float uTurn;
uniform vec4 uPart;                  // which part of the picture the one of what lies behind is: its upper left corner, and one over its size
uniform bool uWhite;                 // an even white sky: whatever is white between leaves is sky
uniform float uEaves;                // how far the house's roof stands out
uniform bool uStep;                  // whether the house has its terrace there
float open_(float off) { return 0.5 + 0.5 * off / sqrt(off * off + ${(HOUSE * HOUSE).toFixed(2)}); }
const vec3 CLOUD = vec3(0.56, 0.62, 0.84);   // an even white sky, as the pictures hold it
const vec3 AIR = vec3(0.42, 0.46, 0.5);
float bent(float a, vec4 by) { return (a / sqrt(1.0 + a * a * by.z * by.z) - by.x) * by.y; }
// Past its two ends, which only whoever stands at the glass and looks along the house sees, the photograph goes on as in a mirror.
float within(float way) { return way > 129.5 ? 259.0 - way : way < -94.5 ? -189.0 - way : way; }
// From what lies there in the room to where it lies in the photograph, and back.
vec2 turnedBy(vec2 p, float by) { return vec2(p.x * cos(by) - p.y * sin(by), p.x * sin(by) + p.y * cos(by)); }
vec2 of(vec2 ways) { return vec2(bent(within(ways.x), uAcross), 1.0 - bent(ways.y, uUp)); }
// What the photograph has there; along the horizon out of a finer picture, where the device has room for that.
uniform sampler2D uHorizon;
uniform bool uBand;
vec3 photo_(vec2 at, vec2 right, vec2 down) {
  const vec2 ROWS = vec2(${(HORIZON[0] / 2304).toFixed(6)}, ${(2304 / (HORIZON[1] - HORIZON[0])).toFixed(6)});
  float row = (at.y - ROWS.x) * ROWS.y, in_ = uBand ? smoothstep(0.01, 0.09, min(row, 1.0 - row)) : 0.0;
  if (in_ == 0.0) return textureGrad(uColour, at, right, down).rgb;
  vec3 fine = textureGrad(uHorizon, vec2(at.x, row), right * vec2(1.0, ROWS.y), down * vec2(1.0, ROWS.y)).rgb;
  return in_ < 1.0 ? mix(textureGrad(uColour, at, right, down).rgb, fine, in_) : fine;
}
vec3 behind_(vec2 at, vec2 right, vec2 down) { return textureGrad(uBehind, (at - uPart.xy) * uPart.zw, right * uPart.zw, down * uPart.zw).rgb; }
float chance(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
// An even noise from -1 to 1.
float noise(vec2 p) {
  vec2 i = floor(p), v = p - i;
  v *= v * (3.0 - 2.0 * v);
  return mix(mix(chance(i), chance(i + vec2(1.0, 0.0)), v.x), mix(chance(i + vec2(0.0, 1.0)), chance(i + 1.0), v.x), v.y) * 2.0 - 1.0;
}
${part === 0 ? /* glsl */ `
// The lawn. The photograph lays flat on the ground behind it whatever stands a finger high there, a leaf or a blade: from the camera's own place nobody can tell, from beside it all of that leans away
// from there like combed hair. So its picture lies there in patches, two degrees wide and half a step long as the camera had them, and each is turned round its own middle until what leaned away from the
// camera leans away from whoever looks, which is upright. And whoever stands nearer to it than the camera did would see it too tall: it is drawn in by half of that, for some of it does lie flat, and by
// a quarter at most, or a leaf would be seen in two patches. A patch moves nothing by more than a leaf's width, and stays where it is on the lawn.
uniform bool uTurned, uLaid;          // whether a lawn lies over it (ground.ts, seam.ts)
uniform float uSwept, uFine;         // how much of its leaves the wind has taken where it has swept; how many times twice as wide the picture is as one of 4096 dots
${FALLEN}
${DRIFTS}
const vec2 PATCH = vec2(2.0, 0.048);
vec2 patch_(vec2 p, vec2 cell) {
  float way = radians((cell.x + 0.5 - 0.5 * mod(cell.y, 2.0)) * PATCH.x), far = exp((cell.y + 0.5) * PATCH.y);
  vec2 from_ = vec2(cos(way), sin(way)), middle = far * from_, seen = middle - turnedBy(cameraPosition.xz - uStand.xz, uTurn), o = p - middle;
  float near = length(seen);
  seen /= near;
  return middle + dot(o, seen) * clamp(0.5 + 0.5 * far / near, 0.85, 1.25) * from_ + (seen.x * o.y - seen.y * o.x) * vec2(-from_.y, from_.x);
}
vec2 seen_(vec2 p, float down) { return of(degrees(vec2(atan(p.y, p.x), atan(down, length(p))))); }
// What the photograph has there. A little wider than the masks: no leaf may stay behind on what lies behind it. That stands still, whatever the leaves before it do.
vec3 there_(vec2 at, vec2 still, vec2 right, vec2 down) {
  vec2 round_ = textureLod(uMattes, still, 3.0).rg;
  return mix(photo_(at, right, down), textureGrad(uBehind, (still - uPart.xy) * uPart.zw, right * uPart.zw, down * uPart.zw).rgb, smoothstep(0.02, 0.14, max(round_.r, uWhite ? round_.g : 0.0)));
}` : ""}
void main() {
  vec3 d = vPlace - uEye;
  vec2 ways = degrees(vec2(atan(d.z, d.x), atan(d.y, length(d.xz)))), at = of(ways);
  // How much of the picture a dot takes is asked for here, once for all: inside a branch some graphics cards answer that with nonsense.
  vec2 still = at, toRight = dFdx(at), toFoot = dFdy(at);
  vec3 mattes = texture(uMattes, at).rgb;
  // Of the garden itself, how much of the dot is sky, which the pane gives another one later in the day. Under a white sky that is what is white; before a blue one it lies ready beside the masks (sky.py).
  float a = 1.0;
  // Leaves tremble and boughs swing: where the photograph is read moves a little, in gusts that travel, and only where something grows.
  float t = uWind.w, gust = 0.55 + 0.45 * noise(vec2(ways.x * 0.05 - t * 0.35, t * 0.11)), much = uWind.z * mattes.b * gust;
  if (much > 0.002) {
    vec2 bough = vec2(noise(ways * 0.42 + vec2(t * 0.55, 3.0)), noise(ways * 0.42 + vec2(7.0, t * 0.47)));
    vec2 leaf = vec2(noise(ways * 2.6 + vec2(t * 1.9, t * 0.7)), noise(ways * 2.6 + vec2(11.0 - t * 1.1, t * 1.6)));
    ways += much * (bough * vec2(0.085, 0.04) + leaf * vec2(0.032, 0.026));
    at = of(ways);
    mattes = textureGrad(uMattes, at, toRight, toFoot).rgb;
  }
${part === 0 ? /* glsl */ `
  // It is put together of many looks, each a part of a dot aside (pane.ts), so each may be sharper than one alone.
  vec2 right = 0.66 * dFdx(at), down = 0.66 * dFdy(at), other = at;
  float half_ = 0.0;
  bool under = false;
  // The terrace's slabs lie over the ground here, whoever stands in the room: nothing of it is seen, and it need not be read.
  vec2 here = uStand.xz + turnedBy(d.xz, -uTurn);
  if (vPlace.y < 0.05 && cameraPosition.y > 0.0 && here.x > ${(GLASS.x + 0.1).toFixed(3)} && here.x < ${(EDGE.x - 0.06).toFixed(3)} && here.y > ${(startOf({ long: 8 })).toFixed(3)} && here.y < ${(EDGE.z - 0.06).toFixed(3)}) {
    outColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec3 lies = vec3(0.0);
  bool ground = vPlace.y < 0.05 && length(d.xz) < 58.0;
  if (ground && uLaid) {
    // Under a lawn of blades nobody sees it either: one blurred look will do there, for what may shine through.
    lies = textureLod(uColour, at, 4.0 + uFine).rgb;
    float past = max(here.x - ${EDGE.x.toFixed(3)}, here.y - ${EDGE.z.toFixed(3)});
    under = length(d.xz) < 13.0 && past < ${(REACH - 3).toFixed(1)} && here.y > -7.0 && max(lies.r, lies.g) > 2.1 * lies.b && (uSwept == 0.0 || strewn(textureLod(uColour, at, 5.5 + uFine).rgb) < 0.1);
  }
  if (uTurned) {
    // Which patch it is (every other row of them moved on by half of one, their borders a little crooked), and across the nearest border the next one: over a dot's width one goes over into the other.
    // How wide a dot is there is asked for the trees' dots as well: a graphics card can tell it only where a dot's neighbours have gone the same way.
    vec2 net = vec2(ways.x, log(length(d.xz))) / PATCH;
    if (!under) net += 0.3 * vec2(noise(net * 1.3 + 3.0), noise(net * 1.3 + vec2(11.0, 5.0)));
    vec2 dot_ = max(fwidth(net), 1e-4);
    // (What goes on past its ends stands upright far off, and is no ground.)
    if (ground && !under) {
      float row = floor(net.y), column = floor(net.x + 0.5 * mod(row, 2.0));
      vec2 within = vec2(net.x + 0.5 * mod(row, 2.0) - column, net.y - row), far = min(within, 1.0 - within) / dot_, next = vec2(column, row);
      if (far.x < far.y) next.x += within.x < 0.5 ? -1.0 : 1.0;
      else {
        next.y += within.y < 0.5 ? -1.0 : 1.0;
        next.x = floor(net.x + 0.5 * mod(next.y, 2.0));
      }
      half_ = max(0.5 - min(far.x, far.y), 0.0);
      // Far out one leaf is no more than a dot, and is not told from the next.
      float soft = mix(1.0, 1.6, smoothstep(9.0, 26.0, length(d.xz)));
      right *= soft;
      down *= soft;
      at = still = seen_(patch_(d.xz, vec2(column, row)), d.y);
      if (half_ > 0.0) other = seen_(patch_(d.xz, next), d.y);
    }
  }
  vec3 c = under ? lies : there_(at, still, right, down);
  if (half_ > 0.0) c = mix(c, there_(other, other, right, down), half_);
  if (uSwept > 0.0 && !under && vPlace.y < 0.05 && length(d.xz) < 58.0) {
    // The camera stood where leaves lay evenly all round it. Where the wind has swept, each dot of a leaf or of its shadow is given to the grass beside it: to the greenest place within a leaf's
    // reach that is no darker than grass is there. Where they lie as a carpet there is none, and they stay.
    vec3 all_ = textureLod(uColour, still, 5.0 + uFine).rgb;
    float bare = uSwept * swept(uStand.xz + turnedBy(d.xz, -uTurn)) * smoothstep(0.75, 0.45, strewn(all_)) * smoothstep(0.03, 0.0, textureLod(uMattes, still, 5.0).r), away = length(d.xz), good = -9.0;
    if (bare > 0.01) {
      vec3 best = c;
      vec2 reach = vec2(0.04, 0.26 / away) / away;
      for (int k = 0; k < 6; k++) {
        vec3 beside = k == 0 ? c : textureGrad(uColour, at + reach * (0.4 + 0.12 * float(k)) * vec2(cos(2.4 * float(k)), sin(2.4 * float(k))), right, down).rgb;
        float is = min(beside.g / max(beside.r, 1e-3), 1.45) - 1.2 * max(0.85 - beside.g / all_.g, 0.0);
        if (is > good) { good = is; best = beside; }
      }
      c = mix(c, best, bare);
    }
  }` : /* glsl */ `
  vec3 c = photo_(at, 0.66 * toRight, 0.66 * toFoot);`}
  // The panorama's own lens threw a little of the white sky over its darkest places, and the room's lens does so once more: the first is taken off, or the wood would have no depth.
  c = max(c - vec3(0.010, 0.010, 0.012), 0.3 * c);
${part === 0 ? /* glsl */ `
  a = uWhite ? clamp((c.b - 0.1) / 0.72, 0.0, 1.0) * smoothstep(-0.02, 0.03, ways.y / 57.3) : texture(uMattes, at).a;
  // As light, and not pressed together. The pictures have the house's shade on the lawn already, but not that of its eaves.
  c /= max(1.0 - max(c.r, max(c.g, c.b)), 0.01);
  vec3 room = uStand + d;
  room.xz = here;
  float off = max(max(room.x - ${GLASS.x.toFixed(2)}, room.z - ${GLASS.z.toFixed(2)}), 0.0);
  c *= mix(1.0, open_(off - uEaves) / open_(off), smoothstep(2.4, 0.4, room.y));
  // The terrace's step keeps some of the sky from the grass at its foot.
  float past = max(room.x - ${EDGE.x.toFixed(3)}, room.z - ${EDGE.z.toFixed(3)});
  if (uStep) c *= 1.0 - 0.45 * exp(-max(past, 0.0) / 0.11) * smoothstep(0.3, 0.0, room.y);
  // The air before a damp wood: what stands far off is a little paler and softer than what stands near, the sky as it is. A clear noon has none.
  if (uWhite) c = mix(c, AIR, 1.0 - exp(-length(room - cameraPosition) / 3000.0));
  // The sky behind the crowns is fifteen times as bright as they are: of a dot that is a quarter sky nothing else was left, so every twig went and every edge before it had steps.
  // It is held back to just white, as a second picture taken darker would have it; the pane knows how bright it was, for that glares in the lens.
  float most = max(c.r, max(c.g, c.b)), over_ = max(most - ${HELD.from.toFixed(2)}, 0.0);
  c *= (most - over_ + over_ / (1.0 + over_ / ${HELD.by.toFixed(2)})) / max(most, 1e-4);
  c /= 1.0 + max(c.r, max(c.g, c.b));` : part === 1 ? /* glsl */ `
  // Under the white sky what stands nearest hides its foot; that lies filled in 45 degrees higher up in the same picture, where nothing else is wanted.
  float hidden = smoothstep(0.02, 0.14, textureLod(uMattes, at, 3.0).g) * step(ways.y, -3.5) * float(uWhite);
  if (hidden > 0.0) c = mix(c, behind_(of(ways + vec2(0.0, 45.0)), toRight, toFoot), hidden);
  float edge = smoothstep(0.02, 0.98, mattes.r);
  // Between its leaves the photograph has the sky, whatever lies behind it now: as much of a dot as is white lets through, and is taken off, so that from the camera's own place the photograph is what it was.
  float through = clamp((c.b - 0.1) / 0.72, 0.0, 1.0);
  a = edge * (1.0 - through);
  c = max(c - through * CLOUD, 0.0) * edge * (1.0 - smoothstep(0.9, 1.0, through));
  if (a < 0.012) discard;` : /* glsl */ `
  a = smoothstep(0.02, 0.98, mattes.g);
  if (a < 0.012) discard;
  c *= a;`}
  outColor = vec4(c, a);
}`;
/** What goes on past the photograph's two ends: a wall far round behind it, of which hardly any is ever seen. */
function goesOn({ x, y, z }: THREE.Vector3): THREE.BufferGeometry {
  const wall = new THREE.CylinderGeometry(60, 60, 80, 24, 1, true, 0, THREE.MathUtils.degToRad(137));
  // Its corners are told from straight ahead over the south: from 129 degrees on.
  const place = wall.getAttribute("position");
  for (let i = 0; i < place.count; i++) {
    const way = THREE.MathUtils.degToRad(129) + wall.getAttribute("uv").getX(i) * THREE.MathUtils.degToRad(137);
    place.setXYZ(i, x + 60 * Math.cos(way), y + place.getY(i) + 15, z + 60 * Math.sin(way));
  }
  return wall;
}

/** A photographed garden, for the look that draws it (`photo-garden.ts`): the panes it is seen through, and how it is drawn for one of the room's windows. */
export interface Photographed extends Garden {
  kind: PhotographedKey;
  pane: ReturnType<typeof paneOf>;
  /** Whether it was taken with the sun out. */
  sunny: boolean;
  /** The rooms whose windows it lies behind: each has its own view of it. */
  look(plan: HangingPlan): void;
  /** Draws it into the renderer's target, as an eye in the room sees it by the glass of one of them. */
  behind(eye: THREE.PerspectiveCamera, view: GardenView): void;
}
export const isPhotographed = (garden: Garden): garden is Photographed => "behind" in garden;

/** What was asked for at the door is mostly there. Where it is not after so many milliseconds the garden comes with less, and has that when it is. */
const WAIT = 1000;
/** The first of the two that is there; the other is not asked for before the first is late, or has failed. */
const intime = <T>(first: Promise<T>, other: () => Promise<T>) =>
  new Promise<T>((yes, no) => {
    const turn = () => void other().then(yes, no), timer = setTimeout(turn, WAIT);
    first.then(yes, turn).finally(() => clearTimeout(timer));
  });

/** The side of the near lawn's picture where memory is short. */
const HALF = 1024;
/** An eye this high, in metres, is none in the room but the one behind a mirror ceiling. */
const ABOVE = 3;

/** Which half of a side past an end wall, 0 the left and 1 the right, looks to the east: three's cameras for a cube see everything the wrong way round, so it is the one their own right does not point to. */
export const eastHalf = (from: THREE.Camera): 0 | 1 => (from.matrixWorld.elements[0] < 0 ? 1 : 0);

export function createGarden(renderer: THREE.WebGLRenderer, key: PhotographedKey, setup: Pick<GardenSetup, "base" | "mood" | "onChange" | "onPicture"> & { inside: Pick<GardenSetup["inside"], "seen" | "seenAt"> }): Photographed {
  const place = PLACES[key], day = OUTDOORS_OF[key], pane = paneOf(place);
  const held: { dispose(): void }[] = [pane.material];
  const keep = <T extends { dispose(): void }>(thing: T): T => (held.push(thing), thing);
  const base = new URL(`${key}/`, setup.base).href;
  const { hand, folder, fine: best, horizon } = picturesOf(key, renderer.capabilities.maxTextureSize), pictures = base + folder;
  const wind = new THREE.Vector4(-0.8, 0.6, 1, 0);
  const U = {
    uColour: { value: null as THREE.Texture | null },
    uBehind: { value: null as THREE.Texture | null },
    uHorizon: { value: null as THREE.Texture | null },
    uBand: { value: false },
    uLaid: { value: false },
    uMattes: { value: null as THREE.Texture | null },
    uEye: { value: new THREE.Vector3(0, 1.6, 0) },
    uStand: { value: new THREE.Vector3(...place.stand) },
    uTurn: { value: 0 },
    uAcross: { value: new THREE.Vector4() },
    uUp: { value: new THREE.Vector4() },
    uWind: { value: wind },
    uPart: { value: new THREE.Vector4(0, 0, 1, 1) },
    uWhite: { value: false },
    uStep: { value: false },
    uTurned: { value: true },
    uEaves: { value: place.eaves },
    uShade: { value: place.shade },
    uFine: { value: 0 },
    uSwept: { value: place.swept },
    // The way to the sun goes round with the photograph; and how much higher than usual the room is.
    uSun: { value: new THREE.Vector3(...day.way) },
    uUp_: { value: 0 },
  };
  const scene = new THREE.Scene();
  const add = (geometry: THREE.BufferGeometry, part: 0 | 1 | 2) => {
    const through = part > 0;
    const how: THREE.ShaderMaterialParameters = through ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor } : { blending: THREE.NoBlending };
    const mesh = new THREE.Mesh(keep(geometry), keep(new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: fragment(part), uniforms: { ...U, uNearer: { value: 1 - 0.03 * part } }, side: THREE.DoubleSide, transparent: true, ...how })));
    mesh.frustumCulled = false;
    mesh.matrixAutoUpdate = false;
    mesh.renderOrder = part;
    scene.add(mesh);
  };

  /** `light`: a colour, kept with a screen's curve. The graphics card takes that off before it mixes neighbouring dots, so a leaf before a bright sky is eaten by it as in a lens. */
  const picture = async (file: string, again = false, light = true, side?: number) => {
    const answer = await fileOf(new URL(file, pictures).href);
    if (!answer.ok) throw new Error(`${file}: ${answer.status}`);
    const image = await createImageBitmap(await answer.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none", ...(side && { resizeWidth: side, resizeHeight: side, resizeQuality: "high" }) });
    const map = keep(new THREE.Texture(image as never));
    // The card has its own from then on, and the page need not hold a second.
    map.onUpdate = () => image.close();
    map.flipY = false;
    map.colorSpace = light ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    map.generateMipmaps = true;
    if (again) map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.magFilter = THREE.LinearFilter;
    map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    map.needsUpdate = true;
    return map;
  };
  const eye = new THREE.PerspectiveCamera(), into = new THREE.Matrix4();
  eye.matrixAutoUpdate = eye.matrixWorldAutoUpdate = false;
  let there = false, gone = false;
  let early: Promise<THREE.Texture> | null = null; // the fine photograph, where the door has seen to it
  let layNear = async () => {}; // the first metres of the ground
  // Both are tried again whenever somebody looks out and has to do without: a phone's net fails for a moment, or its browser has no room for one more large picture.
  const fining = untilDone(finer), nearing = untilDone(() => layNear()), banding = untilDone(band);
  const rest = () => void fining().then(nearing).then(banding);
  /** The lawn for whoever looks at it from above, once a mirror ceiling has asked for it: the camera stood on the lawn, and what it saw at a flat slant is drawn out fourfold from up there. */
  let lawnAbove: THREE.Mesh | null = null, lawnNear: THREE.Mesh | null = null, askAbove: (() => Promise<void>) | null = null;
  const ready = (async () => {
    // Where the door has seen to the fine photograph (`early.ts`) the garden has it from the first, unless that is long in coming. Or else the small one first: it is there soonest, and by the time the
    // room has opened the fine one is as well.
    const small = () => picture(`${base}small/colour.webp`);
    if (isAhead(base + best)) early = picture(base + best);
    const first = early ? intime(early, small) : small();
    // It takes longest to come, so it sets out now all the same.
    if (!early) void ahead(base + best);
    const [colour, behind, mattes, shape] = await Promise.all([first, picture("behind.webp"), picture("mattes.webp", false, false), fileOf(`${base}shape.bin`).then((answer) => answer.arrayBuffer())]);
    shows(colour);
    U.uBehind.value = behind;
    U.uMattes.value = mattes;
    // First what there is of it: 1, the house has a terrace there; 4, what lies behind is only a part of the picture, and which is said at the end; 8, its sky is an even white.
    // Then how the garden's net is laid, row over row; how many corners and ends of triangles what stands near and what stands nearest have; where the camera stood, in
    // centimetres; how its pictures are bent, in tenths of a degree. Then all corners in centimetres, then which of those two belong together.
    const [what, across, rows, trees, treeEnds, things, thingEnds, x, y, z, ...bends] = new Int32Array(shape, 0, 16), corners = across * rows + trees + things, head = what & 4 ? 80 : 64;
    const [left, top, right, foot] = [...(what & 4 ? new Int32Array(shape, 64, 4) : [0, 0, 1e6, 1e6])].map((v) => v / 1e6);
    U.uPart.value.set(left, top, 1 / (right - left), 1 / (foot - top));
    U.uWhite.value = (what & 8) > 0;
    U.uStep.value = (what & 1) > 0;
    U.uEye.value.set(x / 100, y / 100, z / 100);
    U.uAcross.value.set(...bend(bends[0] / 10, bends[1] / 10, bends[2] / 10));
    U.uUp.value.set(...bend(bends[3] / 10, bends[4] / 10, bends[5] / 10));
    const net = new Uint32Array((across - 1) * (rows - 1) * 6);
    for (let i = 0, j = 0; i < net.length; j += (j + 2) % across ? 1 : 2) for (const by of [0, across, 1, 1, across, across + 1]) net[i++] = j + by;
    let [corner, end] = [head, head + 6 * corners + 2 * (corners % 2)];
    for (const [part, many, ends] of [[0, across * rows, 0], [1, trees, treeEnds], [2, things, thingEnds]] as const) {
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(Float32Array.from(new Int16Array(shape, corner, many * 3), (v) => v / 100), 3));
      geometry.setIndex(new THREE.BufferAttribute(part === 0 ? net : new Uint16Array(shape, end, ends), 1));
      if (many) add(geometry, part);
      [corner, end] = [corner + many * 6, end + ends * 2];
    }
    add(goesOn(U.uEye.value), 0);
    // It belongs to the house, and lies where the glass is: it is not turned with the garden.
    const terrace = await createTerrace(day, base, U, keep, picture);
    for (const mesh of terrace.things) scene.add(mesh);
    askAbove = async () => {
      const mesh = await joins(terrace.above, false);
      if (!gone) lawnAbove = mesh;
    };
    for (const mesh of createEaves(day, place.eaves, { uUp: U.uUp_ }, keep)) scene.add(mesh);
    // Its programs are made before anybody waits for them.
    await Promise.all([renderer.compileAsync(scene, eye), renderer.compileAsync(new THREE.Scene().add(new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), pane.material)), eye)]);
    // It lies some metres off: where a phone has little memory half as many of its dots will do.
    if (terrace.near) layNear = async () => void (lawnNear = await joins(() => terrace.near!(hand && !ample(thisDevice()) ? HALF : undefined)));
    // It is there from the first look as well, where that can be in a moment.
    if (early) await intime(nearing(), async () => undefined);
    there = true;
    // Else the fine photograph goes first: two such pictures at once are much for a phone.
    rest();
  })();
  /** Puts one more piece of lawn into the garden, once its picture and its program are there. */
  async function joins(asked: () => Promise<THREE.Mesh>, visible = true) {
    const mesh = await asked();
    mesh.visible = visible;
    await renderer.compileAsync(new THREE.Scene().add(mesh), eye);
    if (gone) return mesh;
    scene.add(mesh);
    setup.onPicture?.();
    setup.onChange();
    return mesh;
  }
  /** Reads the photograph from this one. The terrace asks for it blurred by so many degrees, whichever it is. */
  function shows(colour: THREE.Texture) {
    U.uColour.value?.dispose();
    U.uColour.value = colour;
    U.uFine.value = Math.log2((colour.image as ImageBitmap).width / 4096);
  }
  /**
   * The same photograph finer, once the room is open: as fine as its panorama is for whoever has a computer's screen, and some twenty dots a degree for whatever is held in the hand. A garden that is
   * less sharp than the frames on the wall beside it looks like a cloth hung behind the glass, and whoever steps up to it with a phone saw the squares its file is packed in.
   */
  async function finer() {
    const coming = early ?? picture(base + best);
    early = null;
    const fine = await coming;
    if (gone) return fine.dispose();
    if (U.uColour.value === fine) return;
    shows(fine);
    // Whoever stands still, or has a device that draws the garden once for each place, would keep the picture made of the coarse one.
    setup.onPicture?.();
    setup.onChange();
  }

  /** The strip along the horizon, finer still, where there is one for this device: last, for it is the least missed. */
  async function band() {
    if (!horizon) return;
    const strip = await picture(base + horizon);
    if (gone) return strip.dispose();
    [U.uHorizon.value, U.uBand.value] = [strip, true];
    setup.onPicture?.();
    setup.onChange();
  }

  const [over, was] = [new THREE.Color(...place.over), new THREE.Color()];
  function behind(from: THREE.PerspectiveCamera, view: GardenView) {
    // The garden stays where it is, and the eye is put before it as it stands before this window.
    into.set(view.sx, 0, 0, GLASS.x - view.sx * view.x, 0, 1, 0, 0, 0, 0, view.sz, GLASS.z - view.sz * view.z, 0, 0, 0, 1);
    eye.projectionMatrix.copy(from.projectionMatrix);
    eye.projectionMatrixInverse.copy(from.projectionMatrixInverse);
    eye.matrixWorld.multiplyMatrices(into, from.matrixWorld);
    eye.matrixWorldInverse.copy(eye.matrixWorld).invert();
    U.uTurn.value = view.turn;
    U.uUp_.value = view.up;
    const [x, y, z] = day.way, [c, s] = [Math.cos(view.turn), Math.sin(view.turn)];
    U.uSun.value.set(x * c + z * s, y, z * c - x * s);
    pane.into(view);
    pane.uniforms.uDrift.value.y = 0.022 * wind.w;
    const clears = renderer.autoClear, alpha = renderer.getClearAlpha();
    renderer.getClearColor(was);
    renderer.setClearColor(over, 1);
    renderer.clear();
    renderer.setClearColor(was, alpha);
    renderer.autoClear = false;
    const above = eye.matrixWorld.elements[13] > ABOVE;
    if (there) rest();
    if (above && askAbove) {
      void askAbove().catch(() => undefined); // it goes on with the photograph
      askAbove = null;
    }
    if (lawnAbove) lawnAbove.visible = above;
    if (lawnNear) lawnNear.visible = !above;
    U.uLaid.value = !above && (lawnNear !== null || day.lawn !== null);
    renderer.render(scene, eye);
    renderer.autoClear = clears;
  }

  // The garden's picture of itself, for what mirrors it in the room: to each side what the window there looks at.
  const seen = keep(new THREE.WebGLCubeRenderTarget(SEEN, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }));
  const round = new THREE.CubeCamera(0.3, 480, seen);
  let views: readonly GardenView[] = [];
  let stale = true;
  function takeSeen() {
    if (!there || views.length === 0) return;
    stale = false;
    const target = renderer.getRenderTarget(), side = new THREE.WebGLRenderTarget(SEEN, SEEN, { type: THREE.HalfFloatType, depthTexture: new THREE.DepthTexture(SEEN, SEEN) });
    const whole = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), pane.material), shown = new THREE.Scene().add(whole);
    whole.matrixAutoUpdate = false;
    whole.frustumCulled = false;
    round.position.set(...outOfGarden(views[0], SEEN_AT));
    round.updateMatrixWorld(true);
    round.coordinateSystem = renderer.coordinateSystem;
    round.updateCoordinateSystem();
    const best = (...asked: ((view: GardenView) => boolean)[]) => asked.map((one) => views.find(one)).find(Boolean) ?? views[0];
    // East, west, up, down, south and north. Past an end wall a look to the east goes out by the corner window there, and one to the west by the other: each has half of that side.
    const past = (sz: number) => [...new Set([true, false].map((west) => best((one) => one.sz === sz && one.round && one.west === west, (one) => one.sz === sz && one.round, (one) => one.sz === sz)))];
    const sides = [[best((one) => !one.west)], [best((one) => one.west)], [views[0]], [views[0]], past(1), past(-1)];
    seen.texture.generateMipmaps = false;
    (round.children as THREE.PerspectiveCamera[]).forEach((from, face) => {
      from.updateMatrixWorld(true);
      if (face === 5) seen.texture.generateMipmaps = true;
      sides[face].forEach((view, half) => {
        // Each from before its own window: from before the first one, another window's garden would be seen from metres behind the place it was taken at, and there the court's limes stand.
        from.matrixWorld.setPosition(...outOfGarden(view, face > 3 && view.round ? ROUND_AT : SEEN_AT));
        from.matrixWorldInverse.copy(from.matrixWorld).invert();
        renderer.setRenderTarget(side);
        behind(from, view);
        pane.reads(side, from, { width: SEEN, height: SEEN });
        pane.uniforms.uRaw.value = true;
        before(from, whole.matrix);
        whole.updateMatrixWorld(true);
        seen.scissorTest = sides[face].length > 1;
        seen.scissor.set(half === eastHalf(from) ? SEEN / 2 : 0, 0, SEEN / 2, SEEN);
        renderer.setRenderTarget(seen, face);
        renderer.render(shown, from);
      });
    });
    seen.scissorTest = false;
    pane.uniforms.uRaw.value = false;
    renderer.setRenderTarget(target);
    whole.geometry.dispose();
    side.depthTexture?.dispose();
    side.dispose();
    setup.inside.seen.value = seen.texture;
    setup.inside.seenAt.value.set(round.position.x, round.position.y, round.position.z, 1);
    setup.onPicture?.();
  }

  // While the photoreal look is still on its way the ordinary one draws the room: it has that same picture for a garden, hung round the house, which is coarse and there at once.
  const hung = keep(afar(place, seen.texture, () => views));

  let paused = false;
  let last = 0;
  const nothing = () => {};
  return {
    group: new THREE.Group().add(hung.mesh),
    kind: key,
    pane,
    sunny: day.sun !== null,
    look(plan) {
      views = viewsOf(plan);
      stale = true;
    },
    behind,
    ready,
    parts: { east: 1, round: 2 },
    reach: () => 24,
    layout: nothing,
    update(now) {
      if (stale) takeSeen();
      if (!paused && last) wind.w = (wind.w + Math.min(0.1, (now - last) / 1000)) % 3600;
      last = now;
      return !paused;
    },
    shadows: nothing,
    flip: nothing,
    picture: () => false,
    mirror: nothing,
    apart: () => new THREE.Group(),
    follow: nothing,
    sun: nothing,
    drawn: nothing,
    setSeason: nothing,
    setMood(name: MoodKey) {
      pane.mood(name);
      hung.mood(name);
      stale = true;
      setup.onChange();
    },
    setDetail: nothing,
    pause(on, to = null) {
      paused = on;
      if (to !== null) wind.w = to;
    },
    step(dt) {
      wind.w += dt;
    },
    settle: nothing,
    fading: () => false,
    describe: () => ({ season: key === "lawn" ? "autumn" : "summer", mood: "daylight", cards: 0, shapes: scene.children.length, half: 15, leaves: "plain", pictures: there ? 1 : 0, frames: 0, sun: day.sun ? 1 : 0, birds: null, lamps: { count: 0, inTheirLight: 0, workedOut: 0, lit: 0 } }),
    dispose() {
      gone = true;
      for (const one of held) one.dispose();
      if (setup.inside.seen.value !== seen.texture) return;
      setup.inside.seen.value = null;
      setup.inside.seenAt.value.w = 0;
    },
  };
}
