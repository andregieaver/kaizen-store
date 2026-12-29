// Pictures of a quarter of the dots in the photoreal look (D1080), two of each size that is drawn. On a walk: what one dot in four meets in a dull mirror, how far off it is, and the lamps, in
// whole numbers; and that as blurred as such a mirror shows it (glsl/dull.ts). At rest: what is seen in a quarter of the picture, and that with what its rays find (glsl/noted.ts).

import * as THREE from "three";

import { PRESSES, waysFrom } from "./glsl/dull";
import { lookOf, partSeen } from "./glsl/noted";
import { FLAT_VERTEX, GATHER_FRAGMENT, SPREAD_FRAGMENT } from "./photo-shaders";

/** What is written in whole numbers, and read as it was written. */
export const PACKED = { format: THREE.RGBAIntegerFormat, type: THREE.UnsignedIntType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter } as const;
const SOFT = { type: THREE.HalfFloatType, depthBuffer: false } as const;

type Target = THREE.WebGLRenderTarget;
/** How `photo.ts` draws: `run` a program over all of a picture, `draw` things over nothing, `over` things over what is there. */
export interface Draws {
  run(material: THREE.RawShaderMaterial, into: Target): void;
  draw(camera: THREE.PerspectiveCamera, into: Target, what: THREE.Scene): void;
  over(camera: THREE.PerspectiveCamera, what: THREE.Object3D): void;
}
/** What a picture at rest is made of: the room, what lies flat on its walls, and the program that follows the rays. */
export interface AtRest { room: THREE.Scene; flat: THREE.Object3D; follows: THREE.RawShaderMaterial }

/** `uEye`: where the camera is. */
export function quarterPictures({ run, draw, over }: Draws, uEye: THREE.IUniform) {
  /** What is told to whoever reads the small picture of what a dull floor mirrors: where it is, and how much of it one dot is. */
  const seen = { uDull: { value: null as THREE.Texture | null }, uDullDot: { value: new THREE.Vector2(1, 1) } };
  const pass = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FLAT_VERTEX, fragmentShader, uniforms, depthTest: false, depthWrite: false });
  const gather = pass(GATHER_FRAGMENT, { uPacked: { value: null }, uSeen: { value: null }, uFar: { value: null }, uSees: { value: new THREE.Matrix4() }, uWays: { value: new THREE.Matrix3() }, uEye, uTall: { value: 1 } });
  const spread = pass(SPREAD_FRAGMENT, { uPacked: gather.uniforms.uPacked, uPresses: { value: 0 } });
  let shot: Target | null = null; // what one dot in four meets in a dull mirror, but for the lamps, as it can be read between its dots
  // On a walk nothing is written down, and what would read it has a picture of the same kind with nothing in it.
  const blank = new THREE.DataTexture(new Uint32Array(4), 1, 1, THREE.RGBAIntegerFormat, THREE.UnsignedIntType);
  blank.internalFormat = "RGBA32UI";
  blank.needsUpdate = true;
  const uniforms = { uPart: { value: new THREE.Vector2() }, uNoted: { value: blank as THREE.Texture }, uLook: { value: new THREE.Matrix3() } };
  let pairs: (readonly [Target, Target])[] = [];
  let small: Target | null = null; // what the floor mirrored as the visitor stopped, smaller still: the rays of a picture at rest are held to it (`finds` in photo-shaders.ts)
  const half = (dots: number) => Math.ceil(dots / 2);
  const fits = (one: Target | null, wide: number, high: number) => one !== null && one.width === wide && one.height === high;

  /**
   * The two for a picture of so many dots. `drawn`: how large the pictures are that are drawn from here on. On a slow machine a walk's has fewer dots than the one at rest, and each has its
   * own two, or they would be made anew whenever the visitor stops or goes on. Any other are of a window that is gone.
   */
  function pair(wide: number, high: number, drawn: readonly (readonly [number, number])[]) {
    const found = pairs.find(([one]) => fits(one, half(wide), half(high)));
    if (found) return found;
    pairs = pairs.filter((both) => {
      if (drawn.some(([w, h]) => fits(both[0], half(w), half(h)))) return true;
      for (const one of both) one.dispose();
      if (seen.uDull.value === both[1].texture) seen.uDull.value = null; // a floor that finds nothing there has the light around it
      return false;
    });
    const made = [new THREE.WebGLRenderTarget(half(wide), half(high), PACKED), new THREE.WebGLRenderTarget(half(wide), half(high), SOFT)] as const;
    pairs.push(made);
    return made;
  }

  return {
    uniforms,
    seen,
    passes: [spread, gather],
    /** Before a picture on the move of so many dots: what the dull floor in it mirrors, or a mirror floor. `takes`: draws what it meets. `tall`: how much taller than wide such a floor blurs it. */
    walk(camera: THREE.PerspectiveCamera, [wide, high]: readonly [number, number], drawn: readonly (readonly [number, number])[], { mirror, tall }: { mirror: boolean; tall: number }, takes: (into: Target) => void) {
      const [met, soft] = pair(wide, high, drawn);
      if (!fits(shot, met.width, met.height)) {
        shot?.dispose();
        shot = new THREE.WebGLRenderTarget(met.width, met.height, { count: 2, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, depthBuffer: false });
        shot.textures[1].format = THREE.RGFormat;
      }
      takes(met);
      const { uWays, uPacked, uTall, uSees, uSeen, uFar } = gather.uniforms;
      uWays.value.fromArray(waysFrom(camera.projectionMatrix.elements, camera.matrixWorld.elements)).transpose();
      uPacked.value = met.texture;
      spread.uniforms.uPresses.value = mirror ? PRESSES : 0;
      run(spread, shot!);
      uTall.value = tall;
      uSees.value.copy(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
      [uSeen.value, uFar.value] = shot!.textures;
      run(gather, soft);
      seen.uDull.value = soft.texture;
    },
    /**
     * One more picture at rest, a quarter at a time: what is seen at each dot is written down, one program follows the rays from there, what is lettered on the walls goes over it, and so
     * it goes to its place in `into` (`add`). The camera sees no more than that quarter meanwhile, so what does not lie in it is not drawn.
     */
    rest(camera: THREE.PerspectiveCamera, into: Target, drawn: readonly (readonly [number, number])[], { room, flat, follows }: AtRest, add: (soft: THREE.Texture) => void) {
      const { width, height } = into, [packed, soft] = pair(width, height, drawn), part = [soft.width, soft.height] as const;
      const { projectionMatrix } = camera, all = projectionMatrix.clone();
      // It is written down where a walk has the small picture of what a dull floor mirrors: so that is drawn once more elsewhere, before it is gone.
      if (seen.uDull.value === soft.texture) {
        if (!fits(small, half(soft.width), half(soft.height))) {
          small?.dispose();
          small = new THREE.WebGLRenderTarget(half(soft.width), half(soft.height), SOFT);
        }
        run(gather, small!);
        seen.uDull.value = small!.texture;
      }
      seen.uDullDot.value.set(1 / width, 1 / height);
      uniforms.uLook.value.fromArray(lookOf(all.elements, camera.matrixWorld.elements, [width, height]));
      into.scissorTest = true;
      for (const [x, y] of [[0, 0], [part[0], 0], [0, part[1]], part]) {
        projectionMatrix.fromArray(partSeen(all.elements, [width, height], [x, y], part));
        uniforms.uPart.value.set(x, y);
        flat.visible = false;
        draw(camera, packed, room);
        flat.visible = true;
        uniforms.uNoted.value = packed.texture;
        run(follows, soft);
        over(camera, flat);
        uniforms.uNoted.value = blank;
        for (const place of [into.viewport, into.scissor]) place.set(x, y, ...part);
        add(soft.texture);
      }
      projectionMatrix.copy(all);
    },
    dispose() {
      for (const one of [blank, gather, spread, shot, small, ...pairs.flat()]) one?.dispose();
    },
  };
}
