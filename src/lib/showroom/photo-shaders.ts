// The shaders of the photoreal look (D1080). A place in the room is lit by what the tracer wrote down for it (`light-map.ts`), by what comes
// to it straight from the sun and the spots, reckoned here so that their shadows are as sharp as in a room, and a shiny one also by what a
// ray from it meets: the ray goes through the same room (`rays.ts`), so every mirror shows what is really there. At rest the rays spread as
// the surface's roughness has them and the pictures add up; on the move there is one straight ray.
//
// The parts lie in `glsl/`: the rays, the straight light, what each surface is made of, the sky, the lamps, and the camera.

import { FLOOR } from "./glsl/floor";
import { CURVE, PRESSED } from "./glsl/film";
import { LAMPS } from "./glsl/lamps";
import { BOUNCES, MIRROR } from "./glsl/mirror";
import { PAINT } from "./glsl/paint";
import { RAYS } from "./glsl/rays";
import { SKY } from "./glsl/sky";
import { STRAIGHT } from "./glsl/straight";
import { WOOD } from "./glsl/wood";
import { id } from "./glsl/words";
import { PLAQUE } from "./options";
import { SLAT, STUFFS } from "./solid";

export { AVERAGE_FRAGMENT, FILM_FRAGMENT, FLAT_VERTEX, HALF_FRAGMENT, MIX_FRAGMENT, PLASTER_FRAGMENT } from "./glsl/film";

export const PHOTO_COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
uniform sampler2D uBoxes, uPieces, uHung, uLight, uFloor, uOak, uSky, uSkyLow, uPlaster;
uniform sampler2DArray uSmall;       // the works, small, for what mirrors them
uniform sampler2D uCard;             // the sheet all the plaques are on
uniform vec2 uCardWide;              // how much of it one of them takes; where each lies is told with its work (uHung)
uniform vec4 uTone[${STUFFS.length}];  // each stuff's colour, and how rough it is
uniform vec2 uFine[${STUFFS.length}];  // how much of light it mirrors seen straight on, and its grain
uniform vec3 uStripLit, uLensLit, uSkyLit;
uniform vec3 uSunLit, uSunWay;       // the sun's light on what faces it, and the way to it
uniform vec4 uRoof[2];               // the opening in each room's ceiling: its middle, and half its size
uniform vec2 uPanes;                 // how long a pane of each is
uniform vec4 uRim;                   // how much of each side of an opening the sun does not come past: left, right, far, near
uniform vec4 uBars;                  // what the bar down its middle keeps from it, from and to, and what each bar across does
uniform vec2 uHigh;                  // how high the roof's glass lies, and the ceiling
uniform float uFrame, uRest, uDot, uHaze, uUsual;  // uUsual: the light the works hang in
uniform ivec2 uMany;                 // how many works uHung tells of, and after them how many lit strips
uniform vec3 uEye;
const float PI = 3.14159265;
const float FAR = 1e6;

uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
vec2 chance(uvec2 p) { uint a = pcg(p.x + pcg(p.y)); uint b = pcg(a); return vec2(a, b) / 4294967296.0; }
float speck(vec3 p) { uvec3 q = uvec3(ivec3(floor(p)) + 20000); return float(pcg(q.x + pcg(q.y + pcg(q.z)))) / 4294967296.0; }
float noise(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(speck(i), speck(i + vec3(1, 0, 0)), f.x), mix(speck(i + vec3(0, 1, 0)), speck(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(speck(i + vec3(0, 0, 1)), speck(i + vec3(1, 0, 1)), f.x), mix(speck(i + vec3(0, 1, 1)), speck(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float remap(float v, float a, float b, float c, float d) { return mix(c, d, clamp((v - a) / (b - a), 0.0, 1.0)); }
${RAYS}${STRAIGHT}
struct Face { vec3 tone; float rough; float f0; vec3 n; };
${FLOOR}${PAINT}${WOOD}
// What a surface is made of, at a place on it. at: the place in its own pattern. wide: how much of it one look covers, in metres. near: it is
// looked at, not met by a ray, so its pictures are read by how they lie on the screen.
Face surface(int stuff, vec3 p, vec3 n, vec2 at, float wide, bool near) {
  Face s = Face(uTone[stuff].rgb, uTone[stuff].a, uFine[stuff].x, n);
  if (stuff == ${id("floor")}) floorFace(s, stuff, p, n, wide, near);
  else if (stuff == ${id("wall")} || stuff == ${id("ceiling")}) paintFace(s, stuff, p, n, wide, near);
  else if (stuff == ${id("frame")}) frameFace(s, stuff, at, wide, near);
  else if (stuff == ${id("plate")}) plateFace(s, n, at, wide);
  else if (stuff == ${id("slat")}) slatFace(s, at, wide, near);
  else if (stuff == ${id("seat")}) seatFace(s, at, wide, near);
  else if (stuff == ${id("lacquer")}) lacquerFace(s, p, n, near);
  return s;
}
${SKY}
vec3 fresnel(float f0, float c) { return vec3(f0 + (1.0 - f0) * pow(clamp(1.0 - c, 0.0, 1.0), 5.0)); }
// The little mirror a ray meets on a rough surface: chosen as often as it is seen (GGX, visible normals).
vec3 facet(vec3 v, vec3 n, float rough, vec2 r, out float weight) {
  weight = 1.0;
  if (rough < 0.002) return n;
  float a = rough * rough;
  vec3 t = normalize(abs(n.y) < 0.9 ? cross(vec3(0, 1, 0), n) : cross(vec3(1, 0, 0), n)), b = cross(n, t);
  vec3 w = vec3(dot(v, t), dot(v, b), max(dot(v, n), 1e-4)), h = normalize(vec3(a * w.xy, w.z));
  float l2 = dot(h.xy, h.xy);
  vec3 T1 = l2 > 0.0 ? vec3(-h.y, h.x, 0.0) / sqrt(l2) : vec3(1, 0, 0), T2 = cross(h, T1);
  float q = sqrt(r.x), f = 2.0 * PI * r.y, t1 = q * cos(f), t2 = q * sin(f), s = 0.5 * (1.0 + h.z);
  t2 = (1.0 - s) * sqrt(1.0 - t1 * t1) + s * t2;
  vec3 nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - t1 * t1 - t2 * t2)) * h;
  nh = normalize(vec3(a * nh.xy, max(0.0, nh.z)));
  vec3 L = reflect(-w, nh);
  float c = max(L.z, 0.0), a2 = a * a;
  weight = c <= 0.0 ? 0.0 : 2.0 * c / (c + sqrt(a2 + (1.0 - a2) * c * c));
  return normalize(nh.x * t + nh.y * b + nh.z * n);
}
${LAMPS}${MIRROR}${PRESSED}`;

export const PHOTO_VERTEX = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec2 at;
in vec2 light;
in vec3 disc;
in float info;
in vec4 near;
in vec2 size;
uniform mat4 projectionMatrix, viewMatrix;
centroid out vec3 vPlace;
out vec3 vNormal;
centroid out vec2 vAt;
centroid out vec2 vLight;
out vec2 vDisc;
flat out float vHole;
flat out int vStuff;
flat out vec4 vNear;
flat out vec2 vSize;
invariant gl_Position;
void main() {
  vPlace = position;
  vNormal = normal;
  vAt = at;
  vLight = light;
  vDisc = disc.xy;
  vHole = disc.z;
  vStuff = int(mod(info, 64.0) + 0.5);
  vNear = near;
  vSize = size;
  gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
}`;

/** How near everything is, before any of it is painted. */
export const NEAR_FRAGMENT = /* glsl */ `
precision highp float;
in vec2 vDisc;
flat in float vHole;
out vec4 outColor;
void main() {
  if (vHole >= 0.0) { float r = length(vDisc); if (r > 1.0 || r < vHole) discard; }
  outColor = vec4(1.0);
}`;

export const PHOTO_FRAGMENT = /* glsl */ `
${PHOTO_COMMON}
${CURVE}
centroid in vec3 vPlace;
in vec3 vNormal;
centroid in vec2 vAt;
centroid in vec2 vLight;
in vec2 vDisc;
flat in float vHole;
flat in int vStuff;
flat in vec4 vNear;
flat in vec2 vSize;
out vec4 outColor;
#ifdef WORK
uniform int uWork;                   // its place in the plan
uniform sampler2D uPicture;          // the work
uniform vec4 uCell;                  // where this work's plaque is on it
uniform vec2 uHalf;                  // half the work's size on the wall, its frame included
uniform vec3 uFacing;                // the way it faces
uniform float uBar, uGlassy, uWood;
uniform vec4 uSides;                 // a canvas's sides: their colour, and whether they have one
#else
uniform sampler2D uSlats;            // where the light of the passage's slats lies (rays.ts, farSlats)
uniform vec4 uLining;                // the first slat's middle, half the passage's width, its height, and how many slats there are
const float SLAT_WIDE = ${SLAT.wide.toFixed(4)}, SLAT_GAP = ${SLAT.gap.toFixed(4)}, SLAT_DEEP = ${SLAT.deep.toFixed(4)}, SLAT_NEXT = SLAT_WIDE + SLAT_GAP;
// The passage's slats where several of them meet in one dot: what they come to together, or rings would run over them as the visitor walks.
// How much of that is seen is returned; way: how the lining they make faces. L: the light on it.
float together(vec3 p, vec3 V, float wide, out vec3 sum, out vec3 L, out vec3 way) {
  bool over = p.y > uLining.z - 0.0005;
  way = over ? vec3(0.0, -1.0, 0.0) : vec3(p.x > 0.0 ? -1.0 : 1.0, 0.0, 0.0);
  float slant = abs(V.z) / max(dot(V, way), 0.02), slats = wide * sqrt(1.0 + slant * slant) / SLAT_NEXT;
  float much = uRest > 0.5 ? smoothstep(0.6, 1.0, slats) : smoothstep(0.34, 0.52, slats);
  if (much <= 0.0) return 0.0;
  int k = clamp(int(floor((p.z - uLining.x) / SLAT_NEXT + 0.5)), 0, int(uLining.w) - 1), side = over ? 6 : p.x > 0.0 ? 3 : 0;
  float along = over ? 0.5 + 0.5 * p.x / uLining.y : p.y / uLining.z;
  vec4 front = texelFetch(uSlats, ivec2(k, side), 0), flank = texelFetch(uSlats, ivec2(k, side + (V.z > 0.0 ? 2 : 1)), 0);
  L = textureLod(uLight, front.xy + front.zw * along, 0.0).rgb;
  // The further round it is seen, the more of the slats' flanks and the less of the cloth between them.
  vec3 beside = textureLod(uLight, flank.xy + flank.zw * along, 0.0).rgb;
  sum = uTone[${id("slat")}].rgb * textureLod(uOak, vec2(0.5), 12.0).rgb * (SLAT_WIDE * L + min(SLAT_DEEP * slant, SLAT_GAP) * beside) / SLAT_NEXT;
  return much;
}
#endif

void main() {
  if (vHole >= 0.0) { float r = length(vDisc); if (r > 1.0 || r < vHole) discard; }
  vec3 V = normalize(uEye - vPlace), N = normalize(vNormal);
  float far = distance(uEye, vPlace), wide = far * uDot;
  if (shines(vStuff)) { outColor = vec4(pressed(lampSeen(vStuff, -V, N)), 1.0); return; }
  bool pane = vStuff == ${id("pane")};
  int glass = mirrorOf(vStuff, vPlace, N);
  Face s = Face(vec3(0.0), 0.0, 0.0, N);
  Plate plate = Plate(N, vec3(0.0), 0.0);
  if (glass < 0) s = surface(vStuff, vPlace, N, vAt, wide, true);
  else {
    // A mirror: what is seen of it itself is the dust on it.
    plate = plateOf(glass, vPlace, N, dot(V, N), max(fwidth(vPlace.xz), vec2(wide)), true);
    s.n = plate.n;
    s.tone = vec3(plate.dust);
  }
  vec2 shift = chance(uvec2(gl_FragCoord.xy)), turn = fract(shift.yx + mod(uFrame + 1.0, 4096.0) * vec2(0.7548776662, 0.5698402910));
  vec3 L = pane ? vec3(0.0) : textureLod(uLight, vLight, 0.0).rgb;
  vec3 sum;
  float gloss = 1.0;  // how much of what it mirrors is seen
  bool afar = false;
  int own = -1;
#ifdef WORK
  bool picture = vStuff == ${id("work")} || vStuff == ${id("side")};
  if (picture || vStuff == ${id("frame")} || vStuff == ${id("mount")}) own = uWork;
  if (vStuff == ${id("frame")}) {
    // The edges of a bar are taken off a little: there it turns from the way its face looks to the way its side does.
    vec2 in_ = uHalf - abs(vAt);
    float out_ = min(in_.x, in_.y), edge_ = min(out_, uBar - out_), reach = max(0.0009, wide);
    if (dot(N, uFacing) > 0.9 && out_ < uBar) {
      vec3 X = vec3(uFacing.z, 0.0, -uFacing.x), aside = in_.x < in_.y ? X * sign(vAt.x) : vec3(0.0, sign(vAt.y), 0.0);
      if (out_ > 0.5 * uBar) aside = -aside;
      s.n = normalize(s.n + aside * 1.1 * (1.0 - smoothstep(0.0, reach, edge_)) * min(1.0, 0.0011 / reach));
    }
  }
  if (vStuff == ${id("work")} && uGlassy < 0.5) {
    // A canvas: cloth on a stretcher is never quite flat, and seen close by it shows its threads, over one and under the next.
    vec3 X = vec3(uFacing.z, 0.0, -uFacing.x);
    vec2 q = (vAt - 0.5) * 2.0 * uHalf, lean = 0.05 * (texture(uPlaster, q / 2.3 + 0.17 * float(uWork)).rg - 0.5);
    vec2 thread = q / 0.00085, over = fract(thread) - 0.5;
    float near = 1.0 - smoothstep(0.00028, 0.0006, wide);
    if (near > 0.0) lean += near * (mod(floor(thread.x) + floor(thread.y), 2.0) < 0.5 ? vec2(0.55, 0.2) : vec2(0.2, 0.55)) * over;
    s.n = normalize(s.n + X * lean.x + vec3(0.0, lean.y, 0.0));
  }
#else
  if (vStuff == ${id("seat")} || vStuff == ${id("steel")} || vStuff == ${id("plate")} && vHole < 0.0) {
    // So are those of a bench and of what is screwed to a wall.
    vec2 in_ = (1.0 - abs(vDisc)) * 0.5 * vSize;
    float round_ = vStuff == ${id("seat")} ? 0.0028 : 0.0014, reach = max(round_, wide);
    vec3 U = normalize(cross(abs(N.y) > 0.5 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0), N)), W = cross(N, U);
    // Which of the two the piece's first edge runs along is told by how its place changes over the screen.
    vec3 along = normalize(dFdx(vPlace) * dFdx(vDisc.x) + dFdy(vPlace) * dFdy(vDisc.x) + 1e-9 * U);
    bool first = abs(dot(along, U)) > abs(dot(along, W));
    vec3 a = first ? U * sign(dot(along, U)) : W * sign(dot(along, W)), b = cross(N, a);
    b *= sign(dot(b, dFdx(vPlace) * dFdx(vDisc.y) + dFdy(vPlace) * dFdy(vDisc.y)) + 1e-12);
    vec2 off = (1.0 - smoothstep(vec2(0.0), vec2(reach), in_)) * step(vec2(0.02), vSize) * min(1.0, 1.2 * round_ / reach);
    s.n = normalize(s.n + a * sign(vDisc.x) * off.x + b * sign(vDisc.y) * off.y);
  }
#endif
  float sunny = 0.0;
  if (!pane) {
    sunny = sunAt(vPlace, s.n, wide, turn);
    L += uSunLit * (sunny + uMirror[0].rgb * sunBack(vPlace, s.n, wide, turn));
    if (live(vStuff)) L += spotsAt(vPlace, s.n, vNear, own, wide);
  }
#ifdef WORK
  if (picture) {
    vec3 mine = vStuff == ${id("side")} && uSides.a > 0.5 ? uSides.rgb : texture(uPicture, clamp(vAt, 0.0, 1.0)).rgb;
    sum = ownColour(mine, L);
    s.rough = uGlassy > 0.5 ? 0.0 : 0.55;
    s.f0 = uGlassy > 0.5 ? 0.011 : 0.03;
  } else {
    if (vStuff == ${id("card")}) s.tone = 0.9 * texture(uCard, uCell.xy + vAt * uCell.zw).rgb;
    if (vStuff == ${id("frame")}) {
      // The grain runs along each bar, and where two bars meet on the mitre there is a hairline.
      vec2 in_ = uHalf - abs(vAt);
      bool lying = in_.y < in_.x;
      if (uWood > 0.5) {
        s.tone *= texture(uOak, (lying ? vAt.yx : vAt.xy) / 1.1 + vec2(uCell.x + (lying ? 0.37 : 0.0), 0.0)).rgb;
      }
      float mitre = abs(in_.x - in_.y) * 0.7071;
      if (dot(N, uFacing) > 0.9 && max(in_.x, in_.y) < uBar) s.tone *= 1.0 - 0.6 * (1.0 - smoothstep(0.0, max(0.0005, wide), mitre)) * min(1.0, 0.0006 / max(wide, 0.0006));
    }
    sum = s.tone * L;
  }
#else
  sum = pane ? skyAt(-V) : s.tone * L;
  bool cloth = vStuff == ${id("felt")};
  if (cloth || vStuff == ${id("slat")}) {
    vec3 whole, light, way;
    float much = together(vPlace, V, wide, whole, light, way);
    if (much > 0.0) {
      sum = mix(sum, whole, much);
      // The cloth takes its part in what the slats mirror too, or each dot of it would show.
      gloss = (cloth ? much : 1.0) * mix(1.0, SLAT_WIDE / SLAT_NEXT, cloth ? 1.0 : much);
      if (cloth || much > 0.5) { s.n = way; s.rough = uTone[${id("slat")}].a; s.f0 = uFine[${id("slat")}].x; L = light; }
      afar = true;
    }
  }
  if (pane) {
    // Seen from a lit room at night, the glass in the roof is a mirror: two panes of it, each with two sides.
    s.f0 = 0.13;
    s.rough = 0.0;
    s.n = N;
  }
#endif
  bool plaster = vStuff == ${id("wall")} || vStuff == ${id("ceiling")};
  // Matt paint mirrors so little, and so blurred, that it waits until the visitor stands still.
  bool shiny = afar || glass >= 0 || vStuff != ${id("gap")} && vStuff != ${id("felt")} && vStuff != ${id("card")} && vStuff != ${id("back")} && vStuff != ${id("mount")} && vStuff != ${id("slot")} && (!plaster || uRest > 0.5 || s.rough < 0.35) && (!pane || uSkyLit.g < 0.2 * uUsual);
  if (shiny && dot(V, s.n) > 0.0) {
    vec3 p = vPlace, v = V, n = s.n, through = vec3(gloss);
    float rough = s.rough, f0 = s.f0, soft = s.rough, reach = 0.0;
    bool clear = true;  // nothing but mirrors so far: what is seen in them is looked at as closely as what is seen without
    int past_ = 0;      // how many of them
    vec3 around = 0.62 * min(L, vec3(uUsual));
    // The sun itself in a surface it falls on.
    if (sunny > 0.0 && rough > 0.06) sum += through * uSunLit * min(PI * sunny / max(dot(n, uSunWay), 0.05) * sheen(v, uSunWay, n, rough * rough, f0), 20.0);
    for (int k = 0; k < ${BOUNCES.mirror}; k++) {
      if (k >= uBounces) {
        // Two mirrors that face each other: what the last of them would show is much as all the room is.
        if (glass >= 0) sum += through * around;
        break;
      }
      vec3 h = n, d;
      if (glass >= 0) {
        d = reflect(-v, n);
        if (dot(d, glass == 0 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, -1.0, 0.0)) <= 0.0) break;
        through *= plate.leaves;
        past_++;
      } else {
        clear = clear && k == past_;
        vec2 r = fract(shift + mod(uFrame + 1.0, 4096.0) * vec2(0.6287067210, 0.5385972572) + float(k) * vec2(0.31, 0.67));
        if (k < past_ + 2 && k < 4 && rough > 0.06 && rough < 0.46) sum += through * gleam(p, v, n, rough, f0, fract(r.yx + 0.29));
        float w = 1.0;
        if (uRest > 0.5) h = facet(v, n, rough, r, w);
        d = reflect(-v, h);
        if (dot(d, n) <= 0.0) break;
        through *= fresnel(f0, max(dot(v, h), 0.0)) * w;
        if (uRest < 0.5) through *= mix(1.0, 0.75, rough);
      }
      if (max(through.x, max(through.y, through.z)) < 0.002) break;
      bool mirrored = clear && glass >= 0;  // seen in mirrors alone
      Met met;
      vec3 from = p + n * 0.0006;
      if (!meets(from, d, 60.0, false, met)) break;
      vec3 q = from + d * met.far;
      int stuff = int(mod(met.info, 64.0) + 0.5), work = int(floor(met.info / 64.0)) - 1;
      reach += met.far;
      vec3 rad;
      // What is very bright in a dull mirror is a haze: each ray that finds it is held back, or it would stay as sparkle. So is a lamp seen in a mirror seen in a mirror.
      float most = uUsual * mix(k == 0 || mirrored ? 60.0 : 6.0, 2.0, smoothstep(0.02, 0.3, soft));
      // On the move there is one straight ray: a dull surface's mirror picture is let go the further away what it shows is, towards the light around.
      float lost = uRest < 0.5 && soft > 0.05 ? 1.0 - exp(-reach * soft * 7.0) : 0.0;
      vec3 fn = normalize(met.n);
      if (stuff == ${id("pane")}) {
        sum += through * mix(min(skyAt(d), vec3(most)), around, lost);
        // At night the glass in the roof mirrors the room in turn.
        if (!mirrored || uSkyLit.g >= 0.2 * uUsual) break;
        p = q; v = -d; n = dot(fn, d) > 0.0 ? -fn : fn; rough = 0.0; f0 = 0.13; glass = -1;
        continue;
      }
      if (dot(fn, d) > 0.0) fn = -fn;
      if (shines(stuff)) { sum += through * mix(min(lampSeen(stuff, d, fn), vec3(most)), around, glass >= 0 ? 0.0 : max(lost, reckoned(rough, met.far))); break; }
      vec4 at = pieceDot(met.piece, 3), lit = pieceDot(met.piece, 4);
      float cone = wide + (mirrored ? reach * uDot : 0.0) + (uRest > 0.5 ? 0.0 : met.far * rough * rough * 1.6);
      vec2 on = at.xy + at.zw * met.st;
      vec3 light = textureLod(uLight, lit.xy + lit.zw * met.st, 0.0).rgb + uSunLit * (sunAt(q, fn, cone, fract(turn + 0.37)) + uMirror[0].rgb * sunBack(q, fn, cone, fract(turn + 0.37)));
      int next = mirrorOf(stuff, q, fn);
      if (next >= 0) {
        // Another mirror, or this one again by way of something else.
        glass = next;
        plate = plateOf(glass, q, fn, -dot(fn, d), vec2(cone / max(-dot(fn, d), 0.05)), false);
        sum += through * mix(min(plate.dust * light, vec3(most)), around, lost);
        through *= 1.0 - lost;
        p = q; v = -d; n = plate.n;
        continue;
      }
      Face o = surface(stuff, q, fn, on, cone, false);
      if (stuff == ${id("work")}) {
        o.tone = textureLod(uSmall, vec3(on, float(work)), max(log2(max(cone / 0.9 * float(textureSize(uSmall, 0).x), 1e-4)) - (mirrored ? 0.5 : 0.0), 0.0)).rgb;
      }
      if (mirrored && stuff == ${id("card")} && at.z > 0.5) {
        // Its lettering, the wrong way round as in any mirror.
        vec2 cell = texelFetch(uHung, ivec2(6, work), 0).zw;
        o.tone = 0.9 * textureLod(uCard, cell + on * uCardWide, max(log2(max(cone / ${PLAQUE.wide.toFixed(3)} * uCardWide.x * float(textureSize(uCard, 0).x), 1e-4)) - 0.5, 0.0)).rgb;
      }
      if (live(stuff)) light += spotsAt(q, fn, pieceDot(met.piece, 5), stuff == ${id("card")} || stuff == ${id("plate")} ? -1 : work, cone);
      // A work keeps its own colours in a mirror, too.
      rad = mirrored && stuff == ${id("work")} ? ownColour(o.tone, light) : o.tone * light;
#ifndef WORK
      if (mirrored && (stuff == ${id("slat")} || stuff == ${id("felt")})) {
        vec3 whole, theirs, way;
        float much = together(q, -d, cone, whole, theirs, way);
        if (much > 0.0) rad = mix(rad, whole, much);
      }
#endif
      sum += through * mix(min(rad, vec3(most)), around, lost);
      through *= 1.0 - lost;  // the light around stands for all that would follow, too
      bool dull = stuff == ${id("wall")} || stuff == ${id("ceiling")} || stuff == ${id("seat")} || stuff == ${id("slat")} || stuff == ${id("plate")};
      if (o.f0 < 0.001 || dull && !(mirrored && o.rough < (uRest > 0.5 ? 0.5 : 0.35))) break;
      p = q; v = -d; n = fn; rough = o.rough; soft = max(soft, rough); f0 = o.f0; glass = -1;
    }
  }
  outColor = vec4(pressed(min(sum, vec3(200.0))), 1.0);
}`;

/** Stickers and lettering: flat on a wall, in the light that wall has behind them. */
export const LETTERS_VERTEX = /* glsl */ `
in vec3 position;
in vec2 uv;
#ifdef MANY
in mat4 instanceMatrix;
#endif
uniform mat4 projectionMatrix, viewMatrix, modelMatrix;
uniform int uIn;                     // the mirror they are seen in: 0 the floor, 1 the ceiling; -1 for the letters themselves
uniform vec2 uHigh;
uniform vec3 uEye;
centroid out vec3 vPlace;
out vec2 vUv;
flat out vec3 vWay;
void main() {
  mat4 m = modelMatrix;
#ifdef MANY
  m = m * instanceMatrix;
#endif
  vec4 p = m * vec4(position, 1.0);
  vPlace = p.xyz;
  vUv = uv;
  vWay = normalize(mat3(m) * vec3(0.0, 0.0, 1.0));
  if (uIn >= 0) p.y = 2.0 * (uIn == 0 ? 0.0 : uHigh.y) - p.y;
  gl_Position = projectionMatrix * viewMatrix * p;
  if (uIn >= 0) {
    // Seen as far beyond the mirror as they hang before it, but drawn as near as the mirror itself lies there, or it would hide them.
    float high = uIn == 0 ? 0.0 : uHigh.y;
    vec4 on = projectionMatrix * viewMatrix * vec4(mix(uEye, p.xyz, (high - uEye.y) / (p.y - uEye.y)), 1.0);
    gl_Position.z = (on.z / on.w - 4e-5) * gl_Position.w;
  }
}`;
export const LETTERS_FRAGMENT = /* glsl */ `
${PHOTO_COMMON}
centroid in vec3 vPlace;
in vec2 vUv;
flat in vec3 vWay;
out vec4 outColor;
uniform sampler2D uMap;
uniform vec3 uTint;
uniform int uIn;
void main() {
  vec4 own = texture(uMap, vUv);
  if (own.a < 0.004) discard;
  Met met;
  vec3 L = vec3(0.6 * uUsual), leaves = vec3(1.0);
  float wide = distance(uEye, vPlace) * uDot;
  if (uIn >= 0) {
    // In a mirror: from where it is met, the way on to the wall has to be free.
    float high = uIn == 0 ? 0.0 : uHigh.y, down = abs(uEye.y - high) + abs(vPlace.y - high);
    vec3 on = mix(uEye, vec3(vPlace.x, 2.0 * high - vPlace.y, vPlace.z), abs(uEye.y - high) / down), n = vec3(0.0, uIn == 0 ? 1.0 : -1.0, 0.0), d = vPlace - on;
    float far = length(d), c = dot(d, n) / far;
    if (meets(on + n * 0.0006, d / far, far - 0.01, true, met)) discard;
    wide = (distance(uEye, on) + far) * uDot;
    leaves = plateOf(uIn, on, n, c, max(fwidth(on.xz), vec2(wide)), true).leaves;
  }
  if (meets(vPlace + vWay * 0.004, -vWay, 0.06, false, met)) {
    vec4 lit = pieceDot(met.piece, 4);
    L = textureLod(uLight, lit.xy + lit.zw * met.st, 0.0).rgb + spotsAt(vPlace, vWay, pieceDot(met.piece, 5), -1, wide);
  }
  L += uSunLit * sunAt(vPlace, vWay, wide, vec2(0.0));
  outColor = vec4(pressed(own.rgb * uTint * L * leaves), own.a);
}`;
