// The sky (D1080), twice. `SKY`: as the room's floors and mirrors have it, smooth and still, for what a ray meets of it is one of many that
// add up. `SKY_LIVE`: as it is seen through the glass of the roof, drawn anew as it moves (`photo-sky.ts`).

import { f } from "./words";

/** How far from straight up the picture of the sky goes. */
const SKY_WIDE = (75 * Math.PI) / 180;

export const SKY = /* glsl */ `
// The sky's light by the way it comes from, without its clouds' edges: a disc round the point straight up, in stops.
vec3 skyAt(vec3 d) {
  vec2 at = 0.5 + 0.5 * d.xz / max(length(d.xz), 1e-5) * min(acos(clamp(d.y, 0.0, 1.0)) / ${f(SKY_WIDE)}, 1.0);
  vec3 t = exp2(textureLod(uSkyLow, at, 0.0).rgb);
  return mix(t, vec3(0.98, 1.0, 1.02) * dot(t, vec3(0.2126, 0.7152, 0.0722)), uHaze) * uSkyLit;
}
`;

export const SKY_LIVE = /* glsl */ `
uniform sampler2D uSky, uSkyLow;
uniform vec3 uSkyLit;
uniform float uHaze;
vec3 liveSky(vec3 d) {
  vec2 at = 0.5 + 0.5 * d.xz / max(length(d.xz), 1e-5) * min(acos(clamp(d.y, 0.0, 1.0)) / ${f(SKY_WIDE)}, 1.0);
  vec3 off = texture(uSky, vec2(at.x, 1.0 - at.y)).rgb * 2.0 - 1.0;
  vec3 t = exp2(textureLod(uSkyLow, at, 0.0).rgb + off / max(1.0 - abs(off), 0.004));
  return mix(t, vec3(0.98, 1.0, 1.02) * dot(t, vec3(0.2126, 0.7152, 0.0722)), uHaze) * uSkyLit;
}
`;

/** The roof's panes, as far as the sky behind them goes: where they are looked through at is all there is to know of them. */
export const PANE_VERTEX = /* glsl */ `
in vec3 position;
uniform mat4 projectionMatrix, viewMatrix;
out vec3 vPlace;
void main() { vPlace = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`;

export const PANE_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec3 vPlace;
out vec4 outColor;
uniform vec3 uEye;
${SKY_LIVE}
void main() {
  vec3 d = normalize(vPlace - uEye);
  outColor = vec4(min(liveSky(d), vec3(200.0)), 1.0);
}`;
