// Oak and lacquer: frames, the passage's slats and panels, and what a bench leaves in mirrors and on the floor (D1080). Part of `photo-shaders.ts`.

import { PANEL_WIDTH, REVEAL } from "../options";
import { SCANNED } from "../photo-look";
import { BENCH, OAK_BENCH, SAWN, SLAT } from "../solid";
import { f } from "./words";

/** How much more strongly a slat's grain is told than the picture of a quiet veneer has it, and what that adds to its mean. */
export const GRAINED = { power: 1.5, more: 1.006 };
const NEXT = SLAT.wide + SLAT.gap;

/** The ceiling of a passage lined with lacquer: how rough its paint is, and how much of what a surface as rough as that would mirror it gives back. */
export const LID = { rough: 0.36, sends: 0.35 };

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
uniform sampler2D uSlats;            // where the light of each of them lies, and what is its own (rays.ts, farSlats; slats.ts)
// Where on the lining a place is: on the left (0), on the right (1) or overhead (2); which slat it is on; and how far along it, from the floor or from the left.
int lining(vec3 p) { return p.y > uDoor.y - 0.001 ? 2 : int(p.x > 0.0); }
float slatOf(vec3 p) { return clamp(floor((p.z - uLining.x) / ${f(NEXT)} + 0.5), 0.0, uLining.w - 1.0); }
float upSlat(vec3 p, int lies) { return lies == 2 ? p.x + uLining.y : p.y; }
// A slat's tone beside the others', and its chance number. Each panel is a shade off the next, and each slat in it off the one beside it.
vec4 ownOak(float k, int lies) { return texelFetch(uSlats, ivec2(clamp(k, 0.0, uLining.w - 1.0), 9 + lies), 0); }
// The scan is of a quiet veneer: what it has beside its mean is told more strongly, as sawn boards have it.
vec3 grained(vec3 a) { const vec3 mean = vec3(${SCANNED.map(f).join(", ")}); return mean / ${f(GRAINED.more)} * pow(a / mean, vec3(${f(GRAINED.power)})); }
// Where on the scan a slat was cut: its grain never runs quite along it, so what comes again after a scan's length lies further aside.
vec2 sawn(vec2 at, float along, float luck) { return vec2(at.y + 0.07 * (luck - 0.5) * along, at.x) / 1.4; }
// The same seen from so far that its breadth is one dot of the scan. along: how far up the slat, or across the passage.
vec3 oakAfar(float k, int lies, float along) {
  vec4 own = ownOak(k, lies);
  float place = ${f(SAWN.each)} * k + (lies == 2 ? ${f(SAWN.over)} : lies == 1 ? ${f(SAWN.right)} : 0.0);
  return own.rgb * grained(textureLod(uOak, sawn(vec2(place + along, ${f(SAWN.across)} * place + ${f(SLAT.wide / 2)}), along, own.a), 4.6).rgb);
}
void slatFace(inout Face s, vec3 p, vec2 at, float wide, bool near) {
  int lies = lining(p);
  vec4 own = ownOak(slatOf(p), lies);
  vec2 q = sawn(at, upSlat(p, lies), own.a);
  vec3 a = grained(near ? texture(uOak, q).rgb : textureLod(uOak, q, max(log2(max(wide / 1.4 * 1024.0, 1e-4)), 0.0)).rgb);
  s.tone *= own.rgb * a;
  s.rough *= mix(0.8, 1.25, 1.0 - a.r) * (0.92 + 0.16 * own.a);
}
// What whoever walks through sees of a slat besides. Told where it is looked at, not where a ray meets it.
void slatNear(inout Face s, vec3 p, vec3 n, vec2 at, float wide) {
  int lies = lining(p);
  float k = slatOf(p), luck = ownOak(k, lies).a, along = upSlat(p, lies);
  s.tone *= pores(at, 40.0 * luck, wide);
  if (abs(n.z) > 0.5) return;
  // How far it is from the slat's own middle and from the nearer of its edges.
  vec4 more = texelFetch(uSlats, ivec2(int(k), 12 + lies), 0);
  float across = p.z - uLining.x - ${f(NEXT)} * k - more.z, in_ = more.w - abs(across), side = step(0.0, across);
  // Cut from under the bark, one in eight has a pale edge of sapwood; and one in eighteen has a knot, small or large.
  s.tone *= 1.0 + 0.28 * smoothstep(0.003, -0.001, across + 0.017 - more.y - 0.003 * sin(2.1 * along + 40.0 * luck)) * vec3(0.9, 1.0, 1.2);
  // Round the dark heart of a knot the grain runs aside, and comes together again above and below it.
  vec2 by = vec2(across + 0.016 * (luck - 0.5), along - more.x) / (0.45 + 1.1 * fract(17.0 * luck));
  float ring = length(by * vec2(1.0, 0.5)) + 0.004 * (texture(uPlaster, 7.0 * by + luck).r - 0.5), bent = exp(-ring * ring / 0.0003);
  if (bent > 0.01) {
    vec2 q = sawn(at, along, luck);
    s.tone *= grained(textureLod(uOak, q - vec2(0.75 * by.x * bent, 0.0), 0.0).rgb) / grained(textureLod(uOak, q, 0.0).rgb);
    s.tone *= 1.0 - 0.62 * smoothstep(0.0052, 0.0026, ring) - (0.2 + 0.08 * sin(2600.0 * ring)) * exp(-max(ring - 0.003, 0.0) / 0.006);
  }
  // Something hard has taken a chip off an edge here and there, more of them low down, where trolleys go by: raw wood is pale, and what was only pressed in is dark.
  vec2 cell = vec2(along / 0.29, 2.0 * k + side);
  vec4 hit = drawn(ivec2(floor(cell)), 20 + lies);
  float off = (fract(cell.x) - 0.15 - 0.7 * hit.y) * 0.29 / (0.002 + 0.008 * hit.z * hit.z), low = smoothstep(0.7, 0.1, p.y), swell = texture(uPlaster, p.zy * vec2(0.6, 1.9)).b;
  if (hit.x < 0.06 + 0.2 * low) s.tone *= mix(1.0, hit.w > 0.4 ? 1.4 : 0.5, smoothstep(-0.5 * wide, 0.5 * wide, 0.0028 * (0.35 + hit.w) * (1.0 - off * off) - in_));
  // There shoes and wheels have left them greyer and duller. At the height of a hand they are a little darker by the two mouths, and smooth.
  low *= smoothstep(0.45, 0.65, swell);
  s.tone = mix(s.tone, vec3(0.17, 0.155, 0.135), 0.22 * low);
  float hands = lies == 2 ? 0.0 : exp(-6.0 * (p.y - 1.12) * (p.y - 1.12) - 2.2 * min(uDoor.z - p.z, p.z - uDoor.w)) * smoothstep(0.35, 0.6, swell);
  s.tone *= 1.0 - 0.16 * hands;
  s.rough *= 1.0 - 0.3 * hands + 0.2 * low;
}
// Where the plaster of a doorway ends against the lining a painter has drawn a bead of filler along it: never quite straight, a shade greyer than his paint, and with a hair of dark beside it where it shrank.
void beaded(inout Face s, vec3 p, float wide) {
  float in_ = min(p.z - uDoor.w, uDoor.z - p.z), off = ${f(REVEAL)} - in_;
  if (in_ < 0.0 || off < 0.0) return;
  float wander = sin(3.1 * (p.x + p.y)) * sin(7.3 * p.y + 2.0), broad = 0.0035 + 0.0012 * wander;
  s.tone *= 1.0 - 0.16 * smoothstep(broad + 0.0008 + wide, broad, off) * min(1.0, broad / wide) - 0.5 * smoothstep(0.0004 + wide, 0.0, off) * min(1.0, 0.0012 / wide) * smoothstep(-0.5, 0.5, wander);
}
// Where a place is on the bench nearest to it: across the seat, over the floor and along the seat, from the bench's middle. which: the bench.
vec3 onBench(vec3 p, out float which) {
  vec3 at = vec3(1e4);
  which = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 off = p.xz - uStands[i].xy, to = uStands[i].zw / ${f(BENCH.legs[1])};
    vec3 here = vec3(dot(off, vec2(to.y, -to.x)), p.y, dot(off, to));
    if (dot(here.xz, here.xz) < dot(at.xz, at.xz)) { at = here; which = float(i); }
  }
  return at;
}
// A bench as a ray meets it, flat (its own program draws what is looked at itself).
void seatFace(inout Face s, vec3 p, vec3 n) {
  float which;
#ifdef OAKEN
  s.tone *= 0.8 + 0.4 * textureLod(uPlaster, onBench(p, which).zx * vec2(0.3, 2.6), 3.0).r;
#else
  // The seams of the cushion are dark lines, and each square of it leans out to them.
  if (n.y < 0.5) return;
  vec2 each = vec2(${f((2 * BENCH.half[0]) / BENCH.squares[0])}, ${f((2 * BENCH.half[1]) / BENCH.squares[1])}), q = 2.0 * fract((onBench(p, which).xz + vec2(${f(BENCH.half[0])}, ${f(BENCH.half[1])})) / each) - 1.0, to = uStands[int(which)].zw / ${f(BENCH.legs[1])};
  vec2 lean = 0.35 * q * q * q;
  s.tone *= 1.0 - 0.6 * smoothstep(0.8, 1.0, max(abs(q.x), abs(q.y)));
  s.n = normalize(n + lean.x * vec3(to.y, 0.0, -to.x) + lean.y * vec3(to.x, 0.0, to.y));
#endif
}
// Black lacquer sprayed on panels, each hung by itself: it mirrors as sharply as a piano, and like one never quite straight. at: along the passage and up, or across it and along.
void lacquerFace(inout Face s, vec3 p, vec3 n, vec2 at, float wide, bool near) {
  bool over = abs(n.y) > 0.5;
  // Overhead the panels are only painted, a satin black. Lacquered, they showed whoever stood in a room the work on the far wall once more, upside down over itself, as if the house were built wrong.
  if (over) { s.rough = ${f(LID.rough)}; s.tone *= ${f(LID.sends)}; }
  vec2 q = over ? at.yx : at;
  float panel = floor(q.x / ${f(PANEL_WIDTH)}), in_ = q.x - panel * ${f(PANEL_WIDTH)}, side = n.x > 0.0 ? 1.0 : 2.0;
  float seam = min(in_, ${f(PANEL_WIDTH)} - in_);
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
  s.n = normalize(n + vec3(0.0, lean.y, -lean.x * n.x));
  // Between two panels is nothing but dark. A dot that has a share of it mirrors that much less, but as sharply as ever (main() reads its share off the tone):
  // dulled by a trace it would lose its picture on the move, and leave a black dash.
  float gap = (1.0 - smoothstep(0.0006, 0.0006 + max(0.0006, covers), seam)) * min(1.0, 0.0012 / max(covers, 0.0012));
  s.tone *= 1.0 - gap;
  if (!near) s.f0 *= 1.0 - gap;
}
// What stands on the floor keeps light from it. The sheet of light has a sample every centimetre: it knows the shade of a bench and of its legs, but not the last millimetres beside a foot, nor
// that under it there is no light at all. How much of the sheet's light is left there. A white room sends its light in under a seat from every side: true, and yet nobody believes a bench that
// stands on so soft a shade. In photographs a camera leaves a twentieth of the light beside it under a bench, and less; so here, by lamplight most.
float standing(vec3 p, float wide) {
  float which, soft = uRest > 0.5 ? 0.005 : max(0.005, 0.7 * wide);
  vec2 at = abs(onBench(p, which).xz);
#ifdef OAKEN
  // Two slabs of oak across it, and a wider dimness beside them than beside a thin leg.
  vec2 under = at - vec2(${f(OAK_BENCH.half[0])}, ${f(OAK_BENCH.half[1])});
  float far = max(under.x + ${f(OAK_BENCH.under)}, abs(at.y - ${f(OAK_BENCH.stand)}) - ${f(OAK_BENCH.thick / 2)}), out_ = max(far, 0.0), dim = 0.5 * exp(-out_ / 0.05);
#else
  vec2 under = at - vec2(${f(BENCH.half[0])}, ${f(BENCH.half[1])});
  float far = length(at - vec2(${f(BENCH.legs[0])}, ${f(BENCH.legs[1])})) - ${f(BENCH.leg)}, out_ = max(far, 0.0), dim = 0.6 * exp(-out_ / 0.05);
#endif
  under = smoothstep(0.06, -0.05, under);
  return (1.0 - dim) * (1.0 - 0.0045 * exp(-out_ / soft) / soft) * exp(min(far, 0.0) / 0.003) * (1.0 - (uSunLit.g > 0.0 ? 0.6 : 0.84) * under.x * under.y);
}
`;
