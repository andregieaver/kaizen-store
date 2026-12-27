// The sky over the roof's glass as the photoreal look has it (D1080): drawn by itself through every pane that is in the picture, and laid
// under the room's own picture (`photo.ts`), so its clouds go on drifting while the room stands still. `glsl/sky.ts` holds its shader.

import * as THREE from "three";

import type { Piece } from "./light-map";
import type { Outside } from "./photo";
import * as S from "./glsl/sky";
import type { RoofNumbers } from "./straight";

type Four = [number, number, number, number];

/** One opening's glass: its flat sheet, where that is, and the walls of the room under it: left, right, far and near. */
interface RoofGlass { mesh: THREE.Mesh; box: THREE.Box3; walls: Four }

/** How fast the clouds go: the low ones and the high ones, in heights of theirs a second and the way they go (x and z). And how long a cloud lives, in seconds. */
const WINDS = { low: [0.0062, -0.0038], high: [0.0012, -0.0021] } as const;
const LIFE = 75;
/** With more than this left of the day where the sun went down it is dusk, tinted glass and dark walls or not; with less it is night (`MOODS` in photo-look.ts). */
const DUSK = 0.0028;
/** Where the clouds are at a time of the clock: how far each layer has gone, in tiles of its picture, and how far the wave has come that wears them away and brings others up. */
export function cloudsAt(clock: number): { drift: Four; age: number } {
  const gone = (way: number, tile: number) => (way * clock) / tile;
  const [low, high] = [S.CLOUD_TILE, S.CLOUD_TILE * S.HIGH_TILE];
  return { drift: [gone(WINDS.low[0], low), gone(WINDS.low[1], low), gone(WINDS.high[0], high), gone(WINDS.high[1], high)], age: clock / LIFE };
}

/** What a cloud leaves of the sun: a trace of its patch. Without one a room was taken for a photograph by half of those who were asked, and in the bare sun by a third of them. */
const VEILED = 0.04;
/**
 * How much of the sun comes through what drifts by before it, so many seconds after a visitor came in. Whoever comes in finds a cloud before it, and for more than a minute
 * it stays so. Then the sun comes out, in a quarter of a minute, and is out for one or less, and so on: two thirds of the time it is veiled. The light that floor and walls
 * throw about stays as it is (`THROWN` in photo-look.ts).
 *
 * `clear`: behind the glass is a photograph taken in the sun (`photographed/`). There it is the other way round: lawn and leaves shine with it from the first moment, and a floor without it was
 * what gave the room away. It is out when they come in and for a minute and a half or more, and a cloud is small.
 */
export function sunBy(since: number, clear = false): number {
  // Cloud by cloud from when they came in, so never more of them than pass in a day: a clock that is wrong by years may not hold up a picture.
  let left = Math.max(0, since) % 86400;
  const eased = (t: number) => t * t * (3 - 2 * t);
  // No two clouds are of a length. The first one's times are fixed: a picture can be asked for with the sun out (services/light/page/draw.mjs).
  for (let k = 0; ; k += 1) {
    const own = (n: number) => (k === 0 ? 0.5 : Math.abs(Math.sin(43.7 * (4 * k + n))));
    const [veiled, comes] = k === 0 ? (clear ? [0, 0] : [75, 12 + 8 * own(1)]) : [clear ? 10 + 15 * own(0) : 80 + 50 * own(0), 12 + 8 * own(1)];
    const [out, goes] = [(clear ? 100 : 30) + 30 * own(2), 12 + 8 * own(3)];
    const veil = VEILED * (1 + 0.4 * Math.sin(left / 9));
    if (left < veiled) return veil;
    if (left < veiled + comes) return veil + (1 - veil) * eased((left - veiled) / comes);
    if (left < veiled + comes + out) return 1;
    left -= veiled + comes + out;
    if (left < goes) return 1 - (1 - VEILED) * eased(left / goes);
    left -= goes;
  }
}

/**
 * Somebody who stands still sees the clouds go by, so the light in the room has to go with them. The picture at rest is a mean of many, and while the sun comes or goes new ones are added
 * to it, the older ones counting for less and less. `held` is how much of the sun there is in that mean, `now` how much there should be: it is gone on with from a change that anybody would
 * see (the little a veiled sun swells and fades is none), and then until nobody could tell the two apart.
 */
export const strays = (held: number, now: number, going: boolean): boolean => Math.abs(held - now) > (going ? 0.006 : 0.03);
/** In how many seconds from `since` that is so again, for a room that is to be left alone until then: to half a second, and no further ahead than a minute. */
export function straysIn(since: number, held: number, clear = false): number {
  let ahead = 0;
  while (ahead < 60 && !strays(held, sunBy(since + ahead, clear), false)) ahead += 0.5;
  return ahead;
}

/**
 * Whether some of an opening's glass can be seen from where a visitor stands, walls and ceilings considered: always from the room under it, and
 * from the passage or the room at its other end as long as a look under the passage's ceiling (`door` high) still climbs to the glass.
 */
export function canSee([x, y, z]: readonly number[], glass: THREE.Box3, [left, right, far, near]: Four, door: number): boolean {
  if (x >= left && x <= right && z >= far && z <= near) return true;
  const [away, reach] = z > near ? [z - near, z - glass.min.z] : [far - z, glass.max.z - z];
  return away >= 0 && (glass.max.y - y) * away <= (door - y) * reach;
}

type Shared = Record<"uOwn" | "uGlazed" | "uEye" | "uSkyLit" | "uAfter" | "uSunLit" | "uSunWay" | "uHaze" | "uHazy" | "uUsual" | "uHeld" | "uShows", THREE.IUniform>;
export function roofSky(renderer: Pick<THREE.WebGLRenderer, "render">, shared: Shared) {
  const uniforms = { ...shared, uBare: { value: 1 }, uClouds: { value: null as THREE.Texture | null }, uDrift: { value: new THREE.Vector4() }, uAge: { value: 0 } };
  const material = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: S.PANE_VERTEX, fragmentShader: S.PANE_FRAGMENT, uniforms, side: THREE.DoubleSide, depthTest: false, depthWrite: false });
  const scene = new THREE.Scene();
  const panes: RoofGlass[] = [];
  let door = 0;
  const seenFrom = new THREE.Matrix4();
  const inView = new THREE.Frustum();
  const clear = () => {
    for (const { mesh } of panes.splice(0)) mesh.geometry.dispose();
    scene.clear();
  };

  /** Where the clouds are by the clock, told to whatever draws them: the panes themselves, and a mirror under them. */
  function drift(clock: number, to: Record<"uDrift" | "uAge", THREE.IUniform>) {
    // Counted here, where a day's seconds are still exact, and only as far as the shader needs them.
    const { drift: gone, age } = cloudsAt(clock);
    (to.uDrift.value as THREE.Vector4).set(...gone);
    to.uAge.value = age;
  }

  const outside: Outside = {
    // Clouds are soft: where the dots are small half as many each way do.
    fine: false,
    seen(camera) {
      inView.setFromProjectionMatrix(seenFrom.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const eye = camera.matrixWorld.elements.slice(12, 15);
      for (const { mesh, box, walls } of panes) mesh.visible = inView.intersectsBox(box) && canSee(eye, box, walls, door);
      return panes.some(({ mesh }) => mesh.visible);
    },
    // In a night sky there is nothing whose going anybody would see.
    moves: () => uniforms.uClouds.value !== null && (uniforms.uSunLit.value.y > 0 || uniforms.uAfter.value.x > DUSK * uniforms.uHeld.value),
    draw(camera, _target, clock) {
      drift(clock, uniforms);
      renderer.render(scene, camera);
    },
  };

  return {
    material,
    uniforms,
    outside,
    drift,
    /** The room's roof has these panes now: the flat sheet each opening's glass is. `doors`: how high the passage between the rooms is, or nothing. */
    glaze(pieces: readonly Piece[], roof: Pick<RoofNumbers, "roof" | "panes" | "walls">, doors: number) {
      clear();
      door = doors;
      for (const { o, u, v } of pieces) {
        const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([s, t]) => [0, 1, 2].map((k) => o[k] + u[k] * s + v[k] * t));
        const middle = [0, 1, 2].map((k) => o[k] + (u[k] + v[k]) / 2);
        const i = Math.hypot(middle[0] - roof.roof[1][0], middle[2] - roof.roof[1][1]) < 0.5 ? 1 : 0;
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(corners.flat()), 3));
        geometry.setAttribute("aside", new THREE.BufferAttribute(new Float32Array(corners.flatMap((p) => [p[0] - middle[0], p[2] - middle[2]])), 2));
        geometry.setAttribute("sized", new THREE.BufferAttribute(new Float32Array(corners.flatMap(() => [Math.abs(u[0] + v[0]) / 2, Math.abs(u[2] + v[2]) / 2, roof.panes[i], i])), 4));
        geometry.setIndex([0, 1, 3, 0, 3, 2]);
        geometry.computeBoundingBox();
        const mesh = new THREE.Mesh(geometry, material);
        mesh.matrixAutoUpdate = false;
        mesh.frustumCulled = false;
        scene.add(mesh);
        panes.push({ mesh, box: geometry.boundingBox!, walls: roof.walls[i] });
      }
    },
    /** The sheets as they are drawn, for the tests. */
    sheets: () => panes.map(({ mesh }) => mesh.geometry as THREE.BufferGeometry),
    dispose() {
      clear();
      material.dispose();
    },
  };
}
