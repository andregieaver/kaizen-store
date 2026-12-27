import { Texture } from "three";
import { describe, expect, it } from "vitest";

import { fittingMaterials } from "./materials";

describe("a frame's bars in the ordinary look (D1080)", () => {
  // three.js hands a corner's colour on as four numbers: multiplied whole into the light of a bar, the program does not compile, and every frame is gone from its work without an error on the page.
  it("take the first three numbers of their corners' colour, painted and with a wood's grain", () => {
    const { frameMats } = fittingMaterials({ value: null as never }, () => {}, {}, new Texture());
    for (const made of Object.values(frameMats)) {
      const shader = { uniforms: {}, vertexShader: "#include <common>\n#include <begin_vertex>", fragmentShader: "#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <emissivemap_fragment>" };
      made.onBeforeCompile(shader as never, null as never);
      expect(shader.fragmentShader).toContain("vFrameLit * vColor.rgb;");
      expect(shader.fragmentShader).not.toMatch(/vColor(?!\.rgb)/);
    }
    expect([frameMats.plain.map, frameMats.grained.map === null]).toEqual([null, false]);
  });
});
