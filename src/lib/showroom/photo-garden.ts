// The garden behind the photoreal room's windows (D1080). It is the same living garden the ordinary look has (`garden.ts`), drawn through the
// windows' panes into the layer that lies under the room's own picture (`Outside` in `photo.ts`), in the look's measure of light: by day far
// brighter than the room, and held back so that one can tell what stands there (`BURNT` in `glsl/windows.ts`), and in the evening the dusk with its lamps. Where the owner chose a photograph
// of a garden (`photographed/`), it is drawn into the same layer, through panes of its own.

import * as THREE from "three";

import { BURNT_OUT, OUTDOORS } from "./glsl/windows";
import type { Piece } from "./light-map";
import { before, behindMirror, horizonOf, rangeOf } from "./mirrored-eye";
import type { HangingPlan } from "./hanging";
import type { MoodKey, OutsideKey, SeasonKey } from "./options";
import type { GardenSeen, Outside } from "./photo";
import { SUN_WAY } from "./photo-look";
import { isPhotographed, type Photographed } from "./photographed/garden";
import { aside, LOOKS, over, PANE_VERTEX } from "./photographed/pane";
import { LATE, PLACES } from "./photographed/places";
import { type GardenView, viewAt, viewsOf } from "./photographed/views";

/**
 * What the garden's own measure of light, in which white stone in the sun is just short of 1, comes to in this look's, and how much light lies
 * over all of it. By day a camera set for works on a wall has a sunlit terrace two or three stops too bright: stone and sky burn out, and lawn
 * and leaves are pale, with little between their lights and their shadows. In the evening it is by eye.
 */
const LIT: Record<MoodKey, readonly [number, number, number, number]> = { daylight: [15.7, 14.2, 11.8, 0.18], evening: [0.4, 0.4, 0.4, 0], spotlight: [0.3, 0.3, 0.3, 0] };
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
/** How far aside, as an angle, a mirror's plates show the garden at most: they lean, wave and belly (`glsl/mirror.ts`). */
const ASIDE = 0.015;

/**
 * What a pane shows: the garden as it was drawn, as bright as this look has it. What the glass mirrors away the garden has taken off itself. For
 * a mirror (`uRaw`) the garden's light is left as it is: the room's own shader sees to that (`gardenSeen` in `glsl/mirror.ts`).
 */
export const GARDEN_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 vPlace;
in float vFar;
out vec4 outColor;
uniform sampler2D uFrom, uDepth;
uniform vec4 uLit;
uniform vec4 uRange;                 // how far off a place is, by where in the picture it is and how deep (mirrored-eye.ts)
uniform vec2 uStep, uSees, uPart;    // a dot of the picture; how much of it something takes that is as large as it is far off; and how much of uFrom it is
uniform vec3 uFromEye;
uniform bool uRaw;
uniform float uShows;                // how bright light of one comes out in the picture (uOpen in photo.ts)
${OUTDOORS}${BURNT_OUT}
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
vec2 part(vec2 at) { return min(at, 1.0 - 0.5 * uStep) * uPart; }
// Leaves are what is green, or as yellow and red as an autumn's; not stone, water, sky, bark or snow.
float leafy(vec2 at) {
  vec3 c = texture(uFrom, part(at)).rgb;
  float most = max(max(c.r, c.g), 1e-4);
  return smoothstep(0.2, 0.4, 1.0 - c.b / most - 0.3 * smoothstep(0.0, 0.1, (c.r - c.g) / most));
}
// How far off that is which is seen there, in metres; the sky is nowhere, and as good as this far.
float farAt(vec2 at) { return uRange.w / min(dot(uRange.xyz, vec3(at, 1.0)) + texture(uDepth, part(at)).r, uRange.w / 480.0); }
void main() {
  vec2 at = gl_FragCoord.xy * uStep;
  float lit = 1.0, soft = ${LENS.late.toFixed(4)}, leaf = 0.0;
  if (uLit.w > 0.0) {
    float behind = farAt(at), far = behind;
    leaf = leafy(at);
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
  for (int i = 0; i < 13; i++) { float turn = 0.3 + float(i) * 2.399963; c += texture(uFrom, part(at + off * sqrt((float(i) + 0.5) / 13.0) * vec2(cos(turn), sin(turn)))).rgb; }
  c *= lit / 13.0;
  float times = 1.0;
  if (!uRaw) c = outdoors(c, uLit);
  if (!uRaw && uLit.w > 0.0) c = burntOut(c, uShows, times);
  outColor = vec4(c, times);
}`;

interface Pane { mesh: THREE.Mesh; box: THREE.Box3; n: THREE.Vector3; at: THREE.Vector3; view?: GardenView }
interface Dots { width: number; height: number }

/** `edges`: with how many looks at each dot the garden is drawn, for a picture of so many dots; `fine`: how its picture for a mirror is kept (`photo-plan.ts`). */
export function photoGarden(renderer: THREE.WebGLRenderer, { made: garden, lively, at: takenAt, edges, fine }: Pick<GardenSeen, "made" | "lively" | "at"> & { edges: (dots: number) => number; fine: boolean }) {
  const lit = { value: new THREE.Vector4() };
  const share = { value: 1 };
  const shows = { value: 1 };
  const nothing = { value: null as THREE.Texture | null };
  const uniforms = { uLit: lit, uShows: shows, uFrom: { ...nothing }, uDepth: { ...nothing }, uStep: { value: new THREE.Vector2() }, uSees: { value: new THREE.Vector2() }, uPart: { value: new THREE.Vector2(1, 1) }, uRange: { value: new THREE.Vector4() }, uFromEye: { value: new THREE.Vector3() }, uRaw: { value: false } };
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: PANE_VERTEX, fragmentShader: GARDEN_FRAGMENT, uniforms, depthTest: false, depthWrite: false, side: THREE.DoubleSide });
  let own: THREE.WebGLRenderTarget | null = null;
  function drop() {
    own?.depthTexture?.dispose();
    own?.dispose();
  }
  /** The garden's picture of its own, as large as the one its panes are drawn into. It is all edges, which are smoothed here. */
  function ownFor({ width, height }: Dots): THREE.WebGLRenderTarget {
    const samples = edges(width * height);
    if (own && own.width === width && own.height === height && own.samples === samples) return own;
    drop();
    own = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(width, height) });
    uniforms.uFrom.value = own.texture;
    uniforms.uDepth.value = own.depthTexture;
    return own;
  }
  /** Draws the garden into that picture as an eye sees it, so much of it as `x`, `y`, `wide` and `high` say, in the first `dots` of it; and sets out what is drawn from it next. */
  function drawInto(mine: THREE.WebGLRenderTarget, eye: THREE.PerspectiveCamera, { width, height }: Dots, x: number, y: number, wide: number, high: number) {
    // There is one sun: the roof's patches of it and the garden's shadows go the same way.
    garden()!.sun(SUN_WAY);
    mine.viewport.set(0, 0, width, height);
    mine.scissor.set(x, y, wide, high);
    mine.scissorTest = true;
    renderer.setRenderTarget(mine);
    renderer.clear();
    const day = lit.value.w > 0;
    garden()!.drawn(eye, day ? LENS.air : 0, day ? share.value : undefined);
    uniforms.uStep.value.set(1 / width, 1 / height);
    uniforms.uPart.value.set(width / mine.width, height / mine.height);
    uniforms.uSees.value.set(eye.projectionMatrix.elements[0] / 2, eye.projectionMatrix.elements[5] / 2);
    uniforms.uFromEye.value.setFromMatrixPosition(eye.matrixWorld);
    uniforms.uRange.value.set(...rangeOf(eye.projectionMatrix.elements));
  }
  const scene = new THREE.Scene();
  const panes: Pane[] = [];
  const seenFrom = new THREE.Matrix4();
  const inView = new THREE.Frustum();
  const size = new THREE.Vector4();
  const corner = new THREE.Vector4();
  let views: readonly GardenView[] = [];
  /** The garden, if it is a photograph. */
  function photographed(): Photographed | null {
    const made = garden();
    if (!made || !isPhotographed(made)) return null;
    const { uLit, uShare } = made.pane.uniforms;
    uLit.value.copy(lit.value);
    // Under a white sky no cloud goes before a sun.
    uShare.value = made.sunny ? share.value : 1;
    return made;
  }
  /** Which of the panes in view show it as this window of the room has it: all others are left out until the end of `then`. */
  function onlyOf(view: GardenView, with_: THREE.Material, then: () => void) {
    const others = panes.filter((one) => one.mesh.visible && one.view !== view);
    for (const { mesh } of others) mesh.visible = false;
    for (const { mesh, view: own } of panes) if (own === view) mesh.material = with_;
    then();
    for (const { mesh, view: own } of panes) if (own === view) mesh.material = material;
    for (const { mesh } of others) mesh.visible = true;
  }
  const inSight = () => views.filter((view) => panes.some((one) => one.mesh.visible && one.view === view));
  const beside = new THREE.PerspectiveCamera();
  /** The photograph as each of the windows in view has it, one after the other. `look`: which of the looks it is put together of while the visitor stands still. */
  function drawPhotographed(real: Photographed, from: THREE.PerspectiveCamera, target: THREE.WebGLRenderTarget, look: number, of: number) {
    const eye = look % LOOKS === 0 ? from : aside(from, look % LOOKS, target, beside);
    for (const view of inSight()) {
      onlyOf(view, real.pane.material, () => {
        const { x, y, z: w, w: h } = stretch(eye, target);
        if (w < 1 || h < 1) return;
        const mine = ownFor(target);
        mine.viewport.set(0, 0, target.width, target.height);
        mine.scissor.set(x, y, w, h);
        mine.scissorTest = true;
        renderer.setRenderTarget(mine);
        real.behind(eye, view);
        real.pane.reads(mine, eye, target);
        over(real.pane.material, of);
        renderer.setRenderTarget(target);
        renderer.render(scene, eye);
        over(real.pane.material, 0);
      });
    }
  }
  const clear = () => {
    for (const { mesh } of panes.splice(0)) mesh.geometry.dispose();
    scene.clear();
  };

  /** The stretch of the picture the panes in view take, in dots: the garden need not be drawn outside it. `aside`: how far beside them, as an angle, it is looked up too. */
  function stretch(camera: THREE.PerspectiveCamera, target: Dots, aside = 0): THREE.Vector4 {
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
    const more = Math.ceil(LENS.soft * target.width + ((LENS.stray + aside) / 2) * camera.projectionMatrix.elements[5] * target.height) + 1;
    const dot = (v: number, whole: number, by: number) => Math.min(whole, Math.max(0, Math.round((v * 0.5 + 0.5) * whole) + by));
    const [a, b] = [dot(x0, target.width, -more), dot(y0, target.height, -more)];
    return size.set(a, b, dot(x1, target.width, more) - a, dot(y1, target.height, more) - b);
  }
  /** Which panes this eye sees, and whether it sees any. */
  function looksOut(camera: THREE.PerspectiveCamera): boolean {
    const at = camera.matrixWorld.elements;
    inView.setFromProjectionMatrix(seenFrom.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const { mesh, box, n, at: o } of panes) mesh.visible = inView.intersectsBox(box) && n.x * (at[12] - o.x) + n.z * (at[14] - o.z) > 0;
    return panes.some(({ mesh }) => mesh.visible);
  }

  // The garden as the mirror floor shows it, and in the other part of the same picture as the mirror ceiling does: what the floor shows lies over
  // the horizon for the eye behind it, and what the ceiling shows under it. Upside down, as those eyes see it.
  const near = new THREE.Vector3();
  let isPhoto = false;
  const mirrored = { uGardenIn: { value: null as THREE.Texture | null }, uGardenSees: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, uGardenEnd: { value: new THREE.Vector2() }, uGardenAt: takenAt,
    // Each side of a photographed garden's picture of itself was taken from just outside its own glass, wherever in the house that is, and is looked at from where a ray goes out: from one place for all, as
    // the drawn one is, the slabs before a far window were looked for in the shade behind them. Along the first room's window wall there is the one place, before its middle: how far beside it a ray goes
    // out counts there, or the floor by one end of the glass would mirror what stands before the middle, a white sky for a yellow maple.
    uGardenBy: { get value() { return isPhoto ? near.set(0, 99, (views[0]?.deep ?? 0) / 2 + 1) : near.setScalar(999); } } };
  const behind = new THREE.PerspectiveCamera();
  const placed = new THREE.Matrix4();
  let held: THREE.WebGLRenderTarget | null = null;
  // What a mirror shows goes through the same glass: a pane set right before that eye, as large as all it sees.
  const whole = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  whole.matrixAutoUpdate = false;
  whole.frustumCulled = false;

  /** The photograph for a mirror: past the edges of its panes too, but where another window stands in the same picture that has its own. */
  function mirrorPhotographed(real: Photographed, into: THREE.WebGLRenderTarget, mine: THREE.WebGLRenderTarget, dots: Dots) {
    const { uRaw } = real.pane.uniforms;
    uRaw.value = true;
    inSight().forEach((view, i) =>
      onlyOf(view, real.pane.material, () => {
        mine.viewport.set(0, 0, dots.width, dots.height);
        mine.scissor.copy(into.scissor);
        mine.scissorTest = true;
        renderer.setRenderTarget(mine);
        real.behind(behind, view);
        real.pane.reads(mine, behind, dots);
        whole.material = real.pane.material;
        renderer.setRenderTarget(into);
        renderer.render(i === 0 ? whole : scene, behind);
        whole.material = material;
      }),
    );
    uRaw.value = false;
  }

  const outside: Outside & { photographed: () => boolean } = {
    photographed: () => photographed() !== null,
    fine: true,
    seen: (camera) => garden() !== null && looksOut(camera),
    moves: () => lively() || garden()?.fading() === true,
    draw(camera, target, _, look = 0, of = 0) {
      if (!garden()) return;
      const real = photographed();
      if (real) return drawPhotographed(real, camera, target, look, of);
      const { x, y, z: w, w: h } = stretch(camera, target);
      if (w < 1 || h < 1) return;
      drawInto(ownFor(target), camera, target, x, y, w, h);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    },
  };

  return {
    outside,
    /** What a pane is drawn with, for whoever makes the programs (`photo.ts`). */
    material,
    /** The garden by way of the room's flat mirrors, for the room's shader (`gardenSeen` in `glsl/mirror.ts`). */
    mirrored,
    /** How bright light of one comes out in the picture: the brighter, the sooner the garden's light runs out (`burntOut` in `glsl/windows.ts`). */
    shows,
    /**
     * Draws the garden for the mirrors a picture of the room is about to show. `high`: how high the mirror floor and the mirror ceiling lie, null for
     * one that is none. `page`: the dots of the finest such picture, `now`: those the window's garden has this time, `share`: how many of those each
     * way this one has; 0: none, and the mirrors show the garden's picture of itself, which is coarser and taken from one place.
     */
    mirror(camera: THREE.PerspectiveCamera, high: readonly [number | null, number | null], page: Dots, now: Dots, share: number) {
      mirrored.uGardenEnd.value.set(0, 0);
      if (!garden() || share <= 0) return;
      const dots = { width: Math.ceil(now.width * share), height: Math.ceil(now.height * share) };
      const clears = renderer.autoClear;
      renderer.autoClear = false;
      high.forEach((at, i) => {
        if (at === null) return;
        behindMirror(camera, at, i === 0 ? 1 : -1, behind, placed);
        if (!looksOut(behind)) return;
        const line = Math.round((Math.min(Math.max(horizonOf(behind), -1), 1) * 0.5 + 0.5) * dots.height);
        const { x, y, z: w, w: h } = stretch(behind, dots, ASIDE);
        const [foot, top] = i === 0 ? [Math.max(y, line), y + h] : [y, Math.min(y + h, line)];
        if (w < 1 || top - foot < 1) return;
        if (!held || held.width !== page.width || held.height !== page.height) {
          held?.dispose();
          held = new THREE.WebGLRenderTarget(page.width, page.height, { ...(fine ? { type: THREE.HalfFloatType } : { colorSpace: THREE.SRGBColorSpace }), depthBuffer: false });
          held.scissorTest = true;
          mirrored.uGardenIn.value = held.texture;
        }
        before(behind, whole.matrix);
        whole.updateMatrixWorld(true);
        held.viewport.set(0, 0, dots.width, dots.height);
        held.scissor.set(x, foot, w, top - foot);
        // The window's own picture is lent for it, and is drawn anew after this one: the edges are smoothed there.
        const real = photographed();
        if (real) mirrorPhotographed(real, held, ownFor(now), dots);
        else {
          drawInto(ownFor(now), behind, dots, x, foot, w, top - foot);
          renderer.setRenderTarget(held);
          uniforms.uRaw.value = true;
          renderer.render(whole, behind);
          uniforms.uRaw.value = false;
        }
        const [a, b] = [dots.width / held.width, dots.height / held.height];
        mirrored.uGardenSees.value[i].set(0.5 * a, 0, 0, 0.5 * a, 0, 0.5 * b, 0, 0.5 * b, 0, 0, 1, 0, 0, 0, 0, 1).multiply(placed);
        mirrored.uGardenEnd.value.set(a - 0.5 / held.width, b - 0.5 / held.height);
      });
      renderer.autoClear = clears;
    },
    /** The garden's light in this look, as the glass lets it through. */
    lit,
    /** How much of the sun the clouds let by, over the roof and out there alike. */
    share,
    light(mood: MoodKey, season: SeasonKey, photograph: OutsideKey) {
      // A photograph has its evening in its own pane, and the camera nothing of it to hold back: so no light is said to flood it, and a hair less than none tells the shaders which of the two it is, and how light the frame of its sash is (`sashAt`).
      isPhoto = photograph !== "drawn";
      if (photograph === "drawn") lit.value.set(...gardenLit(mood, season));
      else lit.value.set(...(mood === "daylight" ? PLACES[photograph].lit : LATE), mood === "daylight" ? -16e-6 : -1.3e-6);
    },
    /** The room's windows have these panes now. */
    glaze(pieces: readonly Piece[], plan: HangingPlan) {
      clear();
      views = viewsOf(plan);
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
        const middle = o.map((c, k) => c + (u[k] + v[k]) / 2) as [number, number, number];
        panes.push({ mesh, box: geometry.boundingBox!.expandByScalar(0.001), n, at: new THREE.Vector3(...o), view: viewAt(views, middle) });
      }
    },
    dispose() {
      clear();
      material.dispose();
      drop();
      held?.dispose();
      whole.geometry.dispose();
    },
  };
}
