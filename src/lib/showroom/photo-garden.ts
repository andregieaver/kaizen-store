// The garden behind the photoreal room's windows (D1080). It is the same living garden the ordinary look has (`garden.ts`), drawn through the
// windows' panes into the layer that lies under the room's own picture (`Outside` in `photo.ts`), in the look's measure of light: by day two to
// three stops brighter than the room, as in a photograph taken for the room, and in the evening the dusk with its lamps.

import * as THREE from "three";

import type { Piece } from "./light-map";
import type { MoodKey, SeasonKey } from "./options";
import { OUTDOORS } from "./glsl/windows";
import type { GardenSeen, Outside } from "./photo";
import { SUN_WAY } from "./photo-look";

/**
 * What the garden's own measure of light, in which white stone in the sun is just short of 1, comes to in this look's, and how much light lies
 * over all of it. By day a camera set for works on a wall has a sunlit terrace two or three stops too bright: stone and sky burn out, and lawn
 * and leaves are pale, with little between their lights and their shadows. In the evening it is by eye.
 */
const LIT: Record<MoodKey, readonly [number, number, number, number]> = { daylight: [14.6, 14.2, 13.2, 0.18], evening: [0.4, 0.4, 0.4, 0], spotlight: [0.3, 0.3, 0.3, 0] };
/** Two sheets of glass keep a little of what passes, red most: seen through them everything is a touch greener. A tenth is off already (`GARDEN_GLASS`). */
const THROUGH = [0.88, 0.93, 0.9, 1] as const;
/** Snow, and leaves that have gone yellow, throw back more light than lawns and hedges do. A camera set for the green garden has them white all over, so by day it is closed for them: snow keeps its shadows, and an autumn its colours. */
const CLOSED: Partial<Record<SeasonKey, number>> = { autumn: 0.72, winter: 0.55 };
export const gardenLit = (mood: MoodKey, season: SeasonKey = "summer") => LIT[mood].map((v, i) => v * THROUGH[i] * (i < 3 && mood === "daylight" ? (CLOSED[season] ?? 1) : 1)) as [number, number, number, number];
/**
 * How the camera has the garden. soft: how far a point of it is spread, as a share of the picture's width, by a lens that is set on the works
 * (`focus` metres off); late: the same in the evening. The rest is for the day. air: what the light in the air lays over it for each metre, on
 * top of the garden's own: beside leaves in the shade even a little is much, and so the trees at the far end are paler than the box by the
 * glass. leaf: the garden's leaves are drawn some thirty centimetres wide. They are broken up into leaves of their true size, by up to so many
 * metres, and by no more than `stray` of how far off they are; and no two of those are lit alike (`tell`).
 */
const LENS = { soft: 0.0023, focus: 4, late: 0.0014, air: 0.0005, leaf: 0.13, stray: 0.005, tell: 0.5 };
/** How large leaves are, in metres: which of these is seen goes by how far off they stand. */
const GRAINS = [0.12, 0.06, 0.03];

const VERTEX = /* glsl */ `
in vec3 position;
out vec3 vPlace;
out float vFar;
uniform mat4 projectionMatrix, viewMatrix;
void main() { vPlace = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); vFar = gl_Position.w; }`;
/** What a pane shows: the garden as it was drawn, as bright as this look has it. What the glass mirrors away the garden has taken off itself. */
const FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 vPlace;
in float vFar;
out vec4 outColor;
uniform sampler2D uFrom, uDepth;
uniform vec4 uLit;
uniform vec2 uStep, uSees, uRange;   // a dot of the picture; how much of it something takes that is as large as it is far off; and from where to where the eye sees
uniform vec3 uFromEye;
${OUTDOORS}
vec3 three(vec3 p) {
  vec3 q = fract(p * vec3(0.1031, 0.1030, 0.0973));
  q += dot(q, q.yxz + 33.33);
  return fract((q.xxy + q.yxx) * q.zyx);
}
// Three even noises at once, from -0.5 to 0.5.
vec3 grains(vec3 p) {
  vec3 i = floor(p), v = p - i;
  v *= v * (3.0 - 2.0 * v);
  vec2 e = vec2(0.0, 1.0);
  return mix(mix(mix(three(i), three(i + e.yxx), v.x), mix(three(i + e.xyx), three(i + e.yyx), v.x), v.y),
    mix(mix(three(i + e.xxy), three(i + e.yxy), v.x), mix(three(i + e.xyy), three(i + 1.0), v.x), v.y), v.z) - 0.5;
}
// Leaves are what is green, or as yellow and red as an autumn's; not stone, water, sky, bark or snow.
float leafy(vec2 at) {
  vec3 c = texture(uFrom, at).rgb;
  float most = max(max(c.r, c.g), 1e-4);
  return smoothstep(0.2, 0.4, 1.0 - c.b / most - 0.3 * smoothstep(0.0, 0.1, (c.r - c.g) / most));
}
// How far off that is which is seen there, in metres.
float farAt(vec2 at) { return uRange.x * uRange.y / (uRange.y - texture(uDepth, at).r * (uRange.y - uRange.x)); }
void main() {
  vec2 at = gl_FragCoord.xy * uStep;
  float lit = 1.0, soft = ${LENS.late.toFixed(4)};
  if (uLit.w > 0.0) {
    float behind = farAt(at), far = behind, leaf = leafy(at);
    // What is seen behind leaves, close beside them, is broken up with them: the sky between two of them has no smooth outline.
    for (int i = 0; i < 4; i++) {
      vec2 by = at + ${(LENS.stray / 2).toFixed(5)} * uSees * vec2(i < 2 ? 1.0 : -1.0, i % 2 == 0 ? 1.0 : -1.0);
      float before = farAt(by), too = before < 0.87 * behind ? leafy(by) : 0.0;
      if (too > leaf) { leaf = too; far = before; }
    }
    soft = ${LENS.soft.toFixed(4)} * clamp(1.0 - ${LENS.focus.toFixed(1)} / far, 0.2, 1.0);
    vec3 there = uFromEye + (vPlace - uFromEye) * far / vFar;
    float stray = min(${LENS.leaf.toFixed(2)} / far, ${LENS.stray.toFixed(4)});
    // Not what lies on the ground: the lawn has its edge, and the pool mirrors leaves in water.
    leaf *= smoothstep(0.06, 0.12, there.y);
    if (leaf > 0.0) {
      vec3 n = vec3(0.0);
      for (int i = 0; i < ${GRAINS.length}; i++) {
        float size = i == 0 ? ${GRAINS[0]} : i == 1 ? ${GRAINS[1]} : ${GRAINS[2]}, seen = size / far;
        // Neither those that are finer than a dot nor those as large as the ones that were drawn.
        float k = smoothstep(0.9, 2.4, seen * uSees.y / uStep.y) * smoothstep(0.0012, 0.0026, seen) * (1.0 - smoothstep(0.006, 0.012, seen));
        if (k > 0.0) n += k * grains(there / size + float(i) * 17.0);
      }
      at += leaf * stray * n.xy * uSees;
      lit += leaf * ${LENS.tell.toFixed(2)} * n.z;
    }
  }
  vec2 off = max(0.8, soft / uStep.x) * uStep;
  vec3 c = vec3(0.0);
  for (int i = 0; i < 13; i++) { float turn = 0.3 + float(i) * 2.399963; c += texture(uFrom, at + off * sqrt((float(i) + 0.5) / 13.0) * vec2(cos(turn), sin(turn))).rgb; }
  outColor = vec4(outdoors(c / 13.0 * lit, uLit), 1.0);
}`;

interface Pane { mesh: THREE.Mesh; box: THREE.Box3; n: THREE.Vector3; at: THREE.Vector3 }

/** `edges`: with how many looks at each dot the garden is drawn, for a picture of so many dots (`photo-plan.ts`). */
export function photoGarden(renderer: THREE.WebGLRenderer, { made: garden, lively, edges }: Pick<GardenSeen, "made" | "lively"> & { edges: (dots: number) => number }) {
  const lit = { value: new THREE.Vector4() };
  const nothing = { value: null as THREE.Texture | null };
  const uniforms = { uLit: lit, uFrom: { ...nothing }, uDepth: { ...nothing }, uStep: { value: new THREE.Vector2() }, uSees: { value: new THREE.Vector2() }, uRange: { value: new THREE.Vector2() }, uFromEye: { value: new THREE.Vector3() } };
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  let own: THREE.WebGLRenderTarget | null = null;
  function drop() {
    own?.depthTexture?.dispose();
    own?.dispose();
  }
  /** The garden's picture of its own, as large as the one its panes are drawn into. It is all edges, which are smoothed here. */
  function ownFor({ width, height }: THREE.WebGLRenderTarget): THREE.WebGLRenderTarget {
    const samples = edges(width * height);
    if (own && own.width === width && own.height === height && own.samples === samples) return own;
    drop();
    own = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(width, height) });
    uniforms.uFrom.value = own.texture;
    uniforms.uDepth.value = own.depthTexture;
    uniforms.uStep.value.set(1 / width, 1 / height);
    return own;
  }
  const scene = new THREE.Scene();
  const panes: Pane[] = [];
  const seenFrom = new THREE.Matrix4();
  const inView = new THREE.Frustum();
  const size = new THREE.Vector4();
  const corner = new THREE.Vector4();
  const clear = () => {
    for (const { mesh } of panes.splice(0)) mesh.geometry.dispose();
    scene.clear();
  };

  /** The stretch of the picture the panes in view take, in dots: the garden need not be drawn outside it. */
  function stretch(camera: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget): THREE.Vector4 {
    let [x0, y0, x1, y1] = [1, 1, -1, -1];
    seenFrom.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    for (const { mesh } of panes) {
      if (!mesh.visible) continue;
      const place = mesh.geometry.getAttribute("position");
      for (let i = 0; i < place.count; i += 1) {
        corner.set(place.getX(i), place.getY(i), place.getZ(i), 1).applyMatrix4(seenFrom);
        // A corner behind the eye may lie anywhere: then all of the picture is taken.
        if (corner.w < 0.05) return size.set(0, 0, target.width, target.height);
        [x0, x1] = [Math.min(x0, corner.x / corner.w), Math.max(x1, corner.x / corner.w)];
        [y0, y1] = [Math.min(y0, corner.y / corner.w), Math.max(y1, corner.y / corner.w)];
      }
    }
    // Some dots more on every side: a pane's picture is taken from beside it too, as far as the lens spreads and leaves stray.
    const more = Math.ceil(LENS.soft * target.width + (LENS.stray / 2) * camera.projectionMatrix.elements[5] * target.height) + 1;
    const dot = (v: number, whole: number, by: number) => Math.min(whole, Math.max(0, Math.round((v * 0.5 + 0.5) * whole) + by));
    const [a, b] = [dot(x0, target.width, -more), dot(y0, target.height, -more)];
    return size.set(a, b, dot(x1, target.width, more) - a, dot(y1, target.height, more) - b);
  }

  const outside: Outside = {
    fine: true,
    seen(camera) {
      if (!garden()) return false;
      const at = camera.matrixWorld.elements;
      inView.setFromProjectionMatrix(seenFrom.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      for (const { mesh, box, n, at: o } of panes) mesh.visible = inView.intersectsBox(box) && n.x * (at[12] - o.x) + n.z * (at[14] - o.z) > 0;
      return panes.some(({ mesh }) => mesh.visible);
    },
    moves: () => lively() || garden()?.fading() === true,
    draw(camera, target) {
      const made = garden();
      if (!made) return;
      const { x, y, z: w, w: h } = stretch(camera, target);
      if (w < 1 || h < 1) return;
      // There is one sun: the roof's patches of it and the garden's shadows go the same way.
      made.sun(SUN_WAY);
      const mine = ownFor(target);
      mine.scissor.set(x, y, w, h);
      mine.scissorTest = true;
      renderer.setRenderTarget(mine);
      renderer.clear();
      made.drawn(camera, lit.value.w > 0 ? LENS.air : 0);
      uniforms.uSees.value.set(camera.projectionMatrix.elements[0] / 2, camera.projectionMatrix.elements[5] / 2);
      uniforms.uFromEye.value.setFromMatrixPosition(camera.matrixWorld);
      uniforms.uRange.value.set(camera.near, camera.far);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    },
  };

  return {
    outside,
    /** The garden's light in this look, as the glass lets it through. */
    lit,
    light(mood: MoodKey, season: SeasonKey) {
      lit.value.set(...gardenLit(mood, season));
    },
    /** The room's windows have these panes now. */
    glaze(pieces: readonly Piece[]) {
      clear();
      for (const { o, u, v } of pieces) {
        const place = new Float32Array([[0, 0], [1, 0], [0, 1], [1, 1]].flatMap(([s, t]) => [0, 1, 2].map((k) => o[k] + u[k] * s + v[k] * t)));
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(place, 3));
        geometry.setIndex([0, 1, 3, 0, 3, 2]);
        geometry.computeBoundingBox();
        const n = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).normalize();
        const mesh = new THREE.Mesh(geometry, material);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        scene.add(mesh);
        panes.push({ mesh, box: geometry.boundingBox!.expandByScalar(0.001), n, at: new THREE.Vector3(...o) });
      }
    },
    dispose() {
      clear();
      material.dispose();
      drop();
    },
  };
}
