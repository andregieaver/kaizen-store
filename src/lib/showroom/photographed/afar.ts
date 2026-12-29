// What the ordinary look has for a photographed garden (D1080) while the photoreal one is still on its way: the garden's picture of itself (`takeSeen` in `garden.ts`), which is coarse and there at once,
// hung round the house. That picture is made for what mirrors it in the room, so what was done to it for that is undone here, and it is read where things lie.

import * as THREE from "three";

import type { MoodKey, Triple } from "../options";
import { GLASS, TOP } from "./outdoors";
import { DULL, KEEPS, LAWNLY } from "./pane";
import { LATE, type Place } from "./places";
import { type GardenView, outOfGarden, viewAt } from "./views";

/**
 * Where a side of that picture is taken: so far outside the glass, so high. The side past an end wall is taken from before the corner's own pane there: from
 * the middle of the window wall one looks along the house, into the shade under the court's limes, and black lacquer showed the blinds of a bright corner window with black gaps.
 */
export const SEEN_AT: Triple = [GLASS.x + 0.4, 1.5, 0], ROUND_AT: Triple = [GLASS.x - 0.8, 1.5, GLASS.z + 0.4];

/** How long a side of the picture is, in dots. */
export const SEEN = 512;
/** How far off, in metres, all is taken to be that is not ground: about where the court's limes and the lawn's great tree stand, or their feet would be bent. */
const FAR = 20;
/**
 * What the photoreal look's film makes of that pane, as near as the ordinary look's comes to it: how much brighter it has it, and how much of its colours it keeps, of a bright sky's only a third of that.
 * After dusk the panes mirror the room as well, which lies over the dark garden as a haze (`veil`); with the works' lamps alone there is little of either.
 */
export const SHOWS: Record<MoodKey, { light: number; keeps: number; veil: number }> = { daylight: { light: 0.85, keeps: 0.74, veil: 0 }, evening: { light: 1.6, keeps: 1, veil: 0.026 }, spotlight: { light: 0.9, keeps: 1, veil: 0.012 } };

const VERTEX = /* glsl */ `
varying vec3 vWay;
void main() { vec4 place = modelMatrix * vec4(position, 1.0); vWay = place.xyz - cameraPosition; gl_Position = projectionMatrix * viewMatrix * place; }`;
export const AFAR = /* glsl */ `
uniform samplerCube uSeen;
uniform vec3 uAt[2];                 // where what lies to the east and to the west was taken from
uniform vec4 uEnd[2];                // and past the end wall, where a corner window has a place of its own there (w: which way that is, 0 for none)
uniform bool uDay;
uniform vec3 uLit;
uniform float uRays, uContrast, uKeeps, uVeil;
varying vec3 vWay;
const float FAR = ${FAR.toFixed(1)}, GROUND = ${TOP.toFixed(2)};
${LAWNLY}
bool past(vec3 to, float way) { return to.z * way > max(abs(to.x), abs(to.y)); }
void main() {
  // The picture knows no distances. What is below the eye lies on the ground, though, and is looked for there: read by its direction alone the slabs before the glass were a lawn.
  vec3 d = normalize(vWay);
  float high = cameraPosition.y - GROUND, far = d.y < -0.0005 && high > 0.0 ? min(high / -d.y, FAR) : FAR, dot_ = length(fwidth(d));
  vec3 ray = d * far;
  int side = d.x < 0.0 ? 1 : 0;
  vec3 to = cameraPosition - uAt[side] + ray;
  float way = uEnd[side].w;
  if (way != 0.0 && past(to, way)) {
    vec3 from = cameraPosition - uEnd[side].xyz + ray;
    if (past(from, way)) to = from;
    else if (far >= FAR) to = ray;
    else {
      // Close by the corner there is ground that neither place saw. It is like that before the middle of the glass, so that is laid there: turned round the corner where it is the end wall's, and to and fro.
      float out_ = d.x < 0.0 ? -1.0 : 1.0;
      if (from.z * way > to.x * out_) to = vec3(from.z * way * out_, from.y, from.x);
      float reach = 0.98 * max(abs(to.x), abs(to.y));
      to.z = reach - abs(mod(to.z + reach, 4.0 * reach) - 2.0 * reach);
    }
  }
  // Near the glass it was taken from nearer by than one stands, and is finer than the dots here: the grating there was a row of black specks.
  vec3 c = textureLod(uSeen, to, log2(max(${(SEEN / 2).toFixed(1)} * dot_ * far / length(to), 1.0))).rgb;
  // Its colours are made stronger for mirrors, which take that off again (pane.ts); behind the glass itself the lawn would be a poisonous green.
  c = max(mix(vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))), c, ${KEEPS.toFixed(2)}), 0.0);
  // By day what is bright was held back for dull floors: without this a noon came in as a dusk.
  if (uDay) c /= max(uRays * ${DULL.by.toFixed(2)} - max(c.r, max(c.g, c.b)) / ${DULL.from.toFixed(2)}, 0.1);
  c *= uLit;
  if (uDay) c = lawnly(c, uContrast);
  float grey = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(grey), c, uKeeps * (uDay ? 1.0 - 0.67 * smoothstep(0.6, 1.3, c.b) : 1.0)) + uVeil;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Where an eye finds the garden's sides taken from: before its own room's windows, to the east and to the west, and past the end wall there. */
export function sidesFor(views: readonly GardenView[], eye: Triple): { at: [Triple, Triple]; end: [Triple, Triple]; way: [number, number] } {
  const here = viewAt(views, eye), own = here ? views.filter(({ room }) => room === here.room) : [];
  // From the passage it is read by its direction alone. So it is along the glass of another room than the first: the side to the east is the first one's, turned otherwise than its own.
  if (!own.length) return { at: [[eye[0], SEEN_AT[1], eye[2]], [eye[0], SEEN_AT[1], eye[2]]], end: [eye, eye], way: [0, 0] };
  const of = [false, true].map((west) => own.find((view) => view.west === west) ?? own[0]);
  const ends = [false, true].map((west) => own.find((view) => view.round && view.west === west) ?? own.find((view) => view.round));
  if (here!.room !== views[0].room) return { at: of.map((view) => [outOfGarden(view, SEEN_AT)[0], SEEN_AT[1], eye[2]]) as [Triple, Triple], end: [eye, eye], way: [0, 0] };
  return {
    at: of.map((view) => outOfGarden(view, SEEN_AT)) as [Triple, Triple],
    end: ends.map((view) => (view ? outOfGarden(view, ROUND_AT) : eye)) as [Triple, Triple],
    way: ends.map((view) => view?.sz ?? 0) as [number, number],
  };
}

export function afar(place: Place, seen: THREE.CubeTexture, views: () => readonly GardenView[]) {
  const uniforms = {
    uSeen: { value: seen }, uAt: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uEnd: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uDay: { value: true }, uLit: { value: new THREE.Vector3() }, uRays: { value: place.rays }, uContrast: { value: place.depth }, uKeeps: { value: 1 }, uVeil: { value: 0 },
  };
  const geometry = new THREE.SphereGeometry(200, 24, 16), material = new THREE.ShaderMaterial({ vertexShader: VERTEX, fragmentShader: AFAR, uniforms, side: THREE.BackSide, depthWrite: false });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  // A mirror draws it for an eye of its own.
  const eye = new THREE.Vector3();
  mesh.onBeforeRender = (_, __, camera) => {
    const { at, end, way } = sidesFor(views(), eye.setFromMatrixPosition(camera.matrixWorld).toArray());
    at.forEach((one, i) => uniforms.uAt.value[i].set(...one));
    end.forEach((one, i) => uniforms.uEnd.value[i].set(...one, way[i]));
    material.uniformsNeedUpdate = true;
  };
  return {
    mesh,
    mood(name: MoodKey) {
      const day = name === "daylight", { light, keeps, veil } = SHOWS[name];
      uniforms.uDay.value = day;
      uniforms.uLit.value.set(...(day ? place.lit : LATE)).multiplyScalar(light);
      uniforms.uKeeps.value = keeps;
      uniforms.uVeil.value = veil;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
