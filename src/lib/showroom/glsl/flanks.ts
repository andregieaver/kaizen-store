import { MIX_FRAGMENT } from "./film";
import { f } from "./words";

/**
 * The light on the flanks of a passage's slats (D1080), mended on the sheet of light itself.
 *
 * A flank is two samples deep. In the upper half of each the tracer took them nearer to its front, and in the lower half nearer to its back, or the other way round: so at half height all the gaps of a lining went
 * from pale to black in one level line, by the light of every kind of lamp. Both halves are brought to where they meet. The front beside it has three samples and no such step: what its light does there is the
 * room's own, and stays.
 */

/** Where up a slat the one half goes over into the other, and where each is read beside that, as shares of its height. */
export const HALVES = { under: 0.47, over: 0.53, from: 0.475, to: 0.52 };

export const FLANK_VERTEX = /* glsl */ `
in vec3 position;
in vec4 own, front;
in float up;
out vec2 vUv;
out vec4 vOwn, vFront;
out float vUp;
void main() { vUv = position.xy * 0.5 + 0.5; vOwn = own; vFront = front; vUp = up; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

/** What is added to one kind of lamp's light, which lies on the sheet already. vOwn: where this column of the flank is read under the middle and over it; vFront: the same on its slat's front. */
export const FLANK_FRAGMENT = /* glsl */ `
precision highp float;
precision highp sampler2D;
in vec2 vUv;
in vec4 vOwn, vFront;
in float vUp;
out vec4 outColor;
uniform sampler2D uLow, uFull;
uniform vec3 uWeight;
uniform float uSuns;
${MIX_FRAGMENT.slice(MIX_FRAGMENT.indexOf("float unfolded("), MIX_FRAGMENT.indexOf("float uneven("))}
vec3 evened(vec3 under, vec3 over, vec3 frontUnder, vec3 frontOver, float up) {
  vec3 off = clamp((under * frontOver + 1e-6) / (over * frontUnder + 1e-6), 0.2, 5.0);
  return pow(off, vec3(smoothstep(${f(HALVES.from)}, ${f(HALVES.to)}, up) - 0.5));
}
void main() {
  vec3 light = lightOf(uLow, uFull, vUv);
  vec3 more = evened(lightOf(uLow, uFull, vOwn.xy), lightOf(uLow, uFull, vOwn.zw), lightOf(uLow, uFull, vFront.xy), lightOf(uLow, uFull, vFront.zw), vUp) - 1.0;
  outColor = vec4(light * uWeight * more, light.g * uSuns * more.g);
}`;
