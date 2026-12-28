import * as THREE from "three";
import { describe, expect, it } from "vitest";

import { eastHalf } from "./garden";

describe("a photographed garden's picture of itself", () => {
  // They were the wrong way round once: the floor before a far corner window mirrored a white sky where red beeches stand.
  it("has what stands in the east in that half of the sides past the end walls which looks there", () => {
    const round = new THREE.CubeCamera(0.3, 480, new THREE.WebGLCubeRenderTarget(4));
    round.coordinateSystem = THREE.WebGLCoordinateSystem;
    round.updateCoordinateSystem();
    round.updateMatrixWorld(true);
    for (const [face, z] of [[4, 1], [5, -1]] as const) {
      const from = round.children[face] as THREE.PerspectiveCamera;
      from.matrixWorldInverse.copy(from.matrixWorld).invert();
      expect(new THREE.Vector3(0.5, 0, z).project(from).x > 0 ? 1 : 0).toBe(eastHalf(from));
      expect(new THREE.Vector3(-0.5, 0, z).project(from).x > 0 ? 1 : 0).toBe(1 - eastHalf(from));
    }
  });
});
