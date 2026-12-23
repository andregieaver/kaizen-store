// The sky as it is seen through the roof's glass (D1080). Part of `photo-shaders.ts`.

import { f } from "./words";

/** How far from straight up the picture of the sky goes. */
const SKY_WIDE = (75 * Math.PI) / 180;

export const SKY = /* glsl */ `
// The sky as a photograph has it, seen from below: a disc round the point straight up. A small picture holds it smoothly, in stops, and a large one what every dot is off from that, so a clear blue has no steps.
vec3 skyAt(vec3 d) {
  vec2 at = 0.5 + 0.5 * d.xz / max(length(d.xz), 1e-5) * min(acos(clamp(d.y, 0.0, 1.0)) / ${f(SKY_WIDE)}, 1.0);
  vec3 off = textureLod(uSky, vec2(at.x, 1.0 - at.y), 0.0).rgb * 2.0 - 1.0;
  vec3 t = exp2(textureLod(uSkyLow, at, 0.0).rgb + off / max(1.0 - abs(off), 0.004));
  return mix(t, vec3(0.98, 1.0, 1.02) * dot(t, vec3(0.2126, 0.7152, 0.0722)), uHaze) * uSkyLit;
}
`;
