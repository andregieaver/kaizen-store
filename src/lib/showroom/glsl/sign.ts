// The light of the sign over the service door (D1080), added to the sheet of light wherever it falls (`signs.ts` says where).

import { HALO, REACH } from "../signs";
import { SIGN } from "../solid";
import { f } from "./words";

export const SIGN_FRAGMENT = /* glsl */ `
precision highp float;
in vec3 vPlace;                      // where in the room
out vec4 outColor;
uniform vec3 uSign, uAlong;          // the middle of its pane's front, and the way along that: it hangs a hair off level
uniform float uShines;               // how bright the pane is, as so much light falling on white
void main() {
  vec3 to = vPlace - uSign, up = normalize(vec3(0.0, 1.0, 0.0) - uAlong.y * uAlong);
  vec2 q = vec2(dot(to, uAlong), dot(to, up));
  float round_ = length(max(abs(q) - vec2(${f(SIGN.half[0])}, ${f(SIGN.half[1])}), 0.0)), behind = length(to - q.x * uAlong - q.y * up), end = q.x / ${f(SIGN.half[0])};
  if (round_ > ${f(REACH)}) discard;
  // Its lamp lies along the pane's upper edge: the light goes down through it, and gets a little weaker on the way. After ten years it is weaker at its ends too, and more at one of them, and the plastic
  // has yellowed.
  vec3 lit = vec3(1.0, 0.96, 0.76) * (0.84 + 0.34 * exp((q.y - ${f(SIGN.half[1])}) / 0.045)) * (1.0 - 0.10 * end * end - 0.06 * end);
  // What comes out by its back and its edges lies on the wall close round it, most of it below, where the light ends up.
  if (round_ > 0.002 || behind > ${f(SIGN.thick + SIGN.off / 2)}) lit = vec3(0.80, 1.0, 0.88) * (q.y < 0.0 ? ${f(HALO.under)} : ${f(HALO.over)}) * exp(-round_ / ${f(HALO.falls)});
  outColor = vec4(uShines * lit, 0.0);
}`;
