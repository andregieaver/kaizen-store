// The programs of the lamps' own glare in the photoreal look (`photo.ts`): the lens of each that shines at the camera, and the lit edge of the pane in its mouth, which the glow round what is bright is given.

import * as THREE from "three";

import * as S from "./photo-shaders";

/** A square for each lamp: its corners, and which lamp it is of. */
export const lampSquares = (lamps: number) =>
  new THREE.BufferAttribute(new Float32Array(Array.from({ length: lamps }, (_, i) => [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]].flatMap(([x, y]) => [x, y, i])).flat()), 3);

/** Both are told the same of the lamps, the eye and the picture they shine into. `whole` is what is drawn until the room's lamps are known. */
export function glareOf(whole: THREE.BufferGeometry, shared: Record<"uPieces" | "uLensLit" | "uEye" | "uFrom" | "uMoving" | "uMoves", THREE.IUniform>) {
  const uSeen = { value: new THREE.Matrix4() };
  const made = (vertexShader: string, fragmentShader: string, uniforms: Record<string, THREE.IUniform>, side: THREE.Side) =>
    new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader, fragmentShader, uniforms: { ...shared, uSeen, uShare: { value: 1 }, ...uniforms }, side, depthTest: false, depthWrite: false });
  const glare = made(S.GLARE_VERTEX, S.GLARE_FRAGMENT, { uOpen: { value: 0 }, uTall: { value: new THREE.Vector2() } }, THREE.FrontSide);
  const glares = new THREE.Mesh(whole, glare);
  glares.frustumCulled = false;
  const dazzle = new THREE.Scene();
  dazzle.add(glares);
  return {
    glare,
    glares,
    dazzle,
    edge: made(S.EDGE_VERTEX, S.EDGE_FRAGMENT, { uDots: { value: new THREE.Vector2() } }, THREE.DoubleSide),
  };
}
