// What a lamp does to the eye it shines into (D1080): a glare round its lens, far stronger from inside its beam than from beside it. The picture
// alone cannot tell: it holds no more than some hundred times white, and such a lens is several thousand times as bright.

import { HEAD } from "../solid";
import { BEAM } from "./straight";
import { f } from "./words";

/**
 * One square a lamp, as large as its glare can be seen. How much light reaches the eye follows from the lamp's beam, from how far off it hangs and
 * from how much of its lens shows past the rim of its tube; from further aside, where none of it shows, it is the lit inside of the tube that
 * dazzles, far less. Whether anything stands before it is asked of the picture itself.
 */
export const GLARE_VERTEX = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
in vec3 position;                    // the corner of its square, and which lamp it is of
uniform sampler2D uHung, uFrom, uMoving;
uniform float uMoves;                // so much of the moving picture is shown over the other
uniform mat4 uSeen;
uniform vec3 uEye, uLensLit;
uniform vec2 uTall;                  // half the picture's width and height, a metre off
uniform float uOpen;
out vec2 vOff;                       // how far from the lens, in lengths a metre off
flat out vec3 vLit;
flat out vec3 vSize;                 // the lens's own radius so, the square's, and how much of a streak this lamp has
void main() {
  gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  vOff = vec2(0.0);
  vLit = vec3(0.0);
  vSize = vec3(1.0);
  int i = int(position.z + 0.5);
  vec4 at = texelFetch(uHung, ivec2(0, i), 0), aim = texelFetch(uHung, ivec2(1, i), 0), side = texelFetch(uHung, ivec2(2, i), 0);
  vec3 lens = at.xyz - ${f(HEAD.light - HEAD.lens)} * aim.xyz, d = uEye - lens;
  float far = length(d);
  d /= far;
  float z = dot(d, aim.xyz);
  if (z < 0.1 || at.w <= 0.0) return;
  vec3 aside = d - z * aim.xyz;
  float slant = ${f((HEAD.front - HEAD.lens) / (2 * HEAD.bore))} * length(aside) / z, hides = min(slant, 1.0);
  float share = 0.63662 * (acos(hides) - hides * sqrt(1.0 - hides * hides));
  // Where to ask: in the middle of what shows of the lens, and up the far side of its tube as that hides it.
  vec4 on = uSeen * vec4(lens - normalize(aside + 1e-6 * side.xyz) * hides * ${f(HEAD.bore)} + aim.xyz * ${f(HEAD.front - HEAD.lens)} * (1.0 - 0.6 / max(slant, 0.6)), 1.0);
  if (on.w < 0.1) return;
  vec2 uv = on.xy / on.w * 0.5 + 0.5, in_ = min(uv, 1.0 - uv);
  if (min(in_.x, in_.y) <= 0.0) return;
  vec2 round_ = 0.3 * (1.0 - hides) * ${f(HEAD.bore)} / far / (2.0 * uTall);
  float seen = 0.0;
  for (int k = 0; k < 5; k++) {
    vec2 at_ = uv + round_ * (k == 0 ? vec2(0.0) : k == 1 ? vec2(1.0, 0.0) : k == 2 ? vec2(-1.0, 0.0) : k == 3 ? vec2(0.0, 1.0) : vec2(0.0, -1.0));
    vec3 c = textureLod(uFrom, at_, 0.0).rgb;
    if (uMoves > 0.0 && uMoves < 1.0) c = mix(c, textureLod(uMoving, at_, 0.0).rgb, uMoves);
    seen += 0.2 * smoothstep(0.62, 0.74, max(c.r, max(c.g, c.b)));
  }
  vec2 q = vec2(dot(d, side.xyz) / aim.w, dot(d, cross(side.xyz, aim.xyz)) / side.w) / z;
  float much = at.w * (${BEAM} * share + 0.12 * z) / (far * far) * seen * smoothstep(0.0, 0.04, min(in_.x, in_.y));
  // From where it comes to less than a two-hundredth of the light in the room, nobody sees it.
  float reach = min(sqrt(${f(0.0022)} * much * uLensLit.g / (0.005 * exp2(-uOpen))), 0.3);
  if (reach < 0.002) return;
  vLit = much * uLensLit;
  vSize = vec3(${f(HEAD.bore)} / far, reach + ${f(HEAD.bore)} / far, 0.25 + 0.6 * fract(float(i) * 0.618034 + 0.3));
  vOff = position.xy * vSize.y;
  gl_Position = vec4((uv * 2.0 - 1.0) + vOff / uTall, 0.0, 1.0);
}`;
/** It thins out with the square of how far it is from the lens, as in any eye and any camera. A camera's own glass, wiped once too often, draws it out a little one way, for all lamps the same. */
export const GLARE_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vOff;
flat in vec3 vLit;
flat in vec3 vSize;
out vec4 outColor;
uniform float uShare;
void main() {
  float r = length(vOff), rest = 1.0 - r / vSize.y;
  if (rest <= 0.0) discard;
  float round_ = atan(vOff.y, vOff.x), ray = pow(abs(cos(round_ - 0.7)), 30.0) * (0.75 + 0.25 * cos(round_)) + 0.2 * pow(abs(cos(3.0 * round_ + 0.9)), 20.0);
  float far = max(r - 0.6 * vSize.x, 0.0) + 0.6 * vSize.x;
  outColor = vec4(vLit * uShare * ${f(0.00055)} / (far * far) * (1.0 + vSize.z * ray * smoothstep(0.7, 2.0, r / vSize.x)) * rest * rest, 0.0);
}`;
