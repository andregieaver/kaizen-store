// The shaders of the photoreal look (D1080). A place in the room is lit by what the tracer wrote down for it (`light-map.ts`), by what comes
// to it straight from the sun and the spots, reckoned here so that their shadows are as sharp as in a room, and a shiny one also by what a
// ray from it meets: the ray goes through the same room (`rays.ts`), so every mirror shows what is really there. At rest the rays spread as
// the surface's roughness has them and the pictures add up; on the move there is one straight ray.
//
// The parts lie in `glsl/`: the rays, the straight light, what each surface is made of, the sky, the lamps, and the camera.

import { FRAME_AT, PROFILE } from "./glass-pieces";
import { benchFragment } from "./glsl/bench";
import { oakFragment } from "./glsl/bench-oak";
import { DICE } from "./glsl/dice";
import { DOOR } from "./glsl/door";
import { DULL } from "./glsl/dull";
import { FALLS_FRAGMENT as FALLING, FELL } from "./glsl/falls";
import { FLOOR } from "./glsl/floor";
import { CURVE, PRESSED } from "./glsl/film";
import { HEADS_FACE, LAMPS, POLISHED } from "./glsl/lamps";
import { MIRROR, PLATES_LIE } from "./glsl/mirror";
import { PAINT, RELIEF_STUFFS } from "./glsl/paint";
import { NOTED, OVER, PANED, PAST, READS, VARNISHED, WRITES } from "./glsl/noted";
import { PASSAGE } from "./glsl/passage";
import { RAYS } from "./glsl/rays";
import { BLURS, ROUND_FRAGMENT as ROUNDED, ROUND_SEEN, SKYWARD } from "./glsl/round";
import { ASKEW, SKY } from "./glsl/sky";
import { STRAIGHT } from "./glsl/straight";
import { CLOTH, FRAME, SASH, WINDOWS } from "./glsl/windows";
import { OWN_FRAME } from "./glsl/frames";
import { LID, WOOD } from "./glsl/wood";
import { f, id, is } from "./glsl/words";
import { AT_BACK, BESIDE, DULLED, GLAZED, WORKS } from "./glsl/works";
import { STICKER, WINDOW } from "./options";
import { LAID } from "./photo-look";
import { BACKING, BRIGHT, LEVER, SLAT, STUFFS } from "./solid";

export { BENCH_VERTEX } from "./glsl/bench";
export { OAK_VERTEX } from "./glsl/bench-oak";
export { GATHER_FRAGMENT, SPREAD_FRAGMENT } from "./glsl/dull";
export { FALLS_VERTEX } from "./glsl/falls";
export { AVERAGE_FRAGMENT, FILM_FRAGMENT, FLAT_VERTEX, HALF_FRAGMENT, MIX_FRAGMENT, MIX_VERTEX, WIDER_FRAGMENT } from "./glsl/film";
export { FLANK_FRAGMENT, FLANK_VERTEX } from "./glsl/flanks";
export { EDGE_FRAGMENT, EDGE_VERTEX, GLARE_FRAGMENT, GLARE_VERTEX } from "./glsl/glare";
export { PLASTER_FRAGMENT } from "./glsl/plaster";
export { SIGN_FRAGMENT } from "./glsl/sign";
export { LETS_FRAGMENT, LETS_SIDE, PATCH, PATCH_FRAGMENT } from "./glsl/patch";
export { CLOUD_RIM, CLOUDS_FRAGMENT, SKY_SIDE } from "./glsl/sky";
export { WORN_FRAGMENT, WORN_VERTEX } from "./glsl/worn";
export const ROUND_FRAGMENT = ROUNDED(PRESSED, STUFFS.length);

export const PHOTO_COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
uniform sampler2D uPieces, uLight, uFalls, uFloor, uOak, uSkyLow, uPlaster;
// uPieces: all that is told in numbers (rays.ts, numbersOf). First a column for each lamp and the work it lights: so texelFetch(uPieces, ivec2(i, 0), 0) is where lamp i hangs.
// uFalls: what falls straight on everything, from the spots and from the sun (falls.ts).
uniform sampler2DArray uSmall;       // the works, small, for what mirrors them
uniform sampler2D uCard;             // the sheet all the plaques are on
uniform float uCardFine;             // how many of its dots go to a metre of a plaque, for what mirrors them: a little fewer, or it would swarm
uniform mat4 uThrown;                // what is made of the four numbers a place has on that sheet: its light; and of the fourth, how much of the sun's comes there, what floor and walls throw about
                                     // of a sun that is out, beyond what the sheet has of it at all times (photo-look.ts, thrownMore)
vec3 lightAt(vec2 at) { return (uThrown * textureLod(uLight, at, 0.0)).rgb; }
uniform vec4 uTone[${STUFFS.length}];  // each stuff's colour, and how rough it is
uniform vec2 uFine[${STUFFS.length}];  // how much of light it mirrors seen straight on, and its grain
uniform vec3 uStripLit[2], uLensLit, uSkyLit, uAfter;
uniform vec3 uSunLit, uSunWay;       // the sun's light on what faces it, and the way to it
uniform vec4 uRoof[2];               // the opening in each room's ceiling: its middle, and half its size
uniform vec2 uPanes;                 // how long a pane of each is
uniform vec4 uRim;                   // how much of each side of an opening the sun does not come past: left, right, far, near
uniform vec4 uBars;                  // what the bar down its middle keeps from it, from and to, and what each bar across does
uniform vec3 uGlazed;                // half as wide as the rubber under a bar, how far in the frame's reaches, and how many panes lie side by side
uniform vec4 uAloft, uRails;         // the paint of the bars and of what hangs under the ceiling, beside plain black metal; how much more light the bars' upper edge has, and the track's lips
uniform vec2 uHigh;                  // how high the roof's glass lies, and the ceiling
uniform vec4 uWalls[2];              // each room's walls: left, right, far, near
uniform bool uFitted;                // whether anything is let into the ceiling and the floor: not where the owner wants no details of a real building
// Whether this is one of the pictures at rest or the walk's. Each has programs of its own: what only the other needs is left out before they are made.
#ifdef STILL
const float uRest = 1.0, uMirrored = 1.0;
uniform vec2 uPart;                  // it is drawn a part at a time (noted.ts): the first dot of this one
#define AT_DOT (gl_FragCoord.xy + uPart)
#else
const float uRest = 0.0;
#define AT_DOT gl_FragCoord.xy
uniform float uMirrored;             // how much of what a surface mirrors is seen in it, over the light around: the programs that look for it come later, and it comes in softly
#endif
#if defined(MIRRORS) && (defined(DULL) || defined(GLOSS) && !defined(STILL))
#define BEADS                        // on a walk it shows a mirror ceiling, and in that the strips on the ledge (mirror.ts)
#endif
// A room is drawn by several programs, each for some of what it is made of (photo-kinds.ts). What only the others draw is ruled out here, and with it all that hangs on it falls away
// before a program is made. MATT: no ray goes on from what it draws. On a walk that is most of a room, since what a dull thing mirrors is blurred to the light around it; and such a
// program is made in a tenth of the time that one takes which follows rays.
#if defined(MATT) || defined(NOTES)
const bool SENDS = false;
#else
const bool SENDS = true;
#endif
#ifndef LAID
#define LAID 0
#endif
#if defined(WALLS)
const bool PAINTED = true, UNDER = false, HOLLOW = false, THING = false, GLOSSY = false, SILVERY = false, HUNG = false;
#elif defined(GROUND) || defined(DULL)
const bool PAINTED = false, UNDER = true, HOLLOW = false, THING = false, GLOSSY = false, SILVERY = LAID == ${LAID.indexOf("mirror")}, HUNG = false;
#elif defined(THINGS)
// Lacquer and glass are drawn as things among others until the program that shows the room in them is there.
const bool PAINTED = false, UNDER = false, HOLLOW = false, THING = true, GLOSSY = true, SILVERY = false, HUNG = false;
#elif defined(GLOSS)
const bool PAINTED = false, UNDER = false, HOLLOW = false, THING = false, GLOSSY = true, SILVERY = true, HUNG = false;
#elif defined(WORK)
const bool PAINTED = false, UNDER = false, HOLLOW = false, THING = false, GLOSSY = false, SILVERY = false, HUNG = true;
#else
// At rest: all but the walls and the works, which have programs of their own.
const bool PAINTED = false, UNDER = true, HOLLOW = true, THING = true, GLOSSY = true, SILVERY = true, HUNG = false;
#endif
const bool VEILED = PAINTED || SILVERY || HUNG;  // whether it draws what the lamps lay a soft veil over (spotsAt)
uniform float uFrame, uDot, uHaze, uUsual, uHeld;  // uUsual: the light that comes out as a well lit white wall, which is what the works hang in, or less among dark walls; uHeld: how much of it counts on them (cameraFor)
uniform bool uThrift;                // the device is slow even with the fewest dots: no mirror in a mirror on the move, and one lamp looked for
uniform ivec2 uMany;                 // how many lamps uPieces tells of, the works beside them, and after them how many lit strips
uniform vec3 uEye;
const float PI = 3.14159265;
const float FAR = 1e6;

#ifdef FOLLOWS
// It draws no piece itself: it only asks what a ray has met, and that is told how wide its look is. How a value differs from dot to dot says nothing there, and a program that has to know it is
// drawn four dots at a time in step: on a computer without a graphics card each picture took four times as long.
#define texture(map, at) textureLod(map, at, 0.0)
#define dFdx(name) 0.0 * name
#define dFdy(name) 0.0 * name
#endif
uint pcg(uint v) { uint s = v * 747796405u + 2891336453u; uint w = ((s >> ((s >> 28u) + 4u)) ^ s) * 277803737u; return (w >> 22u) ^ w; }
// Two numbers from 0 to 1 for the rays: each dot its own.
vec2 chance(uvec2 p) { uint a = pcg(p.x + pcg(p.y)); uint b = pcg(a); return vec2(a, b) / 4294967296.0; }
${DICE}float remap(float v, float a, float b, float c, float d) { return mix(c, d, clamp((v - a) / (b - a), 0.0, 1.0)); }
${RAYS}${WINDOWS}${DOOR}${STRAIGHT}${FELL}
struct Face { vec3 tone; float rough; float f0; vec3 n; };
// How much more a wall throws back of the sun than its colour says: so much light bleaches a strong colour in any camera, and dark green in the sun is a pale green, not a bright one.
vec3 bleach(vec3 tone) { return 0.4 * (dot(tone, vec3(1.0 / 3.0)) - tone); }
${FLOOR}${PAINT}${ROUND_SEEN}${WOOD}${HEADS_FACE}${CLOTH}${FRAME}
// What a surface is by its colour, shine and glass alone.
Face plainFace(int stuff, vec3 n) { return Face(uTone[stuff].rgb, uTone[stuff].a, uFine[stuff].x, n); }
// What a surface is made of, at a place on it. at: the place in its own pattern. wide: how much of it one look covers, in metres. near: it is looked at, not met by a ray, so its
// pictures are read by how they lie on the screen; and it can only be of what this program draws.
#if defined(MATT) || defined(NOTES)
#define MET false
#else
#define MET !near
#endif
Face surface(int stuff, vec3 p, vec3 n, vec2 at, float wide, bool near) {
  Face s = plainFace(stuff, n);
  if ((UNDER || MET) && stuff == ${id("floor")}) floorFace(s, stuff, p, n, wide, near);
  else if ((PAINTED || MET) && (stuff == ${id("wall")} || stuff == ${id("ceiling")})) paintFace(s, stuff, p, n, wide);
  else if (MET && stuff == ${id("frame")}) frameFace(s, stuff, at, wide, near);
  else if ((THING || MET) && stuff == ${id("plate")}) plateFace(s, at, wide);
  else if ((THING || MET) && stuff == ${id("metal")}) {
    // The bars under the roof's glass: by day the light comes from over them, and their edge right under it is the lightest.
    if (p.y > uHigh.y) s.tone *= uAloft.rgb * (1.0 + uAloft.w * exp(30.0 * (p.y - uHigh.x)));
    else metalFace(s, p, n, at, wide);
  }
#ifdef BENCHES
  else if (MET && stuff == ${id("seat")}) seatFace(s, p, n);
  else if (MET && stuff == ${id("steel")} && at.x < ${f(BRIGHT / 2)}) s.tone = vec3(0.32, 0.31, 0.295);
#endif
#ifdef SLATS
  else if ((THING || MET) && stuff == ${id("slat")}) slatFace(s, p, at, wide, near);
#endif
#ifdef LACQUER
  else if ((GLOSSY || MET) && stuff == ${id("lacquer")}) lacquerFace(s, p, n, at, wide, near);
#endif
#ifdef BLINDS
  else if ((THING || MET) && stuff == ${id("blind")}) clothFace(s, n, at);
#endif
  return s;
}
${SKY}${ASKEW}
vec3 fresnel(float f0, float c) { return vec3(f0 + (1.0 - f0) * pow(clamp(1.0 - c, 0.0, 1.0), 5.0)); }
// How many times further than aside the surface a look is on just now strays it up and down.
float upright = 1.0;
// Only a floor does, and what draws none and sends no ray that could find one leaves it out.
const bool STRAYS = WAVY && !HUNG && (UNDER || SENDS);
// The little mirror a ray meets on a rough surface: chosen as often as it is seen (GGX, visible normals).
float throws = 1.0;  // how much of its rays a surface throws at all: 1 is all, and less leaves out those that go far aside, and holds what the others bring
vec3 facet(vec3 v, vec3 n, float rough, vec2 r, out float weight) {
  weight = 1.0;
  if (rough < 0.002) return n;
  vec2 a = rough * rough * vec2(upright, 1.0);
  // The first of the two ways across the surface is the look's own, so along the second it has no share.
  vec3 t = v - dot(v, n) * n;
  float l = length(t);
  t = l > 1e-3 ? t / l : normalize(cross(abs(n.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0), n));
  vec3 b = cross(n, t), w = vec3(dot(v, t), 0.0, max(dot(v, n), 1e-4)), h = normalize(vec3(a.x * w.x, 0.0, w.z)), T1 = vec3(0, 1, 0), T2 = vec3(-h.z, 0.0, h.x);
  // Lacquer and glass throw one ray in a thousand far aside. Where it finds a burnt-out strip it would stay as a white dot, so they throw none.
  float q = sqrt(r.x * min(throws, mix(0.93, 1.0, smoothstep(0.05, 0.1, rough)))), f = 2.0 * PI * r.y, t1 = q * cos(f), t2 = q * sin(f), s = 0.5 * (1.0 + h.z);
  t2 = (1.0 - s) * sqrt(1.0 - t1 * t1) + s * t2;
  vec3 nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - t1 * t1 - t2 * t2)) * h;
  nh = normalize(vec3(a * nh.xy, max(0.0, nh.z)));
  vec3 L = reflect(-w, nh);
  float c = max(L.z, 0.0);
  a *= L.xy;
  weight = c <= 0.0 ? 0.0 : 2.0 * c / (c + sqrt(c * c + dot(a, a)));
  return normalize(nh.x * t + nh.y * b + nh.z * n);
}
${LAMPS}${SKYWARD}${MIRROR}${PRESSED}${PASSAGE}`;
export const FALLS_FRAGMENT = FALLING(PHOTO_COMMON);

export const BENCH_FRAGMENT = benchFragment(PHOTO_COMMON, DULL + NOTED);
export const OAK_FRAGMENT = oakFragment(PHOTO_COMMON, DULL + NOTED);

export const PHOTO_VERTEX = /* glsl */ `
in vec3 position;
in vec3 normal;
in vec2 at;
in vec2 light;
in vec3 disc;
in float info;
in vec4 near;
in vec2 size;
in vec3 beyond;
in vec3 askew;
uniform mat4 projectionMatrix, viewMatrix;
uniform vec3 uEye;
uniform float uDot;
centroid out vec3 vPlace;
out vec3 vSpan;
out vec3 vNormal;
centroid out vec2 vAt;
centroid out vec2 vLight;
out vec2 vDisc;
flat out float vHole;
flat out int vStuff;
flat out int vPiece;
flat out vec4 vNear;
flat out vec2 vSize;
invariant gl_Position;
void main() {
  // Where two pieces meet without sharing their corners each reaches a hair over the other. A card counts corners on a grid, the coarsest in sixteenths of a dot: so the hair is told
  // in dots, or here and there one would find nothing between the two and stay black.
  vPlace = vSpan = position + beyond * ${f(OVER)} * uDot * distance(uEye, position);
  vNormal = normal;
  vAt = at;
  vLight = light;
  vDisc = disc.xy;
  vHole = disc.z;
  vStuff = int(mod(info, 64.0) + 0.5);
  vPiece = int(info / 64.0);
  vNear = near;
  vSize = size;
  // A work is drawn as somebody hung it, and reckoned with where it would hang straight (by-hand.ts).
  gl_Position = projectionMatrix * viewMatrix * vec4(vPlace + askew, 1.0);
}`;

/** How near everything is, before any of it is painted. */
export const NEAR_FRAGMENT = /* glsl */ `
void main() {}`;

/** What no ray looks for the room from, on a walk or at rest: paint, and the satin ceiling of a passage lined with lacquer. They show only how light it is where the look goes. */
const UNSOUGHT = `(${is("wall", "ceiling")} || ${is("lacquer")} && lid)`;

export const PHOTO_FRAGMENT = /* glsl */ `
${PHOTO_COMMON}
${CURVE}
#ifndef FOLLOWS
centroid in vec3 vPlace;
in vec3 vSpan;                       // the same for the middle of a dot, though a piece may cover only a corner of it: how a place changes from dot to dot is told by this one, or it leaps along every edge
in vec3 vNormal;
centroid in vec2 vAt;
centroid in vec2 vLight;
in vec2 vDisc;
flat in float vHole;
flat in int vStuff;
flat in vec4 vNear;
flat in vec2 vSize;
#endif
${DULL}
${NOTED}
#ifdef WORK
uniform int uWork;                   // its place in the plan
uniform sampler2D uPicture;          // the work
uniform vec4 uCell;                  // where this work's plaque is on it
uniform vec2 uHalf, uSheet;          // half the work's size on the wall, its frame included, and half its picture's
uniform vec3 uFacing;                // the way it faces
uniform float uBar, uGlassy, uWood;
uniform vec4 uSides;                 // a canvas's sides: their colour, and whether they have one
uniform float uPainted;              // how far its picture is a painting (pictures.ts)
#ifdef SUITED
${OWN_FRAME}
#endif
${WORKS}
// Where works have frames of their own there is more to a frame than to all the rest of a work: there two programs draw a work, one what lies in its frame and one all else (paintsOf).
#if defined(SHEETS)
const bool BAR = false, SHEET = true;
#elif defined(BARS)
const bool BAR = true, SHEET = false;
#else
const bool BAR = true, SHEET = true;
#endif
#else
${BESIDE}
#endif
#if !defined(WORK) && defined(SLATS)
const float SLAT_WIDE = ${SLAT.wide.toFixed(4)}, SLAT_GAP = ${SLAT.gap.toFixed(4)}, SLAT_DEEP = ${SLAT.deep.toFixed(4)}, SLAT_NEXT = SLAT_WIDE + SLAT_GAP;
// What part one of its dots has in what the slats' faces mirror, as far as they run together (much): the slats' sides and the cloth take as much of it
// as the faces give up, so on the whole it stays the same from near to far.
float partOf(bool face, float much) { return (face ? 1.0 : much) * mix(1.0, SLAT_WIDE / SLAT_NEXT, face ? much : 1.0); }
// The passage's slats where several of them meet in one dot: what they come to together, or rings would run over them as the visitor walks.
// How much of that is seen is returned; way: how the lining they make faces. L: the light on it.
float together(vec3 p, vec3 V, float wide, out vec3 sum, out vec3 L, out vec3 way) {
  int lies = int(p.x > 0.0);
  way = vec3(lies > 0 ? -1.0 : 1.0, 0.0, 0.0);
  float slant = abs(V.z) / max(dot(V, way), 0.02), slats = wide * sqrt(1.0 + slant * slant) / SLAT_NEXT, at = (p.z - uLining.x) / SLAT_NEXT;
  float much = uRest > 0.5 ? smoothstep(0.42, 0.8, slats) : smoothstep(0.34, 0.52, slats);
  // The jambs at both ends are one board each.
  if (much <= 0.0 || abs(at - 0.5 * uLining.w + 0.5) > 0.5 * uLining.w - 1.0) return 0.0;
  float along = alongSlat(p, lies), k = floor(at + 0.5);
  L = slatLit(k, 3 * lies, along);
  // The further round it is seen, the more of the slats' flanks and the less of the cloth between them.
  vec3 beside = slatLit(k, 3 * lies + (V.z > 0.0 ? 2 : 1), along);
  // No slat is quite as light as the next, and by that a lining is known for wood from afar. A dot tells it as far as it does not hold too many of them.
  float low = floor(at), far = upSlat(p, lies);
  vec3 own = mix(oakAfar(low, lies, far), oakAfar(low + 1.0, lies, far), clamp((at - low - 0.5) / slats + 0.5, 0.0, 1.0));
  sum = uTone[${id("slat")}].rgb * mix(textureLod(uOak, vec2(0.5), 12.0).rgb, own, 1.0 / max(slats, 1.0)) * (SLAT_WIDE * L + min(SLAT_DEEP * slant, SLAT_GAP) * beside) / SLAT_NEXT;
  return much;
}
#endif

// What the piece looked at is of. Where that is one stuff alone it is told as a number that never changes, and all else is left out of the program.
#if defined(DULL) || defined(GROUND)
const int OF = ${id("floor")};
#else
#define OF vStuff
#endif

void main() {
#ifdef FOLLOWS
${READS}
#else
  if (APART && !dullFloor(vStuff)) discard;
  vec3 V = normalize(uEye - vPlace), N = normalize(vNormal);
  float far = distance(uEye, vPlace), wide = far * uDot;
  if ((THING || HUNG) && shines(OF)) {
    // A lit strip is burnt out and no more: drawn as bright as it is its edge would be all steps. How much of the dot it fills is told below nothing in the fourth number, for its glow (film.ts).
    // What a dull thing shows of a lamp is reckoned by itself (gleams): in the round picture there is none.
    vec3 lit = uRound ? vec3(0.0) : lampSeen(OF, -V, N);
    lit = held(lit, ${is("strip")} ? 2.0 * uUsual : 1e3);
    if (${is("strip")}) lit *= taped(vAt / vSize - 0.5, wide / vSize.x);
#ifdef NOTES
    note(lit);
#else
    outColor = vec4(pressed(lit), ${is("strip")} && !uRound ? -1.0 : 0.0);
#endif
    return;
  }
  bool window_ = ${is("window")}, pane = window_ || ${is("pane")};
  int silver = -1;
  Plate plate = Plate(N, vec3(0.0), vec3(0.0), 0.0, 0.0);
  vec2 shift = chance(uvec2(AT_DOT)), turn = fract(shift.yx + mod(uFrame + 1.0, 4096.0) * vec2(0.7548776662, 0.5698402910));
  vec3 L = pane ? vec3(0.0) : lightAt(vLight);
  // What is looked at. Of a work its own parts tell what they are made of, below, and the small picture of dull mirrors is of the floor alone.
#if defined(WORK) || defined(DULL)
  Face s = plainFace(OF, N);
#ifdef DULL
  floorFace(s, OF, vPlace, N, wide, true);
#ifdef MIRRORS
  if (SILVERY) { silver = 0; plate = mirrorAt(0, vPlace, V, N, vec2(wide), turn); }
#endif
#endif
#else
  if (SILVERY) silver = mirrorOf(OF, vPlace, N);
  Face s = Face(vec3(0.0), 0.0, 0.0, N);
  if (!SILVERY || silver < 0) {
    s = surface(OF, vPlace, N, vAt, wide, true);
#ifdef MIRRORS
    if (SILVERY && ${is("ceiling")} && uMirror[1].a > 0.5 && N.y < -0.5 && vPlace.y > uHigh.y - 0.002) framed(s, vPlace.xz, N, wide, max(fwidth(vPlace.xz), vec2(wide))); else
#endif
    if (${is("wall", "ceiling")}) paintNear(s, OF, vPlace, N, fwidth(vSpan), wide, vAt.x);
    else if (${is("floor")}) inAngle(s, vPlace.xz, wide);
    else if (${is("plate")}) plateNear(s, vPlace, N, vAt, wide);
#ifdef GARDEN
    else if (${is("metal")} && vAt.x < ${f(FRAME_AT / 2)}) frameNear(s, vPlace, N, vAt.y, (1.0 - abs(vDisc)) * 0.5 * vSize, vSize.x, wide);
#endif
#ifdef BLINDS
    else if (${is("blind")}) clothNear(s, N, vAt, wide);
#endif
#ifdef SLATS
    else if (${is("slat")}) slatNear(s, vPlace, N, vAt, wide, L);
    else if (${is("felt")}) L = feltNear(s, vPlace, wide);
    if (${is("wall")}) beaded(s, vPlace, wide);
#endif
  } else {
    // A mirror: what is seen of it itself is what lies on it.
    plate = mirrorAt(silver, vPlace, V, N, max(fwidth(vPlace.xz), vec2(wide)), turn);
    s.tone = plate.dust;
  }
#endif
#ifdef DULL
  vec3 coat = SILVERY ? plate.leaves : vec3(1.0);
#endif
  vec3 gloss = vec3(1.0);  // how much of what it mirrors is seen
  bool afar = false;
  int own = -1;
  bool glass = false;  // it lies behind a pane of its own
  float outward = 0.0;  // and that so far before it
  bool outer = false;   // the look goes by way of the further of two panes
  float reached = 1.0;  // how much of the lamps' light comes past what stands close before it
#ifdef WORK
  float brightest = 2.0;  // the most a ray may bring to what is dull, in well lit white walls
  bool picture = OF == ${id("work")} || OF == ${id("side")}, framed = OF == ${id("frame")}, mount = OF == ${id("mount")};
  glass = uGlassy > 0.5 && ${GLAZED};
  if (picture || framed || mount) own = uWork;
  // Whether somebody stands before the work, within reach of it: from no further off than a visitor is shown it whole (standpoint). Then it is all theirs, and its colours are those of its file.
  float hand = nearBy(wide);
  vec3 X = vec3(uFacing.z, 0.0, -uFacing.x), mine = vec3(0.0), to = uEye - texelFetch(uPieces, ivec2(uWork, 3), 0).xyz;
  float beheld = smoothstep(2.0, 1.0, length(to) / (0.6 + 3.4 * max(uHalf.x, uHalf.y))) * smoothstep(0.7, 0.92, dot(normalize(to), uFacing));
  if (picture) mine = fileAt(vAt, OF == ${id("side")} ? 2.0 * uHalf : vSize, wide);
  // How high the frame's face stands over what hangs in it, as both are drawn; on which side the room's middle is; and how much of the light that is not told by itself comes from over there.
  float high = max(texelFetch(uPieces, ivec2(uWork, 5), 0).y - texelFetch(uPieces, ivec2(uWork, 4), 0).w - dot(vPlace - uEye + to, uFacing), 0.001),
    side = sign(dot(X, uMiddle[uDoor.x > 0.0 && vPlace.z < uDoor.w ? 1 : 0] - vPlace)), under = uSunLit.g > 0.0 ? 0.5 : 0.3;
#if defined(SUITED) && !defined(SHEETS)
  if (framed) { s.tone = uStain.rgb; s.rough = uStain.a; }
#endif
  if (BAR && framed) {
    // In a photograph of a room its black frames are the darkest of all that is in it, darker than any print's black. What an open grain mirrors of a lit wall beside it is lost between its fibres.
    if (uWood < 0.5 && s.tone.g < 0.1) gloss = vec3(0.4);
    barSeen(s, N, X, uHalf - abs(vAt), V, wide);
#ifdef SUITED
    gloss *= barGloss;
    reached = barLit;
#endif
  } else if (BAR && OF == ${id("side")}) {
    vec2 in_ = (1.0 - abs(2.0 * vAt - 1.0)) * uHalf;
    bool over = abs(N.y) > 0.5;
    mine = clothSeen(s, mine, vAt, 2.0 * uHalf, over ? in_.y : in_.x, over ? in_.x : in_.y, wide);
    // A primed side, or a black one, is no part of the picture: it stands in the room's light as the wall beside it does.
    if (uSides.a > 0.5) { s.tone = mine; picture = false; }
    vec2 q = (vAt - 0.5) * 2.0 * uHalf;
    // It is round where it comes from the front, and has the front's light there.
    float bend = turnsAt(over ? in_.y : in_.x, roundOf(over ? q.x : q.y, hand), wide);
    s.n = normalize(N + uFacing * bend);
    L *= 1.0 + bend;
  } else if (SHEET && picture) {
    vec2 q = (vAt - 0.5) * vSize, in_ = 0.5 * vSize - abs(q);
    // Behind glass a painting has its strokes, too: the lamp shines on them through the pane.
    if (glass && uPainted < 0.5) paperSeen(s, X, vAt, vSize);
    else {
      reached = paintSeen(s, mine, X, vAt, vSize, wide);
      // Varnish mirrors as glass does, only blurred and broken by its strokes: that lifts a picture's darks for whoever sees it from the side or from across the room. To the one who stands before it, it
      // shows a third of that, and a dark picture is as deep as its paint.
      if (!glass) { gloss = vec3(mix(1.0, 0.33, beheld)); brightest = ${VARNISHED}; }
    }
    // Nobody sets a painting in its frame quite true: the dark gap between the two is another on each side, from hardly any to three millimetres, and wider towards one end.
    vec2 lip = uHalf - uBar - abs(q), free = uBar > 0.0 ? lip - 0.003 * (0.8 * fract(0.618034 * float(uWork) + sign(q) * vec2(0.21, 0.34)) + 0.2 * vAt.yx) : in_;
    // Cloth goes on round its stretcher, and bends there: at its sides out of the light. In a frame one still sees that it does.
    vec2 bend = sign(q) * vec2(turnsAt(free.x, roundOf(q.y, hand), wide), turnsAt(free.y, roundOf(q.x, hand), wide)) * (uBar > 0.0 ? 0.35 * uPainted : 1.0);
    float turned = max(abs(bend.x), abs(bend.y));
    s.n = normalize(s.n + X * bend.x + vec3(0.0, bend.y, 0.0));
    ${DULLED}
    if (uBar <= 0.0) L *= 1.0 - 0.45 * abs(bend.x);
    else {
      L *= shadeInside(lip) * (1.0 - 0.7 * uPainted * (1.0 - smoothstep(-0.0005, 0.0007, min(free.x, free.y))));
      L *= shadeUnder(q, side, high, under);
    }
  } else if (SHEET && mount) {
    // Museum board: a cold white in one frame, in the next as warm as its paper. A pane takes a twelfth of the light on its way in and again on its way out, so a mount is no more than three quarters as
    // white as the wall beside it. Were it more, the film would burn it out, and nobody would see how the light falls over it. It is white through and through, and whitest where its window is cut.
    s.tone *= mix(vec3(0.8, 0.765, 0.7), vec3(0.74, 0.75, 0.75), fract(0.618034 * float(uWork) + 0.6));
    if (dot(N, uFacing) < 0.9) s.tone *= 1.1;
    else if (${AT_BACK}) reached = behindSheet(L, vAt - vec2(${f(BACKING)}, 0.0), wide);
    else {
      L *= shadeInside(uHalf - uBar - abs(vAt)) * shadeUnder(vAt, side, high, under);
      paperSeen(s, X, vAt, vec2(1.0));
    }
  } else if (BAR && OF == ${id("card")} && dot(N, uFacing) > 0.9) {
    // A label is never quite flat: each leans its own way, and one corner of it bends out of its wall, so its light changes from side to side.
    float loose = looseAt(uWork);
    vec2 q = 2.0 * vAt - 1.0, bow = 0.06 * (specks(vec2(float(uWork), 3.0), 9) - 0.5) + 0.05 * q + 0.025 * (loose * q.x - q.y) * vec2(-loose, 1.0);
    s.n = normalize(N + X * bow.x + vec3(0.0, bow.y, 0.0));
    L *= 1.0 + bow.x;
  }
  // Most of a room's light comes from over the works: what leans up gets more of it than the sheet says, which knows them as flat.
  L *= 1.0 + (picture ? 0.8 : 0.45) * (s.n.y - N.y);
#else
#define brightest 2.0
  if (${is("steel")} || ${is("plate")} && vHole < 0.0 || ${is("ceiling")} && min(vSize.x, vSize.y) < 0.15 || ${is("slat")} && wide < 0.006
#ifdef GARDEN
    || ${is("metal")} && vAt.x < ${f(FRAME_AT / 2)}
#endif
  ) {
    // So are those of a slat, of the profiles beside it, of what is screwed to a wall, of the ledge under the ceiling and of a window's frame.
    vec2 in_ = (1.0 - abs(vDisc)) * 0.5 * vSize;
    float round_ = OF == ${id("ceiling")} ? 0.0028 : OF == ${id("steel")} || OF == ${id("metal")} ? 0.0022 : 0.0014;
#ifdef SLATS
    if (${is("slat")} && jambAt(slatOf(vPlace))) round_ = 0.003;  // a joiner takes more off a solid board
#endif
    vec2 reach = vec2(uRest > 0.5 ? round_ : max(round_, wide));
#ifdef GARDEN
    // On the move a window's frame has its edge told over a dot and a half of what is seen so flat: over less, a line of dashes ran along its foot.
    if (uRest < 0.5 && ${is("metal")}) reach = max(vec2(round_), 0.75 * fwidth(vDisc) * vSize);
#endif
    // Which way the piece's first edge runs is told by how its place changes over the screen, and the other one stands across that.
    vec3 a = normalize(dFdx(vSpan) * dFdy(vDisc.y) - dFdy(vSpan) * dFdx(vDisc.y)), b = cross(N, a);
    vec2 off = (1.0 - smoothstep(vec2(0.0), reach, in_)) * step(vec2(0.02), vSize) * min(vec2(1.0), 1.2 * round_ / reach);
    vec2 turns = sign(vDisc) * off;
    if (${is("plate")} && vAt.x > ${f(10 * LEVER - 5)}) {
      // A door's handle and hinges are round, whatever the flat strips are that they are built of: eight about a bar, and sixteen about a plate, with its edge turned round. Where the bar bends its strips
      // are short, and the shorter the further inside of the bend they lie: so they tell how they lean from end to end. Hands have polished it where it is long.
      // The middle of a dot that shows a sliver of a strip can lie far beside it: it leans no further than the strip's own edge.
      vec2 on = clamp(vDisc, -1.0, 1.0);
      turns = vAt.y > 1.5 ? vec2(0.2 * on.x, 0.8 * max(on.y, 0.0)) : vec2(0.41 * on.x, vSize.y < 0.0115 ? on.y * (50.0 * vSize.y - 0.4) : 0.0);
      float worn = vSize.y > 0.05 && vAt.x < ${f(10 * LEVER + 5)} ? smoothstep(1.0, 0.5, abs(vDisc.y)) : 0.0;
      s.rough -= 0.04 * worn;
      s.f0 += 0.08 * worn;
      // A bar a few dots thick shows half a room in each of them. Rays far aside would find a pane of the roof here and none beside it, and stand on the steel as sparkle. And on the move,
      // when each dot has one look, a lamp's gleam is as broad as what a dot shows of the round: narrower, it would be a row of dots.
      throws = 0.6;
      if (uRest < 0.5) s.rough = min(sqrt(sqrt(pow(s.rough, 4.0) + 5000.0 * wide * wide)), 0.5);
    }
    s.n = normalize(s.n + a * turns.x + b * turns.y);
    // Seen past its brow, what is round still mirrors what lies beyond it: it never turns quite away.
    s.n += V * max(0.05 - dot(V, s.n), 0.0);
    // A slat is touched most along its edges, and rubbed smooth there.
    if (${is("slat")}) s.rough *= 1.0 - 0.25 * max(off.x, off.y);
  }
#endif
  vec3 around_ = L;
#ifndef WORK
#ifndef DULL
#ifdef BENCHES
  if (${is("floor")}) L *= standing(vPlace, wide);
#endif
#endif
  // This light comes from half the room: the grain of paint, which a lamp close over the wall draws, all but goes in it.
  if (silver < 0 && (${RELIEF_STUFFS})) L *= turnedTo(vPlace, N, ${is("wall")} ? mix(N, s.n, 0.5) : s.n, L);
  if (${is("wall")} && silver < 0) L *= besideWorks(vPlace, int(vNear.w + 0.5));
#endif
  vec3 faces = s.n, others = vec3(0.0), instead = vec3(0.0);  // the way it faces for the light on it; what lamps add to that from close by; and what stands for it where it lies far off
  bool swapped = false;
#ifdef WORK
  float dusty = 0.0;  // how much of the light on its pane is thrown back by what lies there
  if (SHEET && glass) {
    // The pane, a finger's breadth of air before print and card alike. No frame hangs quite straight: its top stands a little further out than its foot, each its own way. And no pane so thin
    // is flat: it bows by a millimetre or two, and so shows a little more of the room than a mirror would.
    ${PANED}
    vec2 q = 0.024 * (picture ? (vAt - 0.5) * vSize : vAt - vec2(${AT_BACK} ? ${f(BACKING)} : 0.0, 0.0));
    float lean = speck(vec3(float(uWork), 1.0, 6.0)) - 0.5;
    s.n = normalize(uFacing + X * (0.012 * lean + q.x) + vec3(0.0, q.y - 0.0075 - 0.009 * lean, 0.0));
    s.rough = 0.0;
    // A pane gives back a twelfth of what is opposite, a little bluer and greener than it is. By lamplight that is the lit wall over there, and by it one sees that there is a pane: it lies over a
    // print's darks for whoever stands aside, and half as strong for whoever stands before it. By day the whole light room stands opposite, and would take the depth from every dark print: so there the
    // glass is a gallery's, which is coated, and whoever stands before a work sees right through it. From aside there is a pale veil on one side of the pane, strongest in its upper corner, and never over
    // the middle of the picture.
    s.f0 = uSunLit.g > 0.0 ? mix(0.045 + 0.09 * smoothstep(0.75, 1.7, length(42.0 * q / uHalf + vec2(1.6 * lean, 0.4))), 0.016, beheld) : mix(0.08, 0.045, beheld);
    // Where print and pane fill the whole frame, what lies on the pane shows: on a white card it would not.
    vec2 room_ = uHalf - uBar;
    if (picture && uRest > 0.5 && room_.x - 0.5 * vSize.x < 0.003) dusty = onPane((vAt - 0.5) * vSize, room_ - abs(vAt - 0.5) * vSize);
  }
  const bool plaster = false, matt = false;
#else
  bool plaster = ${is("wall", "ceiling")};
  if (${is("metal")}) others = inTube(N, wide);
  if (${is("ceiling")}) others = overLamps(vPlace);
#ifdef LACQUER
  if (${is("lacquer")}) {
    gloss *= s.tone.g / uTone[OF].g;
    // The walls' edges stand out before its panels by four millimetres, and those are seen in the last hand's breadth of each. That is less than a dot: a walk goes by before them, or black dashes would run
    // along the end of the passage.
#ifndef STILL
    outward = 0.005;
#endif
  }
#endif
#ifdef SLATS
  vec3 whole = vec3(0.0);
  float much = 0.0;
  bool cloth = ${is("felt")};
  if (${is("felt", "slat")}) {
    vec3 way;
    much = together(vPlace, V, wide, whole, instead, way);
    if (much > 0.0) {
      bool face = !cloth && dot(N, way) > 0.5;
      gloss = vec3(partOf(face, much));
      if (!face || much > 0.5) {
        // As rough as they are up close, taken as a whole (slatFace).
        s.n = way; s.rough = 1.12 * uTone[${id("slat")}].a; s.f0 = uFine[${id("slat")}].x; swapped = true;
        // The lining mirrors with its face: from down between two slats a ray would only find the next one.
        outward = max(way.y < 0.0 ? vPlace.y - uLining.z : abs(vPlace.x) - uLining.y, 0.0);
      }
      afar = true;
    }
  }
#endif
  if (GLOSSY && pane) {
    // Seen from a lit room at night, the glass in the roof is a mirror, and shows all twice: two panes with air between them, each a little askew.
    outer = uRest * fract(shift.x + uFrame * 0.6180339887) > 0.5;
    s.rough = 0.0;
    s.n = window_ ? N : askew(vPlace, N, outer);
    // Two panes give back far more aslant than what is reckoned below for one face (fresnel): this makes it come to as much (givesBack in sky.ts).
    s.f0 = window_ ? 0.075 : 0.15 + 0.34 * pow(abs(1.0 - dot(V, N)), 2.0);
#ifdef GARDEN
    // A photographed garden is shown some two stops darker than a camera set for the room has it by day, or it would be white. What its pane gives back of the room is held back with it.
    if (window_ && uGardenLit.w < 0.0) {
      outer = false;
      if (uSunLit.g > 0.0) s.f0 = 0.03;
    }
#endif
  }
  bool matt = plaster || afar || ${is("slat")};  // paint and oak, and the cloth behind far slats: what they mirror is all blurred
#endif
  // On a pale wall the lamps' veil is lost in its own light, and is not worth its cost.
  // What the ground edges of a mirror's plates find is held as short as what a dark wall mirrors.
  float dark = plaster ? smoothstep(0.36, 0.46, s.rough) * smoothstep(0.36, 0.24, s.tone.g) : step(0.01, plate.soft);
#ifdef WORK
  // What lies on a pane throws the lamp about widely. In a dark room a work is held back, and so is this.
  // A bar's edge gleams where it leans halfway between a lamp and the eye. No ray finds a lens so small, so for who stands still it is reckoned. Paint gets none of it: its relief is told by the picture,
  // and small glints on all of it make it look embossed.
  bool ridged = framed && uRest > 0.5;
  float film = ridged ? uHeld * gloss.g : glass ? uHeld * 1.5 * dusty / s.f0 : 0.0, broad = ridged ? max(s.rough, 0.36) : 0.62;
#else
  float film = dark, broad = s.rough;
#endif
#endif
  // What sends a ray on: all that shines. Matt paint sends none by lamplight, at rest neither. In a dark room it mirrors about as much as it throws back, one ray in dozens finds the one bright thing
  // there is, and what those few found lay on it as grain for as long as anyone looked. So at rest, too, it shows how light it is where they would go (opposite). By day the sky in the roof is
  // brighter than all else, and as blurred as that has it, it would lie on the top of a dark wall as a haze: there rays find how little of it is seen from so high up.
  bool sought = uRest > 0.5 && uSunLit.g > 0.0;
  bool shiny = afar || glass || silver >= 0 || OF != ${id("gap")} && OF != ${id("felt")} && OF != ${id("card")} && OF != ${id("back")} && OF != ${id("mount")} && OF != ${id("slot")} && OF != ${id("blind")} && (!plaster || sought || s.rough < 0.35) && (!pane || window_ && !uThrift || uSunLit.g <= 0.0);
  // Paint has all of what it mirrors already where no ray goes on from it.
#ifdef MATT
  bool rays = !PAINTED && shiny && dot(V, s.n) > 0.0;
#else
  bool rays = shiny && dot(V, s.n) > 0.0;
#endif
#ifdef DULL
  outPacked = uvec4(0u);
  if (!rays) return;
  outGleam = vec3(0.0);
#endif
  vec3 p = vPlace + s.n * outward, start = p, v = V, n = silver < 0 ? s.n : plate.n, through = gloss;
  float rough = max(s.rough, sqrt(plate.spreads)), f0 = s.f0, soft = max(s.rough, plate.soft), reach = 0.0;
  // The ceiling of a passage lined with lacquer is satin, and is drawn as matt paint is.
#ifdef LACQUER
  bool lid = ${is("lacquer")} && rough > 0.1;
#else
  const bool lid = false;
#endif
#if defined(LACQUER) && (defined(THINGS) || defined(GLOSS)) && !defined(STILL)
  // Black lacquer without a room in it would look like a fault: until rays look for what it shows, it has a picture of the rooms.
  bool lined = uLined && ${is("lacquer")} && !lid;
  vec3 rooms_ = vec3(0.0);
  if (lined) rooms_ = passageSeen(p, reflect(-V, n));
#endif
  // Oak and dark matt paint mirror the sun's patches all blurred, and too few of some dozen rays find one: the oak would look like sandpaper by day. So for the sun alone each
  // ray has eight looks, along ways reckoned through the bare rooms. A dull floor has them too. But things stand between it and the walls, so there they only count when the ray itself finds the bare room.
  // Where a mirror throws the sun about there is no such reckoning, and its programs leave all of it out. No work is so.
#if defined(MIRRORS) || defined(WORK)
  const bool lies = false, looked = false;
#else
  bool lies = OF == ${id("floor")} && rough > 0.17;
  bool looked = uRest > 0.5 && uSunLit.g > 0.0 && (lies || rough > 0.3 && (plaster ? dark > 0.0 : matt && abs(n.z) < 0.5));
#endif

  // What is looked at itself comes first, with the light that falls on it straight; and then what it mirrors, from thing to thing. That goes round in a loop, and a loop with another in
  // it, as every ray is, is what Direct3D's compiler takes longest over: nine tenths of a program's time. So in it stand one ray and what tells of the thing it met, and nothing that can be
  // told before or after it, or read from a picture. What falls straight on such a thing, from the sun and from the spots, lies ready on a sheet of its own (falls.ts).
  vec3 sum = vec3(0.0), calm = vec3(0.0);  // what all of it comes to; and as much of it as is reckoned: at rest the rays only add how far they are from that
  vec3 dusted = vec3(0.0), bleached = vec3(0.0), veil = vec3(0.0);
  float sunny_ = 0.0, lines = 0.0;
  bool even = false, plain = false, found = false;
  if (STRAYS) upright = ${is("floor")} ? TALL : 1.0;
#ifndef FOLLOWS
  if (!pane && !APART) {
    // From the sun, and from the spots. What a cloth lets through of the sun is in its sheet of light: here is only what it throws back.
    float straight, back = ${is("blind")} ? uFine[OF].y : 1.0;
#if defined(BLINDS) && defined(THINGS)
    slatted = ${is("blind")};
#endif
    vec3 bright = back * pastDoor(vPlace, faces, uSunWay, wide) * sunHere(vPlace, faces, wide, turn, true, straight), spots = vec3(0.0);
    if ((PAINTED || THING || HUNG || SENDS) && live(OF)) {
      vec3 mirrored_;
      spots = spotsAt(vPlace, faces + rise, vNear, own, wide, V, broad, film > 0.0 ? s.f0 : 0.0, mirrored_);
      veil = film * mirrored_;
    }
    sunny_ = back * straight;
    if (${is("wall")}) bleached = uSunLit * bright * bleach(s.tone);
    L += uSunLit * bright + reached * spots + others;
  }
#ifdef WORK
  L *= uHeld;
#else
  if (${is("plate")}) L *= uHeld;
#endif
#endif
  // How light it is there; and where the look goes on to. Where no ray looks for it that is not all: what stands opposite is lighter or darker. A rough wall throws the look about, and a little
  // steeper than it came. The passage's satin ceiling throws it about half as widely: all blurred, it had the strips on the ledges in it, which lie above it, and was twice as light as rays have it.
  vec3 around = 0.62 * min(swapped ? instead : L, vec3(uUsual)), opposite = around, at_ = p;
  if ((uRest < 0.5 || ${UNSOUGHT}) && !APART) {
    vec3 to = reflect(-v, n) + (matt ? 0.14 : 0.0) * n;
    float part = outOf(at_, to);
#if defined(THINGS) || defined(GLOSS)
    // None comes out of the dark recess behind the lining's edge; and raw oak throws it about so widely that the passage's other sides get a good part of it.
    if (at_.z != p.z) part *= abs(p.x) > uDoor.x + 0.006 ? 0.0 : ${UNSOUGHT} ? 1.0 : 0.6;
#endif
#ifdef WORK
    opposite = mix(around, roundSeen(at_, to, picture ? clamp(2.5 * rough - 0.25, 0.0, 1.0) : 1.0, around, 0.0), part);
#else
    opposite = mix(around, roundSeen(at_, to, ${is("lacquer")} ? 0.5 : 1.0, around, ${is("wall", "ceiling")} ? mix(0.01, ${BLURS.toFixed(1)}, smoothstep(0.36, 0.42, s.rough)) : 0.0), part);
#endif
  }

#if !defined(FOLLOWS) && !defined(DULL)
  // What is looked at itself, in the light that was found for it.
#ifdef WORK
  if (BAR && OF == ${id("card")}) {
    // Print is never sharper than the lens that looks at it, and from close by no lens has a letter's edge quite sharp. From some metres off its lines are finer than a dot, and what is left of so
    // little ink is hardly seen: a photograph has them as grey lines still. Nor is a printer's black ever black, or laid on quite evenly: two lines further on a letter is a little paler.
    vec3 print = texture(uCard, uCell.xy + vAt * uCell.zw, 0.1 - 0.45 * smoothstep(0.0009, 0.0022, wide)).rgb;
    print *= mix(vec3(1.0), print, 0.35 * smoothstep(0.002, 0.006, wide));
    s.tone *= 1.13 * mix(vec3(1.0), print, 1.0 - 0.08 * uneven(vAt * vSize * 110.0, float(uWork)));
    // Cut from museum board with a knife: its core is a warmer white and duller than its face, and the cut has pressed the edge down a hair, light above and dark below.
    if (dot(N, uFacing) < 0.9) s.tone *= vec3(0.92, 0.89, 0.82) * (0.8 + 0.3 * N.y);
    else {
      vec2 to = turnsAt2(vAt * vSize, 0.001, wide), back = turnsAt2((1.0 - vAt) * vSize, 0.001, wide);
      s.tone *= 1.0 + 0.08 * back.y - 0.15 * to.y - 0.06 * (to.x + back.x);
    }
  }
  vec3 itself = s.tone * L;
  if (picture) {
    // Its own colours are made to be seen whole. In a dot that it shares with a frame's lip, half of them would be yellow where its paper is cream: there it stands as any other thing does.
    vec2 q = (vAt - 0.5) * vSize, lip = uHalf - uBar - abs(q);
    float shared = OF == ${id("work")} ? 1.0 - smoothstep(0.2, 0.9, min(lip.x, lip.y) * max(dot(V, N), 0.2) / wide) : 0.0;
    // ownColour evens the light out a little. But a lamp's pool lies on a work as it lies on the wall, and by that one sees that it hangs there: so within it the light falls off in full, and only a
    // middling light is left as it was.
    float light = max(dot(uBalance * L, vec3(0.2126, 0.7152, 0.0722)) * exp2(uOpen), 0.01) / 1.15;
    // One camera takes the work and the wall beside it: seen from the side or from across the room a work stands in no more light than the wall does, a print in hardly less than the white card round it.
    // For whoever stands before it, it comes up to its file's own brightness, and evenly, as if the camera were set for the picture. Its hues are its own from everywhere.
    vec3 full = L * pow(light, 0.176) * mix(glass ? 0.8 : 0.68, (uSunLit.g > 0.0 ? 0.85 : 1.0) / sqrt(light), beheld);
    itself = uRound ? mine * L : mix(ownColour(mine, full), mine * (glass ? L : full), shared);
    // What a pane gives back of a light room lies over all of a work like a thin grey veil, in every photograph of a framed one. Whoever stands before it sees through it: so there what it comes to
    // on the whole is taken off, and a work's darks are as dark as in its file. All that differs from it, a lamp, a window, a dark door, is seen as it is.
    if (rays && glass && uSunLit.g > 0.0) itself -= beheld * min(0.65 * itself, 0.8 * gloss * around * sends(s.f0, s.rough, clamp(dot(V, s.n), 0.0, 1.0)));
    itself += dusty * L;
  }
#else
  // What is behind a pane is drawn by itself and laid under this picture (film.ts): here it has only what it mirrors.
  vec3 itself = s.tone * L + bleached;
#ifdef SLATS
  if (much > 0.0) itself = mix(itself, whole, much);
#endif
#endif
  // Matt paint mirrors so little, and so blurred, that it shows no more than how light it is there; and the opening in the roof, which is as light as the sky, but no more than rays may bring.
  // Looked at straight on that is held at one: a hair more, and the dot would be white for good.
  if (PAINTED && !uRound && !rays) {
    float sky_ = skyward(p, at_, v, n, s.rough, s.f0);
    itself += opposite * max(sends(s.f0, s.rough, clamp(dot(v, n), 0.0, 1.0)) - sky_, 0.0) + min(uSkyLit, vec3(2.0 * uUsual)) * sky_;
  }
#if defined(BARS) && defined(MATT)
  // Gold is seen by what it mirrors alone, and here no ray looks for that: it has the room's usual light in its place, and more of it where it leans up.
  if (s.f0 > 0.3) itself += uUsual * s.f0 * gloss * (0.9 + 0.6 * s.n.y);
#endif
  itself += veil;
  // The sun itself in a surface it falls on.
  if ((rays || plaster && !uRound) && sunny_ > 0.0 && s.rough > 0.06) itself += gloss * uSunLit * min(PI * sunny_ / max(dot(s.n, uSunWay), 0.05) * sheen(V, uSunWay, s.n, s.rough * s.rough, s.f0), 20.0);
#endif
#ifdef NOTES
${WRITES}
#else

  // The lamps' gleam is reckoned once for a dot, after the loop: in what is looked at itself, or else in the first dull thing that it mirrors.
  vec3 gleamP = p, gleamV = v, gleamN = n, gleamed = through;
  float gleamRough = 0.0, gleamF0 = f0, gleamTall = upright, gleamWide = wide;
  vec2 r = mod(uFrame + 1.0, 4096.0) * vec2(0.6287067210, 0.5385972572), gleamR = r;

  // And on from there: how much of what it mirrors is seen, and which way the ray goes.
  vec3 d = -V, from = p;
  bool goes = false;         // a ray goes on
  bool mirrored = false;     // what it meets is seen in mirrors alone
  int passed = 0;            // how many of them it went by
  int shown = 2;             // which of the two shows it: the floor (0), the ceiling (1), or neither by itself (2)
  bool comes = false;        // it is a walk's ray
  vec3 before = vec3(0.0);   // and what is seen without it
  float sent = 0.0, dust = 0.0, finds = 1e3;  // finds: the most that one ray may bring
  if (rays) {
#if defined(MIRRORS) && !defined(MATT)
    if (silver >= 0) {
      d = reflect(-v, n);
      d.y = silver == 0 ? abs(d.y) : -abs(d.y);
      goes = mirrored = true;
      through *= plate.leaves;
      passed = 1;
      shown = silver;
    } else
#endif
    {
      // Each by its own chance, the dots of a floor would leave the smear of a lit wall like sandpaper. So there all of a picture stray alike, but for a hair: without that hair one saw the wall as many times over as there are pictures.
      vec2 mine = ${is("floor")} ? clamp(fract(r) + 0.03 * (shift - 0.5), 0.0, 0.999) : fract(shift + r);
      sent = sends(f0, rough * sqrt(upright), clamp(dot(n, v), 0.0, 1.0));
      // What is duller than a floor shows nothing of the room that a walk would miss: only how light it is there, and the lamps. A dull floor has both in a picture of its own.
      bool below = UNDER && dullFloor(OF);
      vec3 rayless = vec3(0.0);
      if (!APART) {
        even = rough > 0.15;
#ifdef GARDEN
        // A concrete floor is rougher here and smoother there. Added up in two ways, what is bright in it had a ragged edge along that line, as if water stood on it: before a photographed garden all of it is added up in one.
        even = even || below && uGardenLit.w < -1e-5;
#endif
        even = even && uRest > 0.5;
        plain = !SENDS || lid || uRest < 0.5 && (rough > 0.3 || below);
#ifdef WORK
        // One straight look laid the edge of a wall across a painting's varnish as if that were a pane, until the visitor stood still.
        plain = plain || uRest < 0.5 && picture && !glass;
#endif
        rayless = opposite;
        if (uRest < 0.5 && below) rayless = dullSeen(rayless);
        // A lit label far down a dark room is found by one ray in a hundred, and what those few found lay on the floor beneath it like sand. The small picture that a walk has of all this is smooth, and was taken from
        // here as the visitor stopped: no ray brings more than eight times what stands there. So what one in eight finds, or more, is seen in full, and what hardly any finds fades out.
        if (uRest > 0.5 && below) { vec3 smooth_ = dullSeen(vec3(uUsual)); finds = 8.0 * max(smooth_.r, max(smooth_.g, smooth_.b)); }
#if defined(LACQUER) && (defined(THINGS) || defined(GLOSS)) && !defined(STILL)
        if (lined) rayless = rooms_;
#endif
        rayless *= through * (UNDER && silver >= 0 ? plate.leaves : vec3(sent));
        if (even) calm += rayless;
        if (plain) sum += rayless;
      }
#if defined(LACQUER) && !defined(WORK) && !defined(DULL)
      // Fine scratches and dust in the lacquer light up round a lamp mirrored in it. No ray may add much of that light by itself, or it would stay as a white dot.
      if (${is("lacquer")} && rough < 0.1 && wide < 0.005) dust = (0.006 + 0.03 * step(0.985, speck(vPlace * 640.0)) * smoothstep(0.0022, 0.0009, wide)) * smoothstep(0.005, 0.003, wide);
#endif
      if (dust > 0.0 || rough > (uRest > 0.5 ? ${f(POLISHED)} : 0.06) && rough < 0.46 && !(plain && below)) gleamRough = dust > 0.0 ? 0.26 : rough;
      gleamR = mine;
#ifndef MATT
      if (uRest < 0.5 && !APART) { comes = true; before = plain ? sum : rayless; }
      float w = 1.0;
      vec3 h = n;
      if (uRest > 0.5) h = facet(v, n, rough, mine, w);
      d = reflect(-v, h);
      goes = !plain && dot(d, n) > 0.0;
      // What is told round is built of flat pieces: no ray starts out into the one it leaves, where it would find nothing but the dark inside. From the edge of a slat it may: there it goes down between two of them.
      vec3 flat_ = ${is("slat")} ? n : N;
      d = normalize(d + flat_ * max(0.02 - dot(d, flat_), 0.0));
      if (!APART) through *= uRest > 0.5 ? fresnel(f0, max(dot(v, h), 0.0)) * w : vec3(sent);  // of the small picture of a dull floor it is the large one's to say
#endif
    }
    goes = goes && any(greaterThanEqual(through, vec3(0.002)));
    from = p + n * 0.0006;
    // The two panes of a window lie apart, and so do the roof's: every other ray comes back from the further one, a little aside. It starts on the nearer all the same: from between the two it would meet that one first,
    // and go out by it. Those before a photographed garden are told as one: who walks has a single ray for each dot, and what the glass shows must not turn double as they stop.
    if (outer) from += (d - n * dot(d, n)) * 0.045 / max(dot(d, n), 0.1);
  }

#ifndef MATT
  bool clear = true;                // nothing but mirrors so far: what is seen in them is looked at as closely as what is seen without
  bool by = false, again = false;   // the ray goes by the edge of what the last one met (mirror.ts, insideOf); and the last one did so
  bool paned = glass;               // what is looked at has a pane of its own before it, or a work has that the ray came by
  vec3 past = p, nearer = vec3(0.0);
  vec3 beside = vec3(0.0), shares = vec3(0.0);  // beside: what is too thin for a dot of its own, still without its light (insideOf)
  float takes = 1.0, off = 0.0;     // off: how far off is what a mirror floor shows, by way of nothing but mirrors
  // Asked in the loop and not round it: where some of what stands in an if has to know how a value differs from dot to dot, Direct3D is told to reckon it for every dot and to throw away what is not
  // wanted. So all had their rays followed, with or without one, and a walk past black lacquer took twice as long.
  for (int k = 1; k <= GOES; k++) {
    if (!goes) break;
    Met met;
    if (!meets(from, d, 60.0, false, met)) break;
    vec3 q = from + d * met.far, fn = normalize(met.n), got = vec3(0.0);
    int stuff = int(mod(met.info, 64.0) + 0.5), work = int(floor(met.info / 64.0)) - 1;
    bool laid = false;
    reach += met.far;
    // What is very bright in a dull mirror is a haze: each ray that finds it is held back, or it would stay as sparkle. So is a lamp seen in a mirror seen in a mirror.
    // In a pane before a work a lit wall is seen, and a window, but no lamp much brighter than those: a strip of light opposite would lie across the picture like a scratch.
    float most = uUsual * (paned ? 1.6 : mix(k == 1 || mirrored ? 60.0 * throws : 6.0, brightest, smoothstep(0.02, 0.3, soft)));
    // Hardly any light lies on dark matt paint, and a strip that one ray finds would stand out of it: no ray brings more than a few times what lies there.
    if (dark > 0.0) most = mix(most, min(most, 0.01 * uUsual + 4.0 * max(around_.r, max(around_.g, around_.b))), dark);
    most = min(most, finds);
    // On the move there is one straight ray: a dull surface's mirror picture is let go the further away what it shows is, towards the light around.
    float lost = uRest < 0.5 && soft > 0.05 && !APART ? 1.0 - exp(-reach * soft * 7.0) : 0.0;
#ifdef MIRRORS
    if (k == 1 && plate.soft > 0.4) most = 0.6 * uUsual;
    // In a poured floor all is the paler the further it is from it, and bare metal has its veil.
    if (mirrored && shown < 2) lost = SILVERED && shown == 0 ? palesOf(met.far) : MILKY;
    if (mirrored) off = reach;
#endif
#ifdef BEADS
    // It comes down on the ledge under a mirror ceiling, and is told of the strips there.
    bool beads = mirrored && d.y < 0.0 && from.y > uHigh.y - 0.01 && (stuff == ${id("wall")} || stuff == ${id("ceiling")} || stuff == ${id("strip")});
    if (beads && !again) sum += through * stripsSeen(from, d, vec2(wide + (reach - met.far) * uDot, uDot));
#endif
    if (dot(fn, d) > 0.0) fn = -fn;
    int next = mirrorOf(stuff, q, fn);
#if defined(GARDEN) && !defined(STILL)
    // The skirting's upper side and the dark under the service door are thinner than a dot all along a wall: the few rays from a pane that met them lay there as a row of dots. What stands
    // beside them takes their part, and knows of both (wallMet).
    bool sliver = uRest < 0.5 && (stuff == ${id("gap")} || stuff == ${id("wall")} && fn.y > 0.5 && abs(q.y - SKIRT_HIGH) < 0.001) && 0.008 < 1.5 * (wide + reach * uDot);
    if (sliver && again && takes > 0.0) { sum += nearer * (1.0 - takes); break; }
#endif
    float beyond_ = met.far - shares.z, hair = 3.0 * (wide + reach * uDot);
    if (again) {
      // The next piece goes on where that one ends, so they share the dot by where its middle lies. Only against what is further off is an edge seen alone.
      // And what stands nearer hides where that one ends: then all of the dot is its own. (A wall is told in sheets, and one of them ends a hand's breadth beside each work: there its frame had a ghost.)
      float more = min(beyond_ < hair ? beyond_ < -hair && takes > 0.0 ? 1.0 : shares.x : shares.y, 1.0 - takes);
      if (takes > 0.0) sum += nearer * more; else beside = nearer * more;
      through *= 1.0 - more / max(1.0 - takes, 1e-4);
      if (more >= 1.0 - takes) break;
    }
    // Black lacquer shows a room almost as sharp as a mirror does. Only another panel seen in it has edges nobody misses, and what that one mirrors would be lost there.
    // At rest, too, a look by way of a mirror takes in as much as lies between one of all the looks and the next: so what is soft in it is smooth, not a crowd of dots.
    // So does one in the small picture of a mirror floor, or its edges would shift when the visitor stops. In the ceiling they are as sharp on a walk as the dots are.
    float cone = wide + (mirrored || uRest < 0.5 ? reach * uDot : 0.0) + (uRest > 0.5 && !mirrored ? 0.0 : met.far * rough * rough * (APART && SILVERED ? 0.8 : 1.6));
#if defined(MIRRORS) || !defined(STILL)
    // At rest a room without a mirror has two hundred looks for each edge, and no need to be told how much of a dot it takes.
    takes = (mirrored || k == 1 && (window_ || OF == ${id("lacquer")} && stuff != ${id("lacquer")})) && next < 0 && (uRest < 0.5 || mirrored) && !again && !uThrift ? insideOf(met, stuff, work, q, d, mirrored && (APART || uRest > 0.5) ? cone : wide + reach * uDot, past, shares) : 1.0;
#if defined(GARDEN) && !defined(STILL)
    if (sliver && !again && next < 0 && !uThrift && (mirrored || k == 1)) { takes = 0.0; past = q + vec3(0.0, max(wide + reach * uDot, 0.015), 0.0); shares = vec3(0.0); }
#endif
    // What stands on a mirror ends in its own image: there is no going by between the two, nor back out from under it.
    if (met.far < 8.0 * (wide + reach * uDot) || abs(past.y - from.y) < 0.6 * abs(q.y - from.y)) takes = 1.0;
    by = takes < 1.0;
#endif
    if (stuff == ${id("pane")} || stuff == ${id("window")}) {
      // Out through glass.
      vec3 beyond = vec3(0.0);
#ifdef MIRRORS
      if (mirrored) {
        if (stuff == ${id("pane")}) beyond = skySeen(d);
#ifdef GARDEN
        else beyond = gardenSeen(q, d, shown);
#endif
      } else
#endif
      if (stuff == ${id("pane")}) beyond = skyAt(d);
#ifdef GARDEN
      else beyond = gardenAt(q, d, max(rough * rough, uDot));
#endif
      got = mix(min(beyond, vec3(most)), around, lost);
      sum += through * takes * got;
      // At night the glass mirrors the room in turn.
      if (!by) {
        if (!mirrored || uSunLit.g > 0.0) break;
        p = q; v = -d; n = fn; rough = 0.0; f0 = 0.13; silver = -1;
      }
    } else if (shines(stuff)) {
      // One ray in many thousands from a matt wall finds a spot's lens, and would stay on it like a star. What sheen a spot gives there is reckoned (veil).
      // Nor does a lit strip show in what is too dull for its gleam to be reckoned: the few rays that found it would lie on a dark wall as white dust.
      float star = stuff == ${id("lens")} && !mirrored ? smoothstep(0.3, 0.46, soft) : 0.0, dusty = max(reckoned(rough, met.far, stuff == ${id("strip")}), smoothstep(0.36, 0.46, soft));
      got = held(lampSeen(stuff, d, fn), most);
      // A strip seen in lacquer is still many times as bright as paper, and glares through the lens as one that is seen itself does.
      if (stuff == ${id("strip")}) { got *= taped(met.st - 0.5, cone); if (!paned) lines += 5.0 * through.g * takes * (1.0 - dusty); }
      got = (1.0 - star) * mix(got, around, silver >= 0 ? 0.0 : max(lost, dusty));
#ifdef BEADS
      if (beads) got = around;
#endif
      sum += through * takes * got;
      if (!by) break;
    } else {
      vec4 lit = pieceDot(met.piece, 4), at = pieceDot(met.piece, 3), falling = textureLod(uFalls, lit.xy + lit.zw * met.st, 0.0);
      vec3 light = lightAt(lit.xy + lit.zw * met.st);
      vec2 on = at.xy + at.zw * met.st;
      bool counted = false;
#ifndef MIRRORS
      // The sun that was looked for already is not counted again: it is what lies in the room this place is in, or in either of them for a place in the passage. What came by a window
      // stands beside it on the sheet, and was not looked for.
      counted = looked && k == 1 && (stuff == ${id("floor")} || stuff == ${id("wall")} || stuff == ${id("ceiling")}) && q.y < uHigh.y + 0.001
        && (uDoor.x <= 0.0 || q.z > uDoor.z - 0.002 && p.z > uDoor.w || q.z < uDoor.w + 0.002 && p.z < uDoor.z);
      found = found || counted;
#endif
      vec3 falls = (stuff == ${id("blind")} ? uFine[stuff].y : 1.0) * sunFell(falling, counted);
      light += falls;
#ifdef MIRRORS
      if (next >= 0) {
        // Another mirror, or this one again by way of something else.
        silver = next;
        plate = plateOf(silver, q, fn, -dot(fn, d), vec2(cone / max(-dot(fn, d), 0.05)));
        sum += through * mix(min(plate.dust * light, vec3(most)), around, lost);
        through *= 1.0 - lost;
        // Two mirrors that face each other: what the last of them would show is much as all the room is.
        if (k == GOES) sum += through * plate.leaves * around;
        p = q; v = -d; n = plate.n;
      } else
#endif
      {
        Face o = surface(stuff, q, fn, on, cone, false);
#ifndef WORK
        if (stuff == ${id("wall")}) wallMet(o, q, cone);
#endif
#if defined(MIRRORS) && (defined(GLOSS) || defined(STILL) && !defined(WALLS) && !defined(WORK))
        if (mirrored && stuff == ${id("wall")}) looseMet(o, q, fn, d, cone);
#endif
        bool painted = stuff == ${id("work")} || stuff == ${id("side")} && uFine[${id("side")}].y > 0.5;  // the picture itself, or carried round a canvas's sides
        if (painted) {
          // Over a canvas's sides go the colours of its edge, in a mirror as beside it (clothSeen).
          if (stuff == ${id("side")}) { vec2 rim = min(on, 1.0 - on); on = mix(on, step(0.5, on), 0.8 * vec2(lessThanEqual(rim, rim.yx))); }
          o.tone = textureLod(uSmall, vec3(on, float(work)), max(log2(max(cone / 0.9 * float(textureSize(uSmall, 0).x), 1e-4)) - (mirrored ? 0.5 : 0.0), 0.0)).rgb;
        }
#ifdef MIRRORS
        // Its lettering, the wrong way round as in any mirror, on the card its wall has (labelTone).
        if (mirrored && stuff == ${id("card")} && at.z > 0.0) o.tone *= 1.13 * textureLod(uCard, on, log2(max(cone * uCardFine, 1.0))).rgb;
#endif
        light += lampsFell(falling);
        if (work >= 0 || stuff == ${id("plate")}) light *= uHeld;
        sum += beside * light;
        beside = vec3(0.0);
        vec3 rad = o.tone * light;
#ifdef MIRRORS
        // A work has its own colours in a mirror, too. They are made to be seen whole, though: a twentieth of them, in a pane or on a frame's inner edge, would be yellow where its paper is cream.
        // And they are made for the light that comes to the eye: a mirror takes a fifth of it, and pink in the sun, less a fifth, would come out orange.
        // It is seen there from further off, and so in the light the wall has (below).
        if (painted && mirrored) rad = ownColour(o.tone, 0.8 * light * through.g) / max(through.g, 0.01);
#endif
        if (stuff == ${id("wall")} && !counted) rad += falls * bleach(o.tone);
        bool dull = stuff == ${id("wall")} || stuff == ${id("ceiling")} || stuff == ${id("seat")} || stuff == ${id("slat")} || stuff == ${id("plate")};
#if defined(MIRRORS) || defined(LACQUER) && defined(GLOSS)
        // A dull floor in black lacquer or in a mirror shows on a walk, too, how light it is where its look goes: a single straight ray would find one spot of that.
        // Which of the two a floor has is told by what floor it is: by how it is polished here and there it had both, one beside the other, and dark dashes swam in the light one.
        laid = uRest < 0.5 && stuff == ${id("floor")} && uTone[stuff].a > 0.1;
        vec3 start_ = q, on_ = reflect(d, fn);
#ifdef LACQUER
        // Between black panels that look goes on to what stands beyond the passage's mouth. The light beside such a place is no measure for it: lit strips lie along its foot.
        if (laid && q.z < uDoor.z && q.z > uDoor.w) start_.z = on_.z < 0.0 ? uDoor.w - 0.005 : uDoor.z + 0.005;
#endif
#ifdef MIRRORS
        // And matt paint has its faint bloom in a mirror as it has beside it.
        if (!laid) on_ = reflect(d, o.n) + 0.14 * o.n;
        if (laid || mirrored && dull && o.rough >= 0.35) rad += roundSeen(start_, on_, laid ? 0.0 : 1.0, 0.7 * light, laid ? 0.0 : ${BLURS.toFixed(1)}) * sends(o.f0, o.rough, clamp(-dot(o.n, d), 0.0, 1.0));
#else
        if (laid) rad += roundSeen(start_, on_, 0.0, 0.7 * light, 0.0) * sends(o.f0, o.rough, min(-d.y, 1.0));
#endif
#endif
#if defined(SLATS) && defined(MIRRORS) && !defined(WORK)
        if (mirrored && (stuff == ${id("slat")} || stuff == ${id("felt")})) {
          vec3 lining_, theirs, way;
          float part = together(q, -d, cone, lining_, theirs, way);
          if (part > 0.0) rad = mix(rad, lining_, part);
        }
#endif
        got = takes > 0.0 ? mix(min(rad, vec3(most)), around, lost) : o.tone;
        sum += through * takes * got;
        if (!by) {
          through *= 1.0 - lost;  // the light around stands for all that would follow, too
          if (o.f0 < 0.001 || stuff == ${id("blind")} || dull && !(mirrored && o.rough < 0.35) || uThrift && !mirrored) break;
          paned = paned || painted;  // a work in a mirror has its pane before it, too, and a strip of light is as faint in that
#ifdef LACQUER
          // Overhead the passage's lacquer is only satin, and gives back the less for it here as where it is looked at (gloss, above).
          if (stuff == ${id("lacquer")} && o.rough > 0.1) through *= ${f(LID.sends)};
#endif
          p = q; v = -d; n = fn; rough = o.rough; soft = max(soft, rough); f0 = o.f0; silver = -1;
          if (STRAYS) upright = stuff == ${id("floor")} ? TALL : 1.0;
        }
      }
    }
    // And on from there.
    if (k == GOES) break;
    again = by;
    if (by) {
      // The rest of a dot goes by the edge of what took a part of it.
      nearer = through * got;
      through *= 1.0 - takes;
      reach -= met.far;
      d = normalize(past - from);
      passed++;
    }
#ifdef MIRRORS
    else if (silver >= 0) {
      d = reflect(-v, n);
      d.y = silver == 0 ? abs(d.y) : -abs(d.y);
      through *= plate.leaves;
      passed++;
      shown = 2;
    }
#endif
    else {
      clear = clear && k == passed;
      float w = 1.0;
      vec3 h = n;
      vec2 mine = fract(shift + r + float(k) * vec2(0.31, 0.67));
      // Of the lamps' gleam on a floor a matt wall has no picture, nor has oak: one ray in hundreds would find it, and leave a white dot on a dark wall.
      if (gleamRough <= 0.0 && k < passed + 2 && k < 4 && rough > (uRest > 0.5 ? ${f(POLISHED)} : 0.06) && rough < 0.46 && !(matt && soft > 0.3)) {
        gleamP = p; gleamV = v; gleamN = n; gleamRough = rough; gleamF0 = f0; gleamTall = upright; gleamWide = cone; gleamR = mine; gleamed = through * uMirrored;
        dust = k > passed ? -1.0 : -0.5;  // on a thing that was met, by way of a dull one or in a mirror
      }
      if (laid) break;
      if (uRest > 0.5) h = facet(v, n, rough, mine, w);
      d = reflect(-v, h);
      if (dot(d, n) <= 0.0) break;
      d = normalize(d + fn * max(0.02 - dot(d, fn), 0.0));
      through *= uRest > 0.5 ? fresnel(f0, max(dot(v, h), 0.0)) * w : vec3(sends(f0, rough * sqrt(upright), clamp(dot(n, v), 0.0, 1.0)));
    }
    if (max(through.x, max(through.y, through.z)) < 0.002) break;
    mirrored = clear && silver >= 0;
    if (!again) from = p + n * 0.0006;
  }
#endif
  // The programs that follow rays come a few seconds after the others: until then a thing that mirrors is drawn by those, and what it mirrors comes in softly.
  if (comes) sum = mix(before, sum, uMirrored);
  if ((SENDS || THING || HUNG) && gleamRough > 0.0) {
    upright = gleamTall;
    vec3 lamps;
    if (uRest > 0.5) lamps = gleam(gleamP, gleamV, gleamN, gleamRough, gleamF0, fract(gleamR.yx + 0.29)); else lamps = gleams(gleamP, gleamV, gleamN, gleamRough, gleamF0, gleamWide);
    // A frame shines under its lamp, but its bars are narrow: few rays from a dull floor find them, and each would stay as a speck.
    if (dust < -0.7) lamps = held(lamps, uUsual * mix(60.0, 0.35, smoothstep(0.03, 0.08, s.rough)));
    if (dust > 0.0) dusted = held(dust * lamps, 0.06 * uUsual);
#ifdef DULL
    else if (dust == 0.0) outGleam = min(lamps / max(sent, 0.01), vec3(400.0));  // how much of it is seen is the large picture's to say, too
#endif
    else {
      // Gold leaf is laid in squares and rubbed by hand, so a lamp's gleam on it breaks up: an even round would burn along half its length.
#ifdef BARS
      if (dust == 0.0 && s.f0 > 0.3) lamps = held(lamps, 5.0 * uUsual);
#elif defined(FOLLOWS) && defined(SUITED)
      if (dust == 0.0 && OF == ${id("frame")} && s.f0 > 0.3) lamps = held(lamps, 5.0 * uUsual);
#endif
      sum += gleamed * lamps;
    }
  }

#ifdef DULL
  // Only what the floor mirrors: its own light stands in the large picture, and how much of what it mirrors a mirror floor lets one see.
  outColor = vec4(min(sum / max(coat, 0.01), vec3(200.0)), 1.0);
  outFar = vec2(min(SILVERY ? off : reach, 60.0), max(s.rough, sqrt(plate.spreads)));
  handOver();
#else
  if (STRAYS) upright = OF == ${id("floor")} ? TALL : 1.0;
  itself += dusted;
  calm += itself;
  sum += itself;
  if (SENDS && uRest > 0.5 && looked && (!lies || found)) for (int j = 0; j < 8; j++) {
    float w;
    vec3 h = facet(V, s.n, s.rough, fract(shift.yx + mod(uFrame * 8.0 + float(j) + 1.0, 4096.0) * vec2(0.7548776662, 0.5698402910)), w), way = reflect(-V, h);
    if (dot(way, s.n) > 0.0) sum += 0.125 * w * gloss * fresnel(s.f0, max(dot(V, h), 0.0)) * sunAlong(start, way);
  }
  vec3 all = even ? pressedAbout(calm, sum) : pressed(min(sum, vec3(200.0)));
  // The fourth number: how much of the dot looks out through glass, and below nothing how much of a lit strip is in it.
  outColor = vec4(all, pane ? 1.0 : -min(lines, 1.0));
#if defined(GARDEN) && !defined(WORK) && !defined(WALLS) && !defined(MIRRORS)
  if (window_ && uGardenLit.w < 0.0) {
    // The second pane from the far wall is the one that opens. A mirror would show the window without it, so a room with one has none.
    // How light its metal is the garden's fourth number tells, as many millionths (photo-garden.ts).
    vec2 bar = sashAt(0.5 * vDisc * vSize, V.zy / -V.x, 0.5 * vSize - vec2(${f(WINDOW.wide / 2)}, ${f(PROFILE.foot + PROFILE.step)}), floor((vPlace.z - uWalls[0].z) / vSize.x) == 1.0 ? ${f(SASH.wide)} : 0.0, wide);
    outColor = mix(outColor, vec4(pressed(vec3(-1e4 * uGardenLit.w * uUsual * bar.y)), 0.0), bar.x);
  }
#endif
#endif
#endif
}`;

/** How much wall round a sticker is drawn with it, in metres: its shadow falls there. */
const ROUND_STICKER = "0.008";
/** Stickers (MANY) and lettering: flat on a wall, in the light that wall has behind them. */
export const LETTERS_VERTEX = /* glsl */ `
in vec3 position;
in vec2 uv;
#ifdef MANY
in mat4 instanceMatrix;
flat out vec2 vSize;
#endif
uniform mat4 projectionMatrix, viewMatrix, modelMatrix;
#ifdef MIRRORS
uniform int uIn;                     // the mirror they are seen in: 0 the floor, 1 the ceiling; -1 for the letters themselves
uniform vec2 uHigh;
uniform vec3 uEye;
uniform float uFrame;
precision highp int;
precision highp sampler2D;
${DICE}${PLATES_LIE}
#endif
centroid out vec3 vPlace;
out vec2 vUv;
flat out vec3 vWay;
void main() {
  mat4 m = modelMatrix;
  vec3 at = position;
  vUv = uv;
#ifdef MANY
  m = m * instanceMatrix;
  vSize = vec2(length(m[0].xyz), length(m[1].xyz));
  vec2 more = 1.0 + 2.0 * ${ROUND_STICKER} / vSize;
  at.xy *= more;
  vUv = (uv - 0.5) * more + 0.5;
#endif
  vec4 p = m * vec4(at, 1.0);
  vPlace = p.xyz;
  vWay = normalize(mat3(m) * vec3(0.0, 0.0, 1.0));
#ifdef MIRRORS
  float high = uIn == 0 ? 0.0 : uHigh.y;
  if (uIn >= 0) {
    // As the mirror they are seen in lies there.
    vec3 n = vec3(0.0, uIn == 0 ? 1.0 : -1.0, 0.0), on = mix(uEye, vec3(p.x, 2.0 * high - p.y, p.z), (uEye.y - high) / (uEye.y + p.y - 2.0 * high));
    // At rest they stray from picture to picture as all else does that is seen in it (0: on the move). One picture alone shows what bends them so finely as creases.
    vec2 lean = slopeOf(uIn, on.xz, min(uFrame, 1.0)) + strays(uFrame > 0.0 ? uIn == 0 ? ROUGH_FLOOR : ROUGH_CEILING : 0.0, alike(uFrame));
    vec3 leans = n + vec3(lean.x, 0.0, lean.y);
    p.xyz -= 2.0 * dot(p.xyz - on, leans) * leans;
  }
#endif
  gl_Position = projectionMatrix * viewMatrix * p;
#ifdef MIRRORS
  if (uIn >= 0) {
    // Seen as far beyond the mirror as they hang before it, but drawn as near as the mirror itself lies there, or it would hide them.
    vec4 on = projectionMatrix * viewMatrix * vec4(mix(uEye, p.xyz, (high - uEye.y) / (p.y - uEye.y)), 1.0);
    gl_Position.z = (on.z / on.w - 4e-5) * gl_Position.w;
  }
#endif
}`;
export const LETTERS_FRAGMENT = /* glsl */ `
#define LETTERS 1
${PHOTO_COMMON}
centroid in vec3 vPlace;
in vec2 vUv;
flat in vec3 vWay;
out vec4 outColor;
uniform sampler2D uMap;
uniform vec3 uTint;
#ifdef MIRRORS
uniform int uIn;
#endif
#ifdef MANY
flat in vec2 vSize;
// How far outside a sticker a place is: a pill with round ends (textures.ts, sticker).
float outside(vec2 q) { return length(vec2(max(abs(q.x) - 0.5 * vSize.x + 0.5 * vSize.y, 0.0), q.y)) - ${f(0.5 - STICKER.clear)} * vSize.y; }
#endif
${PAST}
void main() {
#ifdef MANY
  // Its picture is clear, and black, round the pill: what is read of it stays a little inside.
  vec4 own = texture(uMap, clamp(0.5 + (vUv - 0.5) * (1.0 - 0.06 * vSize.y / vSize), 0.0, 1.0));
  vec2 q = (vUv - 0.5) * vSize;
  float dot_ = distance(uEye, vPlace) * uDot, off = outside(q);
  // Paper stuck on by hand: it lies close along its middle and stands off by a hair at its edge, where it has a thin shadow, most under it.
  own.a = 1.0 - smoothstep(-0.5 * dot_, 0.5 * dot_, off);
  float under = 0.42 * (1.0 - smoothstep(-0.0012, 0.0010 + dot_, outside(q + vec2(0.0, 0.0011)))) + 0.22 * exp(-max(off, 0.0) / 0.0016);
  float shade = (1.0 - own.a) * under, all = own.a + shade;
  // Its rim is as thick as paper: lit from over it, dark beneath.
  float rim = (1.0 - smoothstep(0.0, max(0.0006, 1.2 * dot_), -off)) * min(1.0, 0.0006 / max(dot_, 0.0006));
  own.rgb *= (0.985 + 0.03 * field(q * 2600.0, 1.0)) * (1.0 + 0.28 * rim * clamp(q.y / (0.35 * vSize.y), -1.0, 1.0));
  own = vec4(own.rgb * own.a / max(all, 1e-4), all);
#else
  float blurs = 0.0;
#ifdef MIRRORS
  // On a walk a mirror shows them in one look, blurred as wide as most of the looks at rest stray (strays() is half as dense at 0.64 of its measure, and turned by twice as much): the more, the larger the
  // part of the way that lies beyond the mirror.
  if (uIn >= 0 && uFrame <= 0.0) { vec2 way = abs(vec2(uEye.y, vPlace.y) - (uIn == 0 ? 0.0 : uHigh.y)); blurs = log2(1.0 + 2.6 * (uIn == 0 ? ROUGH_FLOOR : ROUGH_CEILING) / uDot * way.y / (way.x + way.y)); }
#endif
  vec4 own = texture(uMap, vUv, blurs);
#endif
  if (own.a < 0.004) discard;
  Met met;
  vec3 L = vec3(0.6 * uUsual), leaves = vec3(1.0), stone = vec3(0.0);
  float wide = distance(uEye, vPlace) * uDot, pale = 0.0;
#ifdef MIRRORS
  if (uIn >= 0) {
    // In a mirror: from where it is met, the way on to the wall has to be free. And where the ceiling is open there is none: they stood in the sky there.
    float high = uIn == 0 ? 0.0 : uHigh.y, down = abs(uEye.y - high) + abs(vPlace.y - high);
    vec3 on = mix(uEye, vec3(vPlace.x, 2.0 * high - vPlace.y, vPlace.z), abs(uEye.y - high) / down), n = vec3(0.0, uIn == 0 ? 1.0 : -1.0, 0.0), d = vPlace - on;
    float far = length(d), c = clamp(dot(d, n) / far, 0.03, 1.0);
    if (uIn == 1 && mirrorOf(${id("ceiling")}, on, n) < 0 || hidden(on) || meets(on + n * 0.0006, d / far, far - 0.01, true, met)) discard;
    wide = (distance(uEye, on) + far) * uDot;
    leaves = leavesOf(uIn, on.xz, c, max(fwidth(on.xz), vec2(wide)));
    // As pale as the wall they lie on is there, and over a poured floor's own stone, as a ray finds it (PHOTO_FRAGMENT): with neither they stood in it as if cut out of it.
    pale = MILKY;
    if (SILVERED && uIn == 0) { pale = palesOf(far); stone = vec3(0.006) + stoneOf(on.xz, c); }
  } else
#endif
  if (hidden(vPlace)) discard;
  if (meets(vPlace + vWay * 0.004, -vWay, 0.06, false, met)) {
    vec4 lit = pieceDot(met.piece, 4);
    L = lightAt(lit.xy + lit.zw * met.st) + spotsAt(vPlace, vWay, pieceDot(met.piece, 5), -1, wide);
  }
  float straight;
  L += uSunLit * sunHere(vPlace, vWay, wide, vec2(0.0), true, straight);
  own.rgb *= uTint;
#ifndef MANY
  // Letters cut from matt film and rubbed on by hand. Aslant they shine more than the paint round them, and nowhere quite evenly: a roller painted the wall they lie on, and here and there a little
  // air was left under them. Their upper edges, a tenth of a millimetre high, hold a hairline of the light that comes from above; but a dot of their picture is wider than that, and so has its share.
  vec2 q = vUv * vec2(3.6, 1.0);
  float shine = (0.02 + 0.24 * pow(1.0 - clamp(dot(normalize(uEye - vPlace), vWay), 0.0, 1.0), 4.0)) * (0.55 + 0.9 * field(q * 9.0, 5.0) + 0.7 * smoothstep(0.88, 0.95, field(q * 26.0, 6.0)));
  own.rgb += shine + max(own.a - texture(uMap, vUv + vec2(0.0, 1.0 / float(textureSize(uMap, 0).y))).a, 0.0) * 0.0003 / max(wide, 0.0024);
#endif
  outColor = vec4(pressed(mix(own.rgb * L * uHeld, 0.62 * min(L, vec3(uUsual)), pale) * leaves + stone * L), own.a);
}`;
