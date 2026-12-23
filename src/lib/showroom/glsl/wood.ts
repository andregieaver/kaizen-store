// Oak and lacquer: frames, the passage's slats and panels, the benches (D1080). Part of `photo-shaders.ts`.

import { PANEL_WIDTH } from "../options";
import { BENCH, ENDS, SAWN, SLAT } from "../solid";
import { f, id } from "./words";

export const WOOD = /* glsl */ `
// Oak's pores: short dark strokes along the grain, in bands, finer than the scan holds them. at: along the grain and across it. Seen from further off they are gone, and the wood is as light as it was.
float pores(vec2 at, float seed, float wide) {
  float much = 1.0 - smoothstep(0.00035, 0.0012, wide);
  if (much <= 0.0) return 1.0;
  float band = field(vec2(at.x * 4.0, at.y * 170.0), seed), dash = field(vec2(at.x * 190.0, at.y * 2300.0), seed + 5.0);
  return 1.0 + much * (0.03 - 0.42 * smoothstep(0.58, 0.82, dash) * smoothstep(0.35, 0.65, band));
}
void frameFace(inout Face s, int stuff, vec2 at, float wide, bool near) {
  // Oak bars seen in a mirror; those looked at are told where each bar's grain runs (main).
  if (!near && uTone[stuff].r > 0.99) s.tone *= textureLod(uOak, at.xy / 1.1, max(log2(max(wide / 1.1 * 1024.0, 1e-4)), 2.0)).rgb;
}
uniform vec4 uLining;                // the passage's slats: the first one's middle, half the passage's width, its height, and how many there are
// Each slat was sawn from a board of its own: a little lighter or darker, redder or greyer than the next. k: which it is. lies: to the right (1), to the left (2) or overhead (3).
vec3 ownOak(float k, uint lies, out vec2 own) {
  own = chance(uvec2(uint(k + 4000.0), lies));
  return (0.91 + 0.18 * own.x) * mix(vec3(1.02, 1.0, 0.97), vec3(0.985, 1.0, 1.025), own.y);
}
uint lining(vec3 p) { return p.y > uDoor.y - 0.01 ? 3u : p.x > 0.0 ? 1u : 2u; }
// The same seen from so far that its breadth is one dot of the scan. along: how far up the slat, or across the passage.
vec3 oakAfar(float k, uint lies, float along) {
  vec2 own;
  float place = ${f(SAWN.each)} * k + (lies == 3u ? ${f(SAWN.over)} : lies == 1u ? ${f(SAWN.right)} : 0.0);
  return ownOak(k, lies, own) * textureLod(uOak, vec2(${f(SAWN.across)} * place + ${f(SLAT.wide / 2)}, place + along) / 1.4, 4.6).rgb;
}
void slatFace(inout Face s, vec3 p, vec2 at, float wide, bool near) {
  vec3 a = near ? texture(uOak, at.yx / 1.4).rgb : textureLod(uOak, at.yx / 1.4, max(log2(max(wide / 1.4 * 1024.0, 1e-4)), 0.0)).rgb;
  vec2 own;
  s.tone *= a * ownOak(floor((p.z - uLining.x) / ${f(SLAT.wide + SLAT.gap)} + 0.5), lining(p), own);
  if (near) s.tone *= pores(at, 40.0 * own.x, wide);
  s.rough *= mix(0.8, 1.25, 1.0 - a.r) * (0.92 + 0.16 * own.y);
}
void seatFace(inout Face s, vec2 at, float wide, bool near) {
  // A board glued up of staves, each from a place of its own in the scan and a little lighter or darker than the next.
  bool end = at.x > ${f(ENDS / 2)};
  float over = end ? at.x - ${f(ENDS)} : at.y, stave = floor(over / 0.07), one = speck(vec3(stave, 3.0, 7.0)), two = speck(vec3(stave, 5.0, 1.0));
  float seam = min(over - stave * 0.07, (stave + 1.0) * 0.07 - over);
  vec3 a;
  if (end) {
    // Cut across: the years' rings, round a middle well under the board or over it, and nothing of the grain.
    vec2 c = vec2(over - (stave + 0.2 + 0.6 * one) * 0.07, at.y + (two > 0.5 ? 0.07 : -0.25) + 0.05 * one);
    float ring = length(c) * (330.0 + 120.0 * two) + 0.6 * noise(vec3(at * 60.0, stave)), sharp = 1.0 - smoothstep(0.0006, 0.002, wide);
    a = vec3(0.30, 0.195, 0.108) * (1.0 + sharp * (0.35 * (fract(ring) - 0.5) + 0.25 * (noise(vec3(at * 1500.0, 2.0)) - 0.5)));
  } else {
    vec2 q = vec2(at.y + 0.31 * floor(one * 7.0), at.x + 1.3 * two) / 1.4;
    a = near ? textureGrad(uOak, q, dFdx(at.yx) / 1.4, dFdy(at.yx) / 1.4).rgb : textureLod(uOak, q, max(log2(max(wide / 1.4 * 1024.0, 1e-4)), 0.0)).rgb;
  }
  if (near && !end) a *= pores(vec2(at.x + two, over), 20.0 * one, wide);
  s.tone *= a * (0.85 + 0.3 * one) * mix(vec3(1.03, 1.0, 0.95), vec3(0.97, 1.0, 1.05), two) * (1.0 - 0.55 * (1.0 - smoothstep(0.0, max(0.0006, wide), seam)) * min(1.0, 0.0006 / max(wide, 0.0006)));
  s.rough *= mix(0.8, 1.25, 1.0 - a.r);
}
// Black lacquer sprayed on panels, each hung by itself: it mirrors as sharply as a piano, and like one never quite straight. at: along the passage and up, or across it and along.
void lacquerFace(inout Face s, vec3 p, vec3 n, vec2 at, float wide, bool near) {
  bool over = abs(n.y) > 0.5;
  vec2 q = over ? at.yx : at;
  float panel = floor(q.x / ${f(PANEL_WIDTH)}), in_ = q.x - panel * ${f(PANEL_WIDTH)}, side = over ? 3.0 : n.x > 0.0 ? 1.0 : 2.0;
  float seam = min(in_, ${f(PANEL_WIDTH)} - in_);
  vec3 a = over ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 0.0, -n.x), b = over ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  // Seen along the passage a dot covers far more of a panel than its breadth: a joint is told by that, or it breaks up into dashes.
  vec3 V = normalize(uEye - p);
  float slant = V.z / max(dot(V, n), 0.02), covers = near ? wide * sqrt(1.0 + slant * slant) : wide;
  // No two of them hang in one plane, and each is a little hollow: a line mirrored in them steps at every joint.
  vec2 hung = chance(uvec2(uint(panel + 8.0), uint(side))) - 0.5, lean = vec2(0.0022, 0.0016) * hung + vec2(0.0012 * (in_ / ${f(PANEL_WIDTH)} - 0.5), 0.0);
  if (near) {
    // The skin of sprayed and polished lacquer: waves of a finger's breadth and less, a thousandth of a millimetre high, over broader ones.
    lean += 0.0006 * (texture(uPlaster, q / 1.75 + 0.29 * side).rg - 0.5) + 0.0035 * (texture(uPlaster, q / 4.3 + 0.13 * side).ba - 0.5);
    // The edges at a joint are eased, and close by they catch a line of light.
    lean.x += sign(in_ - ${f(PANEL_WIDTH / 2)}) * 0.4 * (1.0 - smoothstep(0.0006, 0.002, seam)) * (1.0 - smoothstep(0.0006, 0.0016, covers));
  }
  s.n = normalize(n + lean.x * a + lean.y * b);
  // Between two panels is nothing but dark. A dot that has a share of it mirrors that much less, but as sharply as ever (main() reads its share off the tone):
  // dulled by a trace it would lose its picture on the move, and leave a black dash.
  float gap = (1.0 - smoothstep(0.0006, 0.0006 + max(0.0006, covers), seam)) * min(1.0, 0.0012 / max(covers, 0.0012));
  s.tone *= 1.0 - gap;
  if (!near) s.f0 *= 1.0 - gap;
}
// The steel of a bench's legs: brushed, blackened, and standing on small feet of rubber.
void steelFace(inout Face s, vec3 p, vec3 n, float wide, bool near) {
  float foot = 1.0 - smoothstep(0.005, 0.005 + max(0.0008, wide), p.y);
  s.rough *= near ? 0.86 + 0.28 * texture(uPlaster, vec2(dot(p, vec3(1.0, 0.0, 1.0)) * 6.0, p.y * 0.35)).r : 1.0;
  s.tone = mix(s.tone * (1.0 + 0.4 * exp(-p.y / 0.03)), vec3(0.006), foot);
  s.rough = mix(s.rough, 0.85, foot);
}
uniform vec4 uStands[4];             // the benches: each one's middle, and the way from there to one of its two loops (standNumbers)
// Where a place is on the bench nearest to it: across the seat, over the floor and along the seat, from the bench's middle. which: the bench.
vec3 onBench(vec3 p, out float which) {
  vec3 at = vec3(1e4);
  which = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 off = p.xz - uStands[i].xy, to = uStands[i].zw / ${f(BENCH.loops)};
    vec3 here = vec3(dot(off, vec2(to.y, -to.x)), p.y, dot(off, to));
    if (dot(here.xz, here.xz) < dot(at.xz, at.xz)) { at = here; which = float(i); }
  }
  return at;
}
// What stands on the floor keeps light from it, most in the last finger's breadth, and there the sheet of light has a single sample. How much of its light is left, as a finer sheet has it.
// Under the loop itself, which strips of felt hold off the floor, it is all but dark a finger's breadth in: that is the line a bench stands on.
float standing(vec3 p, float wide) {
  float which, soft = max(0.011, 0.7 * wide);
  vec3 at = onBench(p, which);
  vec2 off = vec2(abs(at.x) - ${f(BENCH.out)}, abs(abs(at.z) - ${f(BENCH.loops)}) - ${f(BENCH.broad / 2)});
  return (1.0 - 0.38 * exp(-length(max(off, 0.0)) / soft) * 0.011 / soft) * exp(min(max(off.x, off.y), 0.0) / 0.005);
}
// The joint at the foot of a wall: some light reaches its floor, where dust lies, and none its back.
void gapFace(inout Face s, vec3 p, float wide) {
  // From afar it is of one tone, and dust is never paler than the floor it lies on: a dark one's edge would fray.
  float dust = mix(noise(p * vec3(37.0, 0.0, 37.0)) * noise(p * vec3(210.0, 90.0, 210.0)), 0.25, smoothstep(0.002, 0.006, wide));
  s.tone = vec3(0.10, 0.095, 0.088) * min(1.0, dot(uTone[${id("floor")}].rgb, vec3(1.4))) * (0.2 + 1.6 * dust) * exp(-p.y / 0.003) + 0.012;
}
`;
