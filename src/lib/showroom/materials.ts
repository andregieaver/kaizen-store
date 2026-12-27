// The materials of what lights a work and what holds it: the lamp rails and the spots, a frame's bars and a mount; and of what
// stands in a window on the garden: the edge where two panes meet, and the blinds.

import * as THREE from "three";

import { BLIND_LOOK, FIXTURE_COLOUR, MOUNT_COLOUR } from "./options";
import type { Shader } from "./options";
import { BAR_LIT, FIXTURE_SHEEN, FRAME_JOINT, FRAME_PLACE, SLAT_BEGIN, SLAT_CLOTH, SLAT_LIT, SLAT_PARS, SLAT_PARS_FRAGMENT, SLAT_PLACE, SLAT_TURN } from "./shaders";

/**
 * Made once for a room and kept from one build to the next, so no shader is compiled twice. `strip` is the room's own measure of the LED
 * strips' light on what is beside them: handed over as it is, so a dimmer or a colour wheel reaches the metal too. `sunlit` gives a
 * material the sun through the roof glass, on top of the light it has.
 */
export function fittingMaterials(strip: THREE.IUniform<THREE.Vector3>, sunlit: (shader: Shader) => void, overhead: Record<string, THREE.IUniform>, grain: THREE.Texture) {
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
  // A skylight's glazing bars are the same metal, and hang right under the glass: the sky lights their sides
  // and the sun the side turned to it (BAR_LIT). `overhead` is that sky and that sun.
  const barMat = fixtureMetal("a glazing bar", (shader) => {
    Object.assign(shader.uniforms, overhead);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uBarSky;\nuniform vec3 uRoofSun;\nuniform vec3 uRoofSunWay;")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>\n${BAR_LIT}`);
  });
  // Every bar has its own colour on its corners, how rough it is and how dark its joints are (`aFinish`), so frames of any kind are drawn in one go; those with a wood's grain in another.
  const frameBar = (map: THREE.Texture | null) => {
    const made = new THREE.MeshStandardMaterial({ map, emissiveMap: map, metalness: 0, vertexColors: true });
    made.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nattribute vec2 aMitre;\nattribute float aLit;\nattribute vec2 aFinish;\nvarying vec2 vMitre;\nvarying float vFrameLit;\nvarying vec2 vFinish;")
        .replace("#include <begin_vertex>", `#include <begin_vertex>\n${FRAME_PLACE}`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec2 vMitre;\nvarying float vFrameLit;\nvarying vec2 vFinish;")
        .replace("#include <map_fragment>", `#include <map_fragment>\n${FRAME_JOINT}`)
        .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = vFinish.x;")
        .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vFrameLit * vColor.rgb;");
      sunlit(shader);
    };
    made.customProgramCacheKey = () => "a frame cut on the mitre";
    return made;
  };
  const frameMats = { plain: frameBar(null), grained: frameBar(grain) };
  // A mount's own shading (the shade of the frame's lip along its edge) is painted on its corners; the glow
  // of the spot over the work is shaded by it too.
  const mountMat = new THREE.MeshLambertMaterial({ color: MOUNT_COLOUR, emissive: MOUNT_COLOUR, emissiveIntensity: 0, vertexColors: true });
  mountMat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;");
    sunlit(shader);
  };
  mountMat.customProgramCacheKey = () => "a mount";
  return { trackMat, headGlow, headMat, barMat, frameMats, mountMat };
}

/** What stands in a window on the garden, made once for a room. `win` is the room's own uniforms of the window wall (`WINDOW_PARS`). */
export function windowMaterials(win: Record<string, THREE.IUniform>) {
  // Where two panes of a corner window meet: the edge of the glass itself, dark and a little green.
  const glassEdgeMat = new THREE.MeshBasicMaterial({ color: 0x1c2a26, transparent: true, opacity: 0.55, depthWrite: false });
  // The blinds' cloth, lit from both sides (SLAT_LIT), and the pale rail and wand they hang from.
  // A corner window's slats are the same cloth, turned by themselves (D1072): theirs is `cornerTurn`, and
  // SLAT_CORNER says the sun comes to them through the corner's glass.
  const cornerTurn = { value: new THREE.Vector4(1, 0, BLIND_LOOK.sheer, 3) };
  const slatMaterial = (corner: boolean) => {
    const cloth = new THREE.MeshLambertMaterial({ color: BLIND_LOOK.colour, side: THREE.DoubleSide, dithering: true });
    if (corner) cloth.defines = { SLAT_CORNER: "" };
    cloth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, win, corner ? { uBlindTurn: cornerTurn } : null);
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", `#include <common>\n${SLAT_PARS}`)
        .replace("#include <beginnormal_vertex>", SLAT_TURN)
        .replace("#include <begin_vertex>", SLAT_BEGIN)
        .replace("#include <project_vertex>", `#include <project_vertex>\n${SLAT_PLACE}`);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${SLAT_PARS_FRAGMENT}`)
        .replace("#include <map_fragment>", `#include <map_fragment>\n${SLAT_CLOTH}`)
        .replace("#include <aomap_fragment>", `#include <aomap_fragment>\n${SLAT_LIT}`);
    };
    cloth.customProgramCacheKey = () => (corner ? "a slat of a corner window's blinds" : "a slat of the blinds");
    return cloth;
  };
  const blindMat = slatMaterial(false);
  const cornerBlindMat = slatMaterial(true);
  const railMat = new THREE.MeshLambertMaterial({ color: "#dedcd6", dithering: true });
  const wandShape = new THREE.CylinderGeometry(0.0045, 0.0045, 1, 10).translate(0, -0.5, 0);
  return { glassEdgeMat, blindMat, cornerBlindMat, cornerTurn, railMat, wandShape };
}
