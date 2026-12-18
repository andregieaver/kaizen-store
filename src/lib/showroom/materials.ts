// The materials of what lights a work and what holds it: the lamp rails and the spots, a frame's bars and a mount.

import * as THREE from "three";

import { FIXTURE_COLOUR, MOUNT_COLOUR } from "./options";
import type { Shader } from "./options";
import { FIXTURE_SHEEN, FRAME_JOINT, FRAME_PLACE } from "./shaders";

/**
 * Made once for a room and kept from one build to the next, so no shader is compiled twice. `strip` is the room's own measure of the LED
 * strips' light on what is beside them: handed over as it is, so a dimmer or a colour wheel reaches the metal too.
 */
export function fittingMaterials(strip: THREE.IUniform<THREE.Vector3>) {
  // The lamp rails and the spots are black anodised metal, which shows a sheen: it mirrors the room, dimly.
  function fixtureMetal(name: string, more: (shader: Shader) => void = () => {}) {
    const made = new THREE.MeshStandardMaterial({ color: FIXTURE_COLOUR, roughness: 0.5, metalness: 0.85, envMapIntensity: 1.4 });
    made.onBeforeCompile = (shader) => {
      shader.uniforms.uStrip = strip;
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform vec3 uStrip;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${FIXTURE_SHEEN}`);
      more(shader);
    };
    made.customProgramCacheKey = () => name;
    return made;
  }
  const trackMat = fixtureMetal("a lamp rail");
  // A spot's lens glows at the bottom of a dark baffle and lights the inside of it: `aGlow` is how much, at
  // each point of the head. The baffle and the lens are matt and mirror nothing.
  const headGlow = { value: new THREE.Color(0, 0, 0) };
  const headMat = fixtureMetal("a spot's head", (shader) => {
    shader.uniforms.uLens = headGlow;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aGlow;\nvarying float vGlow;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlow = aGlow;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vGlow;\nuniform vec3 uLens;")
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix( roughnessFactor, 0.95, clamp( vGlow * 4.0, 0.0, 1.0 ) );")
      .replace("#include <metalnessmap_fragment>", "#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - clamp( vGlow * 4.0, 0.0, 1.0 );\ndiffuseColor.rgb *= 1.0 - 0.8 * clamp( vGlow * 4.0, 0.0, 1.0 );")
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += uLens * vGlow * vGlow;");
  });
  const frameMat = new THREE.MeshStandardMaterial({ metalness: 0 });
  const frameJoint = { value: 0.4 };
  frameMat.onBeforeCompile = (shader) => {
    shader.uniforms.uJoint = frameJoint;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec2 aMitre;\nattribute float aLit;\nvarying vec2 vMitre;\nvarying float vFrameLit;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>\n${FRAME_PLACE}`);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vMitre;\nvarying float vFrameLit;\nuniform float uJoint;")
      .replace("#include <map_fragment>", `#include <map_fragment>\n${FRAME_JOINT}`)
      .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vFrameLit;");
  };
  frameMat.customProgramCacheKey = () => "a frame cut on the mitre";
  // A mount's own shading (the shade of the frame's lip along its edge) is painted on its corners; the glow
  // of the spot over the work is shaded by it too.
  const mountMat = new THREE.MeshLambertMaterial({ color: MOUNT_COLOUR, emissive: MOUNT_COLOUR, emissiveIntensity: 0, vertexColors: true });
  mountMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;");
  };
  mountMat.customProgramCacheKey = () => "a mount";
  return { trackMat, headGlow, headMat, frameMat, frameJoint, mountMat };
}
