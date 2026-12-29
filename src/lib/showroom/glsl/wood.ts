// Oak and lacquer: frames, the passage's slats and panels, and what a bench leaves in mirrors and on the floor (D1080). Part of `photo-shaders.ts`.

import { PANEL_WIDTH } from "../options";
import { SCANNED } from "../photo-look";
import { SLAT_ROW } from "../rays";
import { BENCH, JAMB, OAK_BENCH, SAWN, SLAT, SLOT } from "../solid";
import { JOINT } from "../slats";
import { f, id } from "./words";

/** How much more strongly a slat's grain is told than the picture of a quiet veneer has it, and what that adds to its mean. */
export const GRAINED = { power: 1.5, more: 1.006 };
const NEXT = SLAT.wide + SLAT.gap;

/** The ceiling of a passage lined with lacquer: how rough its paint is, and how much of what a surface as rough as that would mirror it gives back. */
export const LID = { rough: 0.36, sends: 0.35 };

export const WOOD = /* glsl */ `
// What the scan is too coarse to hold of oak: a line for every year the tree grew, two to five millimetres from the next, now more and now less, and none as dark as another; finer ones between them; and where the scan is dark the pores, short
// and darker still. at: along the grain and across it; dark: how much of a dark band is there; luck: the slat's own chance number. Seen from further off all of it is gone, and the wood is as light as it was.
float grown(vec2 at, float dark, float luck, float wide) {
  float each = 0.002 + 0.0028 * luck, years = (at.y + 0.015 * texture(uPlaster, vec2(0.07 * at.x, 5.0 * at.y + luck)).a) / each, year = fract(years);
  float much = (0.04 + 0.28 * texture(uPlaster, vec2(0.4 * at.x, 3.1 * at.y)).b) * (0.4 + 1.2 * fract(0.618 * floor(years))) * smoothstep(0.7, 0.3, wide / each);
  return (1.0 - much * (smoothstep(0.25, 0.9, year) * smoothstep(1.0, 0.92, year) - 0.385))
    * (1.03 + 0.55 * (texture(uPlaster, at * vec2(0.31, 7.3)).r - 0.5) - (0.1 + 0.4 * dark) * smoothstep(0.52, 0.72, texture(uPlaster, at * vec2(0.5, 15.0)).r));
}
void frameFace(inout Face s, int stuff, vec2 at, float wide, bool near) {
  // Oak bars seen in a mirror; those looked at are told where each bar's grain runs (main).
  if (!near && uTone[stuff].r > 0.99) s.tone *= textureLod(uOak, at.xy / 1.1, max(log2(max(wide / 1.1 * 1024.0, 1e-4)), 2.0)).rgb;
}
uniform vec4 uLining;                // the passage's slats: the first one's middle, half the passage's width, its height, and how many there are
// Where the light of each of them lies, and what is its own, stands in uPieces (rays.ts, farSlats; slats.ts).
// Where on the lining a place is: on the left (0), on the right (1) or on the board across a mouth of the passage (2); which slat it is on; and how far along it, from the floor or from the left.
float slatOf(vec3 p) { return clamp(floor((p.z - uLining.x) / ${f(NEXT)} + 0.5), 0.0, uLining.w - 1.0); }
bool jambAt(float k) { return k < 0.5 || k > uLining.w - 1.5; }
int lining(vec3 p) { return p.y > uLining.z - ${f(JAMB.out + JAMB.open[1] / 2)} && jambAt(slatOf(p)) ? 2 : int(p.x > 0.0); }
float upSlat(vec3 p, int lies) { return lies == 2 ? p.x + uLining.y : p.y; }
// A slat's tone beside the others', and its chance number, so far up it. Each panel is a shade off the next, and each slat in it off the one beside it. Some were put together from two lengths:
// how high these meet, in centimetres, stands before the point of the number, and the upper one is of another board. Nor is one as light at its foot as at its top: the oil went in deeper here than there.
vec4 ownOak(float k, int lies, float along) {
  vec4 own = texelFetch(uPieces, ivec2(clamp(k, 0.0, uLining.w - 1.0), ${SLAT_ROW + 9} + lies), 0);
  float luck = fract(own.a);
  own.rgb *= 0.77 + 0.46 * textureLod(uPlaster, vec2(0.18 * along, luck), 3.0).b;
  return own.a > 1.0 && 100.0 * along > own.a ? vec4(own.rgb * (${f(1 - JOINT.off)} + ${f(2 * JOINT.off)} * fract(7.3 * luck)), fract(luck + 0.5)) : vec4(own.rgb, luck);
}
// The scan is of a quiet veneer: what it has beside its mean is told more strongly, as sawn boards have it.
vec3 grained(vec3 a) { const vec3 mean = vec3(${SCANNED.map(f).join(", ")}); return mean / ${f(GRAINED.more)} * pow(a / mean, vec3(${f(GRAINED.power)})); }
// Where on the scan a slat was cut: its grain never runs quite along it, so what comes again after a scan's length lies further aside.
vec2 sawn(vec2 at, float along, float luck) { return vec2(at.y + 0.07 * (luck - 0.5) * along, at.x) / 1.4; }
// The same seen from so far that its breadth is one dot of the scan. along: how far up the slat.
vec3 oakAfar(float k, int lies, float along) {
  vec4 own = ownOak(k, lies, along);
  float place = ${f(SAWN.each)} * k + ${f(SAWN.right)} * float(lies);
  return own.rgb * grained(textureLod(uOak, sawn(vec2(place + along, ${f(SAWN.across)} * place + ${f(SLAT.wide / 2)}), along, own.a), 4.6).rgb);
}
void slatFace(inout Face s, vec3 p, vec2 at, float wide, bool near) {
  int lies = lining(p);
  float along = upSlat(p, lies), k = slatOf(p);
  vec4 own = ownOak(k, lies, along);
  vec2 q = sawn(at, along, own.a);
  vec3 a = grained(near ? texture(uOak, q).rgb : textureLod(uOak, q, max(log2(max(wide / 1.4 * 1024.0, 1e-4)), 0.0)).rgb);
  if (jambAt(k)) {
    // A solid board is quieter than veneer. Whoever goes by a corner lays a hand on it, on one side more than on the other, and the mop leaves its foot dark: that is seen from across the room.
    a = mix(vec3(${SCANNED.map(f).join(", ")}), a, 0.6);
    if (lies < 2) own.rgb *= 1.0 - (lies > 0 ? 0.13 : 0.07) * exp(-14.0 * (along - 1.13) * (along - 1.13)) - 0.16 * exp(-along / 0.05);
  }
  s.tone *= own.rgb * a;
  // One drank more of the oil than the next, and shines that much less when one walks by.
  s.rough *= mix(0.8, 1.25, 1.0 - a.r) * (0.76 + 0.48 * own.a);
}
// The light on a slat, so far along it: on its front (row 0, 3 and 6 for the three sides), or a little way down a flank that looks to the second room (the row after that) or to the first (the next).
vec3 slatLit(float k, int row, float along) {
  vec4 at = texelFetch(uPieces, ivec2(clamp(k, 0.0, uLining.w - 1.0), ${SLAT_ROW} + row), 0);
  return lightAt(at.xy + at.zw * along);
}
float alongSlat(vec3 p, int lies) { return clamp(lies == 2 ? 0.5 + 0.5 * p.x / (uLining.y + ${f(JAMB.wide - JAMB.out)}) : (p.y - ${f(SLAT.clear)}) / (uLining.z + ${f(SLOT.top - SLAT.clear)}), 0.0, 1.0); }
// What whoever walks through sees of a slat besides. Told where it is looked at, not where a ray meets it.
void slatNear(inout Face s, vec3 p, vec3 n, vec2 at, float wide, vec3 L) {
  int lies = lining(p);
  float k = slatOf(p), along = upSlat(p, lies), foot = lies == 2 ? 9.0 : p.y;
  vec4 own = ownOak(k, lies, along), more = texelFetch(uPieces, ivec2(int(k), ${SLAT_ROW + 12} + lies), 0);
  bool jamb = jambAt(k);
  float across = p.z - uLining.x - ${f(NEXT)} * k - more.y;
  // One in four has a knot no larger than a pea, where a twig went out: the years run round it, and the wood about it is darker.
  vec4 knot = drawn(ivec2(int(k), lies), 28);
  vec2 from = vec2(along - 0.2 - 2.2 * knot.y, across - 0.018 * (knot.z - 0.5));
  float pea = 0.001 + 0.0025 * knot.w * knot.w, about = length(from * vec2(0.3, 1.0)) / pea;
  if (knot.x < 0.25 && !jamb && lies < 2) {
    at.y -= clamp(from.y, -pea, pea) * exp(-0.12 * about * about);
    s.tone *= 1.0 - min(1.0, 2.0 * pea / wide) * (0.35 * exp(-0.16 * about * about) + 0.45 * smoothstep(0.5, -0.5, (length(from) - pea) / max(wide, 0.0008)));
  }
  s.tone *= grown(at, smoothstep(0.212, 0.145, s.tone.g / (own.g * uTone[${id("slat")}].g)), own.a, wide);
  // Where two lengths meet there is a line as thin as a hair, open a little at one of its ends.
  if (more.w > 0.0) s.tone *= 1.0 - 0.8 * line(abs(along - more.w), 0.0002 + 0.0004 * own.a, wide);
  // The mop reaches their feet: the oak has drawn the water up by a finger's breadth, and it left them dark.
  s.tone *= 1.0 - 0.4 * exp(-max(foot - (jamb ? 0.0 : ${f(SLAT.clear)}), 0.0) / (0.006 + 0.02 * texture(uPlaster, vec2(0.7 * p.z, 0.37)).b));
  // Between two of them it gets dark faster than the two samples across a flank can say.
  float down = (abs(p.x) - uLining.y) / ${f(SLAT.deep)};
  if (abs(n.z) > 0.5) { if (!jamb && lies < 2) s.tone *= 1.0 - 0.5 * clamp(down * (1.0 - down), 0.0, 0.25); return; }
  // How far it is from the slat's own middle and from the nearer of its edges, which is nowhere quite straight.
  float side = step(0.0, across), in_ = more.z - abs(across) - (jamb ? 0.0 : 0.0012 * smoothstep(0.45, 0.8, texture(uPlaster, vec2(0.21 * along, 0.173 * k + 0.31 * side)).a));
  // Cut from under the bark, one in eight has a pale edge of sapwood.
  s.tone *= 1.0 + 0.4 * smoothstep(0.003, -0.001, across + 0.017 - more.x - 0.003 * sin(2.1 * along + 40.0 * own.a)) * vec3(0.9, 1.0, 1.2);
  // Its edges are eased by hand: more here and less there, and where the saw has torn a fibre out nothing is left of them. The one towards the lighter room has a thin line of its light.
  vec2 worn = texture(uPlaster, vec2(0.33 * along, 0.131 * k + 0.47 * side)).bg;
  float eased = 0.0006 + 0.0022 * smoothstep(0.3, 0.75, worn.x), dot_ = min(1.0, eased / wide);
  s.tone *= 1.0 + dot_ * (1.0 - smoothstep(0.4 * eased, eased + 0.5 * wide, in_)) * (0.8 * (1.0 + 1.3 * slatLit(k, 3 * lies + 1 + int(side), alongSlat(p, lies)).g / max(L.g, 1e-4)) - 1.0);
  s.tone *= 1.0 - 0.5 * smoothstep(0.5 * wide, -0.5 * wide, in_ - 0.0012 * smoothstep(0.7, 0.86, worn.y));
  // Something hard has taken a chip off an edge here and there, more of them low down, where trolleys go by, and most of all off the jambs: raw wood is pale, and what was only pressed in is dark.
  vec2 cell = vec2(along / 0.29, 2.0 * k + side);
  vec4 hit = drawn(ivec2(floor(cell)), 20 + lies);
  float off = (fract(cell.x) - 0.15 - 0.7 * hit.y) * 0.29 / (0.002 + 0.008 * hit.z * hit.z), low = smoothstep(0.7, 0.1, foot), swell = texture(uPlaster, p.zy * vec2(0.6, 1.9)).b;
  if (hit.x < 0.06 + (jamb ? 0.7 : 0.2) * low) s.tone *= mix(1.0, hit.w > 0.4 ? 1.4 : 0.5, smoothstep(-0.5 * wide, 0.5 * wide, 0.0028 * (0.35 + hit.w) * (1.0 - off * off) - in_));
  // A ring or a key has drawn a scratch across each jamb, a finger to a hand long and as broad as a hair: under the oil the wood is pale.
  if (jamb) {
    vec4 key = drawn(ivec2(int(k), lies), 27);
    float up = along - 0.85 - 0.5 * key.x;
    s.tone *= 1.0 + 0.7 * smoothstep(0.03 + 0.06 * key.y, 0.02, abs(up)) * line(abs(across - 0.05 * (key.z - 0.5) - (0.6 * key.w - 0.3) * up), 0.0004, wide);
  }
  // Once somebody came in from the first room with a crate, and its corner ran along a few of them at the height of a knee: it bit into the edge it came to, now higher and now lower, and slid off again.
  vec4 crate = drawn(ivec2(uOwn), 24 + lies), bite = drawn(ivec2(int(k), lies), 29);
  float hits = uLining.w - 5.0 - floor(5.0 * crate.x) - k;
  float slid = (${f(SLAT.wide / 2)} - across) / (0.005 + 0.03 * bite.x * bite.x);
  off = foot - 0.42 - 0.25 * crate.y - 0.004 * hits - 0.02 * bite.y * bite.y - 0.5 * (crate.z - 0.5) * across;
  if (hits >= 0.0 && hits < 5.0 + 5.0 * crate.w && slid < 1.0) s.tone *= 1.0 + (0.3 + 0.4 * bite.z) * line(abs(off), 0.0004 + (0.001 + 0.003 * bite.w) * (1.0 - slid), wide) - 0.4 * line(abs(off - 0.004), 0.001 * (1.0 - slid), wide);
  // There shoes and wheels have left them greyer and duller. At the height of a hand they are a little darker by the two mouths, and smooth.
  low *= smoothstep(0.45, 0.65, swell);
  s.tone = mix(s.tone, vec3(0.17, 0.155, 0.135), 0.22 * low);
  float hands = lies == 2 ? 0.0 : exp(-6.0 * (p.y - 1.12) * (p.y - 1.12) - 2.2 * min(uDoor.z - p.z, p.z - uDoor.w)) * smoothstep(0.35, 0.6, swell);
  s.tone *= 1.0 - 0.16 * hands;
  s.rough *= 1.0 - 0.3 * hands + 0.2 * low;
}
// The black felt they are glued to, down between two of them. Pressed of fibres, some of them grey, it keeps the dust that comes by. Through it each panel is screwed to the wall, in every fourth gap and two feet
// apart. Its sheet of light has a sample for a gap and a slat together, and is all but black: so its light is reckoned from what the flanks beside it get, which is more from one side than from the other.
vec3 feltNear(inout Face s, vec3 p, float wide) {
  int lies = int(p.x > 0.0);
  float at = (p.z - uLining.x) / ${f(NEXT)}, k = floor(at), along = alongSlat(p, lies), aside = (at - k - 0.5) * ${f(NEXT)};
  vec2 q = p.zy, open = clamp(${f(SLAT.gap / 2)} - vec2(aside, -aside), 0.0, ${f(SLAT.gap)});
  s.tone *= (0.6 + 1.2 * texture(uPlaster, q * 6.0).r + smoothstep(0.6, 0.8, texture(uPlaster, q * vec2(3.0, 2.2)).g)) * (0.6 + 0.8 * texture(uPlaster, q * vec2(0.9, 0.31)).b);
  // What the broom leaves lies along its foot, a grey line of fluff.
  s.tone = mix(s.tone, vec3(0.3, 0.28, 0.25), 0.75 * smoothstep(0.004 + 0.014 * texture(uPlaster, vec2(0.9 * p.z, 0.23)).b, 0.0, p.y));
  // The screws are drawn into it, each in a dent of its own; their heads shine a little on top, and one in three has lost some of its black.
  float row = q.y / 0.6 + 0.37 * float(lies), up = (fract(row) - 0.5) * 0.6, head = length(vec2(aside, up));
  if (mod(k, 4.0) == 1.0) {
    vec3 black = vec3((0.09 + 0.1 * step(0.66, fract(0.618 * (k + floor(row))))) * (1.0 + 2.2 * smoothstep(0.0, 0.0034, up)));
    s.tone = mix(s.tone * (1.0 - 0.7 * exp(-max(head - 0.0037, 0.0) / 0.002)), black * step(0.0011, head), smoothstep(0.5, -0.5, (head - 0.0037) / wide));
  }
  open /= sqrt(open * open + ${f(SLAT.deep ** 2)});
  return 1.25 * (open.x * slatLit(k, 3 * lies + 2, along) + open.y * slatLit(k + 1.0, 3 * lies + 1, along));
}
// The wall beside a jamb of oak, which stands a finger's breadth before it: that takes its share of the light from what lies close by. The plaster ends short of it on a metal bead, in a groove as broad as a finger's
// nail: narrower, whoever came from the side saw the board hide it, and oak and paint met like two cuttings of paper. It is black where it goes in behind the board and paler towards the bead, all round it, and no
// plasterer keeps it quite as wide all along.
void beaded(inout Face s, vec3 p, float wide) {
  float off = max(max(abs(p.x) - uLining.y, p.y - uLining.z) - ${f(JAMB.wide - JAMB.out)}, 0.0);
  if (off > 0.1 || min(abs(p.z - uDoor.z), abs(p.z - uDoor.w)) > 0.002) return;
  s.tone *= (0.58 + 0.42 * off / sqrt(off * off + ${f(JAMB.proud ** 2)})) * (1.0 - (0.92 - ${f(0.3 / JAMB.groove)} * min(off, ${f(JAMB.groove)})) * line(off, ${f(JAMB.groove)} * (0.85 + 0.3 * textureLod(uPlaster, vec2((p.x + p.y) / 2.9, 0.41 + 0.2 * sign(p.x)), 3.0).b), wide));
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
