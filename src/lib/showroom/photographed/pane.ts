// What a pane shows of a photographed garden (D1080): as bright as a camera has it that is set for the room, past the lens, and by dusk and at night with what is left of its
// light. Stands in for the pane of `photo-garden.ts`, which has the drawn garden.

import * as THREE from "three";

import { rangeOf } from "../mirrored-eye";
import type { MoodKey } from "../options";
import { GLASS, HOUSE } from "./outdoors";
import type { Place } from "./places";
import type { GardenView } from "./views";

/** What is brighter than `from` in the garden is held back, to no more than `by` over that: the sky, which is white on the screen even so (`garden.ts`). */
export const HELD = { from: 0.35, by: 0.35 };

/** With how many looks a garden that stands still is drawn, each a part of a dot aside of the others: what is straight and hard out there, as a gutter is, would have steps with one. */
export const LOOKS = 16;
/** While the wind blows, with how many before it a look is put together at most: more would smear the leaves. */
export const WINDY = 4;
/** An eye that is a part of a dot aside: the looks lie over the dot evenly, and a little beyond it, as a lens spreads a point. */
export function aside(camera: THREE.PerspectiveCamera, look: number, { width, height }: { width: number; height: number }, eye: THREE.PerspectiveCamera): THREE.PerspectiveCamera {
  const off = 0.5 * Math.sqrt(look / LOOKS), turn = look * 2.399963;
  eye.copy(camera, false);
  eye.projectionMatrix.elements[8] += (2 * off * Math.cos(turn)) / width;
  eye.projectionMatrix.elements[9] += (2 * off * Math.sin(turn)) / height;
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
  eye.matrixWorld.copy(camera.matrixWorld);
  eye.matrixWorldInverse.copy(camera.matrixWorldInverse);
  eye.matrixAutoUpdate = false;
  eye.matrixWorldAutoUpdate = false;
  return eye;
}
/** How a look goes over those before it: as one of all there are by then. */
export function over(material: THREE.Material, look: number): void {
  material.blending = look === 0 ? THREE.NoBlending : THREE.CustomBlending;
  material.blendSrc = material.blendSrcAlpha = THREE.ConstantAlphaFactor;
  material.blendDst = material.blendDstAlpha = THREE.OneMinusConstantAlphaFactor;
  material.blendAlpha = 1 / (look + 1);
}

/** The lawn's own light, about which light and dark are told apart by more than in the photograph; and in the pictures' measure, about which the sun's shades are opened. */
const LAWN = 1.15, GRASS = 0.2;
/** Of a hue the room's own shader keeps so much in what its mirrors show of the garden (`outdoors` in `glsl/windows.ts`): that is made up for. */
export const KEEPS = 0.7;
/** And of its light by day: so many times as bright as its own share says, and less the brighter it is, about `from`. */
export const DULL = { by: 1.9, from: 0.75 };
/** Light and dark told apart by more than in the photograph, about the lawn's own light. */
export const LAWNLY = /* glsl */ `vec3 lawnly(vec3 c, float much) { return c * pow(max(dot(c, vec3(0.25, 0.65, 0.1)), 1e-3) / ${LAWN.toFixed(2)}, much - 1.0); }`;

export const PANE = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 vPlace;
in float vFar;
out vec4 outColor;
uniform sampler2D uFrom, uDepth;
uniform vec4 uLit;
uniform vec4 uRange;                 // how far off a place is, by where in the picture it is and how deep (mirrored-eye.ts)
uniform vec2 uStep, uPart;           // a dot of the picture, and how much of uFrom it is
uniform vec3 uFromEye;
uniform vec4 uInto;                  // the house's corner, and which way the garden's axes run there (views.ts)
uniform bool uRaw;                   // for what mirrors it in the room: as bright as that has it, and without the pane
uniform bool uLate;                  // no day any more: what is left of its light follows
uniform vec4 uSky;                   // what the sky gives, and how far the shades are opened
uniform vec4 uRoom;                  // what the room's lamps throw out, and how much of its colours an eye still tells
uniform vec3 uHigh, uLow;
uniform float uRays, uContrast, uShare, uCalm;
uniform vec2 uDrift;                 // how much thicker clouds keep back, and how far they have gone
vec3 at_(vec2 at) { return texture(uFrom, min(at, 1.0 - 0.5 * uStep) * uPart).rgb; }
float chance_(vec2 p) { vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float even(vec2 p) {
  vec2 i = floor(p), v = p - i;
  v *= v * (3.0 - 2.0 * v);
  return mix(mix(chance_(i), chance_(i + vec2(1.0, 0.0)), v.x), mix(chance_(i + vec2(0.0, 1.0)), chance_(i + 1.0), v.x), v.y);
}
void main() {
  vec2 at = gl_FragCoord.xy * uStep;
  // The photograph lies on its walls and is read from the side, which blurs it by half a dot: that is taken back, but never past what lies beside it, or a rim would show along the sky.
  vec3 c = at_(at), low_ = c, high_ = c, round_c = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec3 beside = at_(at + uStep * (i < 2 ? vec2(i == 0 ? 1.0 : -1.0, 0.0) : vec2(0.0, i == 2 ? 1.0 : -1.0)));
    round_c += 0.25 * beside; low_ = min(low_, beside); high_ = max(high_, beside);
  }
  // A photographer of rooms closes the lens until the far trees are as sharp as the frames on the wall.
  c = clamp(c + 0.45 * (c - round_c), low_ * 0.94, high_ * 1.03);
  // The garden was drawn pressed together, so that a speck of sun did not outweigh all its neighbours.
  c /= max(1.0 - max(c.r, max(c.g, c.b)), 1e-3);
  // How many times as bright the sky was before it was held back: that much of it the lens throws about (film.ts).
  float most = max(c.r, max(c.g, c.b)), over_ = max(most - ${HELD.from.toFixed(2)}, 0.0), was = over_ > 0.0 ? (most - over_ + over_ / max(1.0 - over_ / ${HELD.by.toFixed(2)}, 0.05)) / most : 1.0;
  float light = max(dot(c, vec3(0.25, 0.65, 0.1)), 1e-4), far = uRange.w / min(dot(uRange.xyz, vec3(at, 1.0)) + texture(uDepth, at * uPart).r, uRange.w / 480.0);
  vec3 there = uFromEye + (vPlace - uFromEye) * far / vFar, d = normalize(there - uFromEye);
  // A sensor has wet grass greener than an eye does. In the dusk an eye tells hardly any green, and the lamps' light on the grass by the glass brought all of it back.
  c.g -= (uLate ? 0.85 : uCalm) * max(c.g - max(c.r, c.b), 0.0);
  if (uLate) {
    vec2 out_ = vec2(uInto.z, uInto.w) * (there.xz - uInto.xy);
    float off = max(max(out_.x, out_.y), 0.0);
    // A carpet of leaves and pale stone would stand out of the dusk as if something lit them: what is brighter than a crown comes nearer to one. A puddle is as bright as the sky it mirrors, and no lamp makes it so: of that no more is taken than dry stone has. What the lamps throw out comes by the glass, which is as high as the house is there: near it is lit from all of it, and what lies farther off by less and less.
    c = mix(mix(vec3(light), c, uRoom.w) * pow(light / ${GRASS.toFixed(2)}, uSky.w - 1.0) * pow(max(light / ${(GRASS / 2).toFixed(2)}, 1.0), -0.55) * uSky.rgb + min(c, 0.3) * uRoom.rgb * (1.0 - off / sqrt(off * off + ${((HOUSE * HOUSE) / 9).toFixed(2)})), mix(uLow, uHigh, pow(clamp(d.y / 0.75, 0.0, 1.0), 0.7)), texture(uFrom, min(at, 1.0 - 0.5 * uStep) * uPart).a);
    was = 1.0;
  } else {
    // As a cloud goes by, its sun and its shades go together, and under a white sky the clouds are seldom of one thickness: broad patches of a little less light drift over the lawn.
    c *= pow(light / ${GRASS.toFixed(2)}, 0.3 * (uShare - 1.0)) * mix(0.85, 1.0, uShare);
    c *= 1.0 - uDrift.x * smoothstep(0.35, 0.75, even(there.xz * 0.055 + uDrift.y));
  }
  if (uRaw) {
    // What is bright is held back once more: a dull floor blurs sky and crowns together, and would have one pale sheen on it.
    if (!uLate) c *= uRays * ${DULL.by.toFixed(2)} / (1.0 + max(c.r, max(c.g, c.b)) / ${DULL.from.toFixed(2)});
    float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
    outColor = vec4(max(grey + (c - grey) / ${KEEPS.toFixed(2)}, 0.0), 1.0);
    return;
  }
  c *= uLit.rgb;
  if (!uLate) c *= pow(max(dot(c, vec3(0.25, 0.65, 0.1)), 1e-3) / ${LAWN.toFixed(2)}, uContrast - 1.0);
  // Dust on the glass, which nobody minds until the light stands behind it: a little more of it low down.
  vec2 q = vec2(vPlace.x + vPlace.z, vPlace.y);
  float dust = (0.004 + 0.02 * exp(-vPlace.y / 0.34)) * (0.3 + 1.2 * even(q * vec2(5.0, 2.2) + 7.0)) * (0.6 + 0.8 * even(q * vec2(170.0, 90.0)));
  if (!uLate) c = c * (1.0 - 1.4 * dust) + uLit.rgb * 1.4 * dust;
  outColor = vec4(c, was);
}`;

/** Where a pane lies, for either garden's. */
export const PANE_VERTEX = /* glsl */ `
in vec3 position;
out vec3 vPlace;
out float vFar;
uniform mat4 projectionMatrix, viewMatrix, modelMatrix;
void main() {
  vec4 place = modelMatrix * vec4(position, 1.0);
  vPlace = place.xyz;
  gl_Position = projectionMatrix * viewMatrix * place;
  vFar = gl_Position.w;
  // Nobody asks how deep a pane lies, and one that is nearer than a mirror must not be cut off by it.
  gl_Position.z = 0.0;
}`;

/** What the panes of a photographed garden are drawn with. `share`: how much of the sun the clouds let by, `lit`: its light in the look's measure (`light` in photo-garden.ts). */
export function paneOf(place: Place) {
  const uniforms = {
    uFrom: { value: null as THREE.Texture | null }, uDepth: { value: null as THREE.Texture | null }, uLit: { value: new THREE.Vector4(1, 1, 1, 0) }, uRange: { value: new THREE.Vector4() },
    uStep: { value: new THREE.Vector2() }, uPart: { value: new THREE.Vector2(1, 1) }, uFromEye: { value: new THREE.Vector3() }, uInto: { value: new THREE.Vector4(GLASS.x, GLASS.z, 1, 1) },
    uRaw: { value: false }, uLate: { value: false }, uSky: { value: new THREE.Vector4() }, uRoom: { value: new THREE.Vector4() }, uHigh: { value: new THREE.Vector3() }, uLow: { value: new THREE.Vector3() },
    uRays: { value: place.rays }, uContrast: { value: place.depth }, uShare: { value: 1 }, uCalm: { value: place.calm }, uDrift: { value: new THREE.Vector2(place.drifts, 0) },
  };
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: PANE_VERTEX, fragmentShader: PANE, uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  return {
    material,
    uniforms,
    mood(name: MoodKey) {
      uniforms.uLate.value = name !== "daylight";
      if (name === "daylight") return;
      const { sky, flat, colour, room, high, low } = place.hours[name];
      uniforms.uSky.value.set(...sky, flat);
      uniforms.uRoom.value.set(...room, colour);
      uniforms.uHigh.value.set(...high);
      uniforms.uLow.value.set(...low);
    },
    /** Reads the garden from this picture of it, of which the first `width` times `height` dots are drawn, as this eye saw it. */
    reads(from: THREE.WebGLRenderTarget, eye: THREE.PerspectiveCamera, { width, height }: { width: number; height: number }) {
      uniforms.uFrom.value = from.texture;
      uniforms.uDepth.value = from.depthTexture;
      uniforms.uStep.value.set(1 / width, 1 / height);
      uniforms.uPart.value.set(width / from.width, height / from.height);
      uniforms.uFromEye.value.setFromMatrixPosition(eye.matrixWorld);
      uniforms.uRange.value.set(...rangeOf(eye.projectionMatrix.elements));
    },
    into: (view: GardenView) => void uniforms.uInto.value.set(view.x, view.z, view.sx, view.sz),
  };
}
