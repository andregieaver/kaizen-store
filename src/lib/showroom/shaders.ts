// The room's shaders: the GLSL each surface is drawn with, as strings three.js compiles. The uniforms they name are filled by the
// room (`room.ts`); nothing here runs in JavaScript.

import { BLIND, CLOUD_HIGH, RAIL_OFFSET, RAIL_WIDE, SEAT_HIGH } from "./options";

// One flat shape used for both painted lights and painted shadows: it is told its own size in metres so the
// softness stays the same whatever the size of the work behind it.
export const DECAL_VERTEX = `
attribute vec2 aQuad;
attribute vec4 aShape;
varying vec2 vP;
varying vec2 vUv;
varying vec4 vShape;
varying float vWorldY;
void main() {
  vUv = uv;
  vP = (uv - 0.5) * aQuad;
  vShape = aShape;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorldY = world.y;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

// The shadow a frame (or a bench) throws on the surface behind it: a tight dark edge and a wide soft one.
// A lamp behind the frame, or under the bench, takes most of that shadow away: `uShare` is what is left of
// a frame's and of a bench's.
export const SHADOW_FRAGMENT = `
uniform float uStrength;
uniform vec2 uShare;
uniform float uSide;
varying vec2 vP;
varying vec4 vShape;
varying float vWorldY;
float box(vec2 p, vec2 b) {
  vec2 d = abs(p) - b;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
void main() {
  if (vWorldY * uSide < 0.0) discard;
  float near = box(vP - vec2(0.0, vShape.z), vShape.xy);
  float far = box(vP - vec2(0.0, vShape.w), vShape.xy);
  float a = 0.6 * (1.0 - smoothstep(0.0, 0.03, near)) + 0.4 * (1.0 - smoothstep(0.0, vShape.w < 0.0 ? 0.13 : 0.3, far));
  gl_FragColor = vec4(0.035, 0.03, 0.025, a * uStrength * (vShape.w < 0.0 ? uShare.x : uShare.y));
}`;

// The garden as a mirror indoors shows it through the window wall. The garden hands the room a picture of
// itself taken six ways from just outside the glass; a mirrored ray is followed on from the glass to the
// ground out there (or a long way off) and that place is looked up in the picture, so the terrace, the pool
// and the trees are mirrored where they stand. The mullions and the head stand dark before it.
export const BLIND_PARS = `
#ifndef BLIND_PARS_IN
#define BLIND_PARS_IN
uniform vec4 uBlind;      // the blinds: where their row stands (x), where the first slat hangs (z), how far apart they hang, half a slat's width (0: there are none)
uniform vec4 uBlindTurn;  // how they are turned (cos, sin), how much light the cloth lets through, how high they reach
uniform vec4 uBlindLight; // what gets past them: of the sky's light between the slats, of the sun's patch on the floor, of the sun through the cloth, of the sky's light through and off the cloth
uniform vec3 uBlindTint;  // the colour the window's light takes from the cloth
uniform vec3 uBlindSeen;  // the slats as a mirror shows them
// How much of a line gets between the slats: it crosses their row at z and leans so (z for each x). A slat
// turned by an angle hides the row for half its width times | sin - cos * lean | either side of where it
// hangs. soft: how blurred the line is there, in metres; stripes finer than that run together.
float blindGap( float z, float lean, float soft ) {
  if ( uBlind.w <= 0.0 ) return 1.0;
  float shut = uBlind.w * abs( uBlindTurn.y - uBlindTurn.x * lean );
  float clear = clamp( 1.0 - 2.0 * shut / uBlind.z, 0.0, 1.0 );
  float off = abs( mod( z - uBlind.y + 0.5 * uBlind.z, uBlind.z ) - 0.5 * uBlind.z );
  float edge = max( soft, 0.0004 );
  return mix( smoothstep( shut - edge, shut + edge, off ), clear, smoothstep( 0.16, 0.45, edge / uBlind.z ) );
}
// A corner window's own blinds (D1072): a row before each pane, turned together and by themselves.
uniform vec4 uCornerBlind; // how they are turned (cos, sin), half a slat's width (0: there are none), how much of the sun their cloth lets through
uniform vec4 uCornerRows;  // how far from the corner a row's slats start, and how far apart they hang: of a row that runs to the corner (x, y) and of one that stops short of the row it meets (z, w)
uniform float uCornerDim;  // what they keep out of the sky's light
// The same question as blindGap() asks, of one of those rows (x, y of the two above). A line crosses the row
// so far from the corner, measured along the row, and leans so: along the row, away from the corner, for
// each metre it goes out towards the glass.
float cornerGap( float along, float lean, float soft, vec2 row ) {
  if ( uCornerBlind.z <= 0.0 ) return 1.0;
  float shut = uCornerBlind.z * abs( uCornerBlind.y - uCornerBlind.x * lean );
  float clear = clamp( 1.0 - 2.0 * shut / row.y, 0.0, 1.0 );
  float off = abs( mod( along - row.x, row.y ) - 0.5 * row.y );
  float edge = max( soft, 0.0004 );
  return mix( smoothstep( shut - edge, shut + edge, off ), clear, smoothstep( 0.16, 0.45, edge / row.y ) );
}
#endif`;

// A showroom of two rooms: the second stands as the first does seen in a mirror across the middle of the
// passage. Whatever is written for the first room's glass serves the second room's by that: a place there is
// asked about as its mirror image (z turned about that line), with the second room's own glass.
export const ROOMS_PARS = `
#ifndef ROOMS_PARS_IN
#define ROOMS_PARS_IN
uniform vec2 uRooms; // the middle of the passage (the second room lies north of it), and the middle of the second room's floor
#endif`;

export const GARDEN_SEEN = `
${BLIND_PARS}
${ROOMS_PARS}
uniform samplerCube uSeenGarden;
uniform vec4 uSeenGardenAt; // where the garden's picture was taken, and how fine it is (0: there is none, 1: 512 dots a side, 2: 1,024)
uniform vec4 uSeenGlass;    // the first room's east wall: where it stands (x), from where to where it runs (z), its height
uniform vec3 uSeenBars;     // a pane's width, half a mullion's width, the height of the head
uniform vec2 uSeenOut;      // whether that wall is a window, and whether the second room's east wall is
// on: the place on the glass; soft: metres of blur for each metre; blur: metres of blur at the glass.
vec3 gardenSeen( vec3 on, vec3 way, float soft, float blur ) {
  float reach = way.y < -0.0005 ? min( on.y / -way.y, 45.0 ) : 45.0;
  vec3 there = on + way * reach;
  float fine = max( uSeenGardenAt.w, 1.0 );
  vec3 garden = textureLod( uSeenGarden, there - uSeenGardenAt.xyz, log2( max( soft, 0.0031 / fine ) * 326.0 * fine ) ).rgb;
  // The second room's glass, asked about as the first room's (ROOMS_PARS).
  float turn = on.z > uRooms.x ? 1.0 : -1.0;
  float along = turn > 0.0 ? on.z : 2.0 * uRooms.x - on.z;
  float bar = abs( mod( along - uSeenGlass.y + 0.5 * uSeenBars.x, uSeenBars.x ) - 0.5 * uSeenBars.x );
  float glass = smoothstep( uSeenBars.y - blur, uSeenBars.y + blur, bar ) * smoothstep( -blur, blur, uSeenGlass.w - uSeenBars.z - on.y );
  vec3 shown = mix( vec3( 0.012 ), garden, glass );
  // Blinds hang inside the glass: the mirror shows the garden between their slats.
  if ( uBlind.w > 0.0 && way.x > 0.001 ) {
    float lean = turn * way.z / way.x;
    shown = mix( uBlindSeen, shown, blindGap( along - ( uSeenGlass.x - uBlind.x ) * lean, lean, blur + 0.003 ) );
  }
  return shown;
}`;

// What a mirror in a room shows: a ray from a place in the room is followed to the room's own box, and what
// it meets there is given back. That is the skylight in the ceiling, the LED strip where the walls meet the
// ceiling with its wash beside it, and the plain tones of wall, ceiling and floor. The glass over a work
// and a wall painted in gloss both mirror the room this way, so nothing is drawn twice for either.
export const ROOM_SEEN = `
uniform vec3 uSeenSky;
uniform vec3 uSeenLine;
uniform vec3 uSeenWash;
uniform vec3 uSeenWall;
uniform vec3 uSeenCeiling;
uniform vec3 uSeenFloor;
uniform vec3 uSeenRoom;
uniform vec3 uSeenOutHigh;
uniform vec3 uSeenOutLow;
${GARDEN_SEEN}
// The LED strip's wash on what is beside it, so far from the strip.
float seenWash( float off ) {
  return 0.5 * exp( -off / 0.09 ) + 0.75 * ( 0.1156 / ( 0.1156 + off * off ) ) + 0.12 * exp( -off / 1.3 );
}
// The strip itself, seen so blurred: wider and fainter the more blurred it is.
float seenLine( float off, float blur ) {
  float wide = max( 0.028, blur );
  return ( 1.0 - smoothstep( 0.0, wide, off - 0.014 ) ) * ( 0.028 / wide );
}
// The room a place is in: the middle of its floor. A second room lies beyond the passage, to the north.
vec2 seenMiddle( float z ) {
  return vec2( 0.0, z > uRooms.x ? 0.0 : uRooms.y );
}
// soft: how blurred the mirror is, as metres of blur for each metre the ray travels.
vec3 roomSeen( vec3 from, vec3 way, float soft ) {
  vec2 middle = seenMiddle( from.z );
  vec3 at = from - vec3( middle.x, 0.0, middle.y );
  vec3 high = vec3( uSeenRoom.x * 0.5, uSeenRoom.y, uSeenRoom.z * 0.5 );
  vec3 low = vec3( -high.x, 0.0, -high.z );
  at = clamp( at, low + 0.001, high - 0.001 );
  vec3 safe = mix( vec3( -1.0 ), vec3( 1.0 ), step( 0.0, way ) ) * max( abs( way ), vec3( 0.00001 ) );
  vec3 reach = ( mix( low, high, step( 0.0, way ) ) - at ) / safe;
  float far = max( 0.0, min( reach.x, min( reach.y, reach.z ) ) );
  vec3 hit = at + way * far;
  // Never sharper than the screen can show: a strip thinner than a pixel would glitter as the visitor moves.
  vec3 pixel = fwidth( hit );
  float blur = max( soft * far, max( pixel.x, max( pixel.y, pixel.z ) ) );
  vec2 toWall = high.xz - abs( hit.xz );
  float down = high.y - hit.y;
  if ( reach.y <= min( reach.x, reach.z ) ) {
    if ( way.y < 0.0 ) return uSeenFloor;
    float edge = min( toWall.x, toWall.y );
    vec2 inGlass = vec2( 0.18 * uSeenRoom.x, 0.31 * uSeenRoom.z ) - abs( hit.xz );
    float glass = smoothstep( -blur, blur, inGlass.x ) * smoothstep( -blur, blur, inGlass.y );
    return mix( uSeenCeiling + uSeenWash * seenWash( edge ), uSeenSky, glass ) + uSeenLine * seenLine( edge, blur );
  }
  // A room's east wall may be glass: a mirror shows the garden through it. Until the garden has
  // handed over its picture, its sky's colour, and its ground's lower down.
  if ( ( from.z > uRooms.x ? uSeenOut.x : uSeenOut.y ) > 0.5 && way.x > 0.0 && reach.x <= reach.z ) {
    if ( uSeenGardenAt.w < 0.5 ) return mix( uSeenOutLow, uSeenOutHigh, smoothstep( -0.03, 0.1, way.y ) );
    return gardenSeen( hit + vec3( middle.x, 0.0, middle.y ), way, soft, blur + 0.0005 );
  }
  return uSeenWall + uSeenWash * seenWash( down ) + uSeenLine * seenLine( down, blur );
}`;

// What comes in through the window wall: the sky's light, more of it the more of the glass a place sees, and
// the sun itself, in patches between the shadows of the mullions and of whatever stands in the garden.
export const WINDOW_PARS = `
${ROOMS_PARS}
uniform vec4 uWindow;       // the first room's east wall: where it stands (x), from where to where it runs (z), and the height of its glass; no window when that is 0
uniform vec4 uWinBars;      // a pane's width, half a mullion's shadow, the height of the head; 1 where no post stands at the south end
uniform vec4 uGlass2;       // the second room's glass: the height of its window wall (0: none), 1 where no post stands at that wall's north end, the height of its corner windows (0: none), what its blinds let past of the sun's patch on the floor
uniform vec3 uWinSunWay;
uniform vec3 uWinSun;
uniform vec3 uWinSky;
uniform vec3 uWinGround;
uniform vec3 uWinBounce;    // what the floor throws back where the sun lies on it
uniform sampler2D uWinShade;  // the garden's picture of the sun's light on the glass: how much comes through each place (red), how far the shadows there give to the wind (green)
uniform vec2 uWinShadeSize;   // whether there is one (y)
uniform vec2 uWinShadeOn;     // the stretch of the east wall that picture is of: from where to where it runs (z)
uniform vec4 uWinWind;        // the garden's wind and its clock: its shadows sway on the room's floor as they do on the terrace
uniform float uWinTime;
uniform vec4 uCorners;     // the first room's west wall (x), its east wall (x), its south wall (z) and the height of its corner windows' glass; none when that is 0
uniform vec4 uCornerWide;  // how far the glass runs: the west corner's along the south wall and along the west wall, the east corner's along the south wall and along the east wall
uniform vec4 uCornerWide2; // the same for the second room's corners, along its north wall and along its side walls
${BLIND_PARS}
// The glass of the room a place is in (ROOMS_PARS): winRoom() is asked first, sets these and gives the place
// back as it is asked about from then on; winTurn() does the same for a direction.
vec4 wWindow;     // uWindow, with the height of this room's window wall
float wNoPost;    // 1 where no post stands at the window wall's outer end
vec4 wCorners;    // uCorners, with the height of this room's corner windows
vec4 wCornerWide;
vec3 wSunWay;     // the sun's way as it stands to the place asked about
float wTurn;      // -1 in the second room
float wBlindSun;  // what the blinds let past of the sun's patch on the floor: the sun meets each room's slats its own way
vec3 winRoom( vec3 p ) {
  if ( p.z > uRooms.x ) {
    wTurn = 1.0;
    wBlindSun = uBlindLight.y;
    wWindow = uWindow;
    wNoPost = uWinBars.w;
    wCorners = uCorners;
    wCornerWide = uCornerWide;
    wSunWay = uWinSunWay;
    return p;
  }
  wTurn = -1.0;
  wBlindSun = uGlass2.w;
  wWindow = vec4( uWindow.xyz, uGlass2.x );
  wNoPost = uGlass2.y;
  wCorners = vec4( uCorners.xyz, uGlass2.z );
  wCornerWide = uCornerWide2;
  wSunWay = vec3( uWinSunWay.xy, -uWinSunWay.z );
  return vec3( p.xy, 2.0 * uRooms.x - p.z );
}
vec3 winTurn( vec3 n ) {
  return vec3( n.xy, wTurn * n.z );
}
// What the slats let through of the window's light to a place. Near them it comes from every side; far
// into the room it comes most from where the slats are turned that place's way.
float blindPass( vec3 p ) {
  if ( uBlind.w <= 0.0 || p.x > uBlind.x ) return 1.0;
  float from = max( uBlind.x - p.x, 0.1 );
  vec4 along = mix( vec4( wWindow.y ), vec4( wWindow.z ), vec4( 0.1, 0.37, 0.63, 0.9 ) ) - p.z;
  vec4 gap = clamp( 1.0 - 2.0 * uBlind.w * abs( uBlindTurn.y - uBlindTurn.x * along / from ) / uBlind.z, 0.0, 1.0 );
  vec4 weigh = 1.0 / ( from * from + along * along );
  float turned = dot( gap, weigh ) / dot( weigh, vec4( 1.0 ) );
  return mix( uBlindLight.x, turned, 0.7 * smoothstep( 0.6, 3.0, from ) ) + uBlindLight.w;
}
// The garden's own gGust and gDrift (garden-shaders.ts), word for word but for the names.
float winGust( vec2 p ) {
  vec2 q = p * 0.05 - uWinWind.xy * uWinTime * 0.17;
  float a = sin( q.x * 1.9 + 1.3 * sin( q.y * 1.1 + uWinTime * 0.07 ) );
  float b = sin( dot( q, vec2( 0.8, 1.7 ) ) * 1.3 + 2.0 );
  return clamp( 0.5 + 0.3 * a + 0.2 * b, 0.0, 1.0 );
}
vec2 winDrift( vec2 p, float layer ) {
  float force = uWinWind.z * ( 0.25 + 0.75 * winGust( p ) );
  float own = sin( p.x * 0.83 + layer * 2.1 ) + sin( p.y * 1.07 - layer * 1.3 );
  float lean = force * ( 0.8 + 0.2 * sin( uWinTime * 1.1 + own * 1.6 + p.x * 0.21 ) ) - uWinWind.z * 0.5;
  vec2 moved = uWinWind.xy * lean * 0.5;
  moved += vec2( -uWinWind.y, uWinWind.x ) * sin( uWinTime * 1.9 + own * 2.3 + p.y * 0.6 ) * force * 0.13;
  moved += force * 0.02 * vec2( sin( uWinTime * 5.3 + p.x * 4.1 + p.y * 2.7 + layer * 3.0 ), cos( uWinTime * 4.7 - p.x * 2.3 + p.y * 4.9 + layer * 5.0 ) );
  return moved;
}
float winEdge( vec3 a, vec3 b, vec3 n ) {
  vec3 c = cross( a, b );
  float l = length( c );
  return l < 0.00001 ? 0.0 : acos( clamp( dot( a, b ), -1.0, 1.0 ) ) * dot( c / l, n );
}
// How much of the window a place sees, facing n: the whole sky over an open field would be 1.
float winSeen( vec3 p, vec3 n ) {
  if ( p.x > wWindow.x - 0.02 ) return 0.0;
  vec3 a = normalize( vec3( wWindow.x, 0.0, wWindow.y ) - p );
  vec3 b = normalize( vec3( wWindow.x, 0.0, wWindow.z ) - p );
  vec3 c = normalize( vec3( wWindow.x, wWindow.w, wWindow.z ) - p );
  vec3 d = normalize( vec3( wWindow.x, wWindow.w, wWindow.y ) - p );
  return max( 0.0, ( winEdge( a, d, n ) + winEdge( d, c, n ) + winEdge( c, b, n ) + winEdge( b, a, n ) ) * 0.1591549 ) * blindPass( p );
}
// The sun lies on the floor in a long patch beside the glass: the window laid down along the sun's way. That
// patch is the brightest thing in the room, and it lights the ceiling over it and the walls beside it. This
// is how much of it a place sees, facing n.
float winPatch( vec3 p, vec3 n ) {
  if ( wSunWay.y < 0.05 || wSunWay.x < 0.03 ) return 0.0;
  vec3 lay = wSunWay * ( ( wWindow.w - uWinBars.z ) / wSunWay.y );
  float far = wWindow.x - lay.x;
  vec3 a = vec3( wWindow.x, 0.0, wWindow.y );
  vec3 b = vec3( wWindow.x, 0.0, wWindow.z );
  vec3 c = vec3( far, 0.0, clamp( wWindow.z - lay.z, wWindow.y, wWindow.z ) );
  vec3 d = vec3( far, 0.0, clamp( wWindow.y - lay.z, wWindow.y, wWindow.z ) );
  a = normalize( a - p );
  b = normalize( b - p );
  c = normalize( c - p );
  d = normalize( d - p );
  return min( abs( winEdge( a, b, n ) + winEdge( b, c, n ) + winEdge( c, d, n ) + winEdge( d, a, n ) ) * 0.1591549, 1.0 ) * wBlindSun;
}
// How much of the sun reaches a place past the glass, the mullions and the garden, with no blinds hung.
float winSunBare( vec3 p ) {
  if ( wSunWay.x < 0.03 ) return 0.0;
  float t = ( wWindow.x - p.x ) / wSunWay.x;
  if ( t < 0.0 ) return 0.0;
  vec3 hit = p + wSunWay * t;
  // The sun is a disc: the further a shadow falls, the softer its edge.
  float soft = 0.004 + t * 0.006;
  float lit = smoothstep( -soft, soft, wWindow.w - uWinBars.z - hit.y ) * smoothstep( -soft, soft, hit.z - wWindow.y ) * smoothstep( -soft, soft, wWindow.z - hit.z );
  if ( lit < 0.001 ) return 0.0;
  float bar = abs( mod( hit.z - wWindow.y + 0.5 * uWinBars.x, uWinBars.x ) - 0.5 * uWinBars.x );
  if ( wNoPost > 0.5 && hit.z > wWindow.z - 0.5 * uWinBars.x ) bar = 1.0;
  lit *= smoothstep( uWinBars.y - soft, uWinBars.y + soft, bar );
  if ( uWinShadeSize.y > 0.5 ) {
    // What stands in the garden: read from its picture of the light on the glass, where this ray crosses it.
    // The picture is of the wall as it stands: the place is looked up where it really is.
    vec2 pane = vec2( uWinShadeOn.y - uWinShadeOn.x, wWindow.w );
    vec2 at = vec2( ( wTurn > 0.0 ? hit.z : 2.0 * uRooms.x - hit.z ) - uWinShadeOn.x, hit.y ) / pane;
    vec2 here = texture2D( uWinShade, at ).rg;
    float sun = here.r;
    if ( here.g > 0.004 ) {
      // The wind moves a shadow over the ground: it crosses the glass moved along it and up it, by as much
      // as the sun's way has it. Reckoned at the ground this ray lands on, as the garden does for its own.
      vec2 lands = vec2( p.x, wTurn > 0.0 ? p.z : 2.0 * uRooms.x - p.z ) - uWinSunWay.xz * ( max( p.y, 0.0 ) / max( uWinSunWay.y, 0.2 ) );
      vec3 way = uWinSunWay / max( uWinSunWay.x, 0.25 );
      vec2 a = winDrift( lands, 0.0 ) * here.g;
      vec2 b = winDrift( lands, 1.0 ) * here.g;
      sun = 0.5 * ( texture2D( uWinShade, at - vec2( a.y - a.x * way.z, -a.x * way.y ) / pane ).r + texture2D( uWinShade, at - vec2( b.y - b.x * way.z, -b.x * way.y ) / pane ).r );
    }
    lit *= sun;
  }
  // Glass keeps a little of what passes through it.
  return lit * 0.88;
}
// How much of the sun reaches a place in the room: between the slats of the blinds it comes in stripes,
// sharp beside them and run together far from them, and a little of it comes through their cloth.
float winSun( vec3 p ) {
  float t = ( uBlind.x - p.x ) / max( wSunWay.x, 0.03 );
  float crossed = p.z + wSunWay.z * t;
  // Seen from far off or along the floor the stripes are finer than a dot of the picture: they run together.
  float fine = fwidth( crossed );
  float lit = winSunBare( p );
  if ( uBlind.w <= 0.0 || lit < 0.001 || p.x > uBlind.x ) return lit;
  float between = blindGap( crossed, wSunWay.z / max( wSunWay.x, 0.03 ), 0.0012 + t * 0.0052 + 0.55 * fine );
  return lit * ( between + ( 1.0 - between ) * uBlindLight.z );
}
// A corner window: glass along the end of the room's end wall and of the side wall that meets it, the two
// panes joined with no post between them. The sky's light comes in through it as through the window wall, and
// the sun stands in the south-east, so it lies on the floor inside each pane it reaches.
// How much of a pane of glass a place sees, facing n. Its corners are named as seen from inside the room:
// bottom left, top left, top right, bottom right.
float winQuad( vec3 p, vec3 n, vec3 a, vec3 b, vec3 c, vec3 d ) {
  a = normalize( a - p );
  b = normalize( b - p );
  c = normalize( c - p );
  d = normalize( d - p );
  return max( 0.0, ( winEdge( a, b, n ) + winEdge( b, c, n ) + winEdge( c, d, n ) + winEdge( d, a, n ) ) * 0.1591549 );
}
float cornerSeen( vec3 p, vec3 n ) {
  float seen = 0.0;
  float h = wCorners.w;
  float s = wCorners.z;
  if ( wCornerWide.x > 0.0 ) seen += winQuad( p, n, vec3( wCorners.x + wCornerWide.x, 0.0, s ), vec3( wCorners.x + wCornerWide.x, h, s ), vec3( wCorners.x, h, s ), vec3( wCorners.x, 0.0, s ) );
  if ( wCornerWide.y > 0.0 ) seen += winQuad( p, n, vec3( wCorners.x, 0.0, s ), vec3( wCorners.x, h, s ), vec3( wCorners.x, h, s - wCornerWide.y ), vec3( wCorners.x, 0.0, s - wCornerWide.y ) );
  if ( wCornerWide.z > 0.0 ) seen += winQuad( p, n, vec3( wCorners.y, 0.0, s ), vec3( wCorners.y, h, s ), vec3( wCorners.y - wCornerWide.z, h, s ), vec3( wCorners.y - wCornerWide.z, 0.0, s ) );
  if ( wCornerWide.w > 0.0 ) seen += winQuad( p, n, vec3( wCorners.y, 0.0, s - wCornerWide.w ), vec3( wCorners.y, h, s - wCornerWide.w ), vec3( wCorners.y, h, s ), vec3( wCorners.y, 0.0, s ) );
  return seen * ( 1.0 - uCornerDim );
}
// Whether a line crosses one pane: it comes to the wall so far along it, the pane starts there and is so
// wide, and a slim bar stands down its middle.
float cornerPane( float at, float from, float wide, float soft ) {
  if ( wide <= 0.0 ) return 0.0;
  float inside = smoothstep( -soft, soft, at - from ) * smoothstep( -soft, soft, from + wide - at );
  return inside * smoothstep( uWinBars.y * 0.6 - soft, uWinBars.y * 0.6 + soft, abs( at - from - 0.5 * wide ) );
}
// What a corner row's slats let past of the sun: all that comes between them, a little through their cloth.
float cornerPast( float along, float lean, float soft, vec2 row ) {
  float between = cornerGap( along, lean, soft, row );
  return between + ( 1.0 - between ) * uCornerBlind.w;
}
// How much of the sun reaches a place through the corner glass. hung: whether the corner windows' own
// blinds are reckoned with (the slats themselves ask without). A row hangs so far inside its pane; the
// sun crosses it in stripes, sharp beside the slats and run together far from them, as winSun() has it.
// A row is asked about from the corner, along the wall (cornerGap): an end wall's towards the middle of
// the room, a side wall's into the room. The east end wall's row stops short where the side wall is a
// window wall, whose own row runs to the corner; a side wall's row always does.
float cornerSunLit( vec3 p, float hung ) {
  float lit = 0.0;
  float top = wCorners.w - uWinBars.z;
  bool slats = hung > 0.5 && uCornerBlind.z > 0.0;
  if ( wSunWay.z > 0.03 ) {
    float t = ( wCorners.z - p.z ) / wSunWay.z;
    if ( t > 0.0 ) {
      vec3 hit = p + wSunWay * t;
      float soft = 0.004 + t * 0.006;
      float west = cornerPane( hit.x, wCorners.x, wCornerWide.x, soft );
      float east = cornerPane( hit.x, wCorners.y - wCornerWide.z, wCornerWide.z, soft );
      float back = t - ${BLIND.inside.toFixed(4)} / wSunWay.z;
      if ( slats && back > 0.0 ) {
        float crossed = p.x + wSunWay.x * back;
        float lean = wSunWay.x / wSunWay.z;
        float fine = 0.0012 + back * 0.0052 + 0.55 * fwidth( crossed );
        west *= cornerPast( crossed - wCorners.x, lean, fine, uCornerRows.xy );
        east *= cornerPast( wCorners.y - crossed, -lean, fine, wCornerWide.w > 0.0 ? uCornerRows.xy : uCornerRows.zw );
      }
      lit += smoothstep( -soft, soft, top - hit.y ) * ( west + east );
    }
  }
  if ( wSunWay.x > 0.03 && wCornerWide.w > 0.0 ) {
    float t = ( wCorners.y - p.x ) / wSunWay.x;
    if ( t > 0.0 ) {
      vec3 hit = p + wSunWay * t;
      float soft = 0.004 + t * 0.006;
      float side = cornerPane( hit.z, wCorners.z - wCornerWide.w, wCornerWide.w, soft );
      float back = t - ${BLIND.inside.toFixed(4)} / wSunWay.x;
      if ( slats && back > 0.0 ) {
        float crossed = p.z + wSunWay.z * back;
        side *= cornerPast( wCorners.z - crossed, -wSunWay.z / wSunWay.x, 0.0012 + back * 0.0052 + 0.55 * fwidth( crossed ), uCornerRows.zw );
      }
      lit += smoothstep( -soft, soft, top - hit.y ) * side;
    }
  }
  return min( lit, 1.0 ) * 0.88;
}
float cornerSun( vec3 p ) {
  return cornerSunLit( p, 1.0 );
}`;

// The sun through the glass in the roof. A place is in it when the way from there to the sun goes through the
// glass and, for whatever lies under the ceiling, through the mouth of the well below the glass. The glazing
// bars throw their shadows and a bench its own, and past the wall the passage goes through only what comes
// in by the doorway is left. The sun is a disc: the further a shadow falls, the softer its edge.
export const ROOF_PARS = `
uniform vec3 uRoofSunWay;      // the way to the sun
uniform vec3 uRoofSun;         // its light once through the roof glass: none after dark
uniform vec4 uRoofGlass;       // that glass: half across, half along, the height of the ceiling, the depth of the well under it
uniform vec4 uRoofBars;        // its bars: a pane's length, half the shadow of the bar down the middle, half that of a bar across, the frame round the edge
uniform vec4 uRoofRooms;       // north of this (z) a place is lit from the second room; the middle of that room's floor; half a room's depth
uniform vec2 uRoofDoor;        // the doorway of the passage: half its width, its height
uniform vec4 uRoofBench[ 4 ];  // the seats of the benches: the middle of each, and half the length and depth of its shadow; none when those are 0
float roofIn( vec2 at, vec2 reach, float soft ) {
  vec2 inside = reach - abs( at );
  return smoothstep( -soft, soft, inside.x ) * smoothstep( -soft, soft, inside.y );
}
// The shadow of a bar so wide, its middle so far off, its edge so soft.
float roofBar( float off, float wide, float soft ) {
  return smoothstep( -soft, soft, off + wide ) - smoothstep( -soft, soft, off - wide );
}
// How much of the sun reaches a place.
float roofSun( vec3 p ) {
  if ( uRoofSun.r + uRoofSun.g + uRoofSun.b < 0.002 || uRoofSunWay.y < 0.05 ) return 0.0;
  float middle = p.z > uRoofRooms.x ? 0.0 : uRoofRooms.y;
  vec3 at = vec3( p.x, p.y, p.z - middle );
  vec3 way = uRoofSunWay / uRoofSunWay.y; // for each metre up
  float run = length( way );
  float up = uRoofGlass.z + uRoofGlass.w - at.y;
  if ( up < 0.0 ) return 0.0;
  vec2 on = at.xz + way.xz * up;
  float soft = 0.003 + up * run * 0.006;
  float lit = roofIn( on, uRoofGlass.xy - uRoofBars.w, soft );
  if ( lit < 0.002 ) return 0.0;
  float under = uRoofGlass.z - at.y;
  if ( under > 0.0 ) lit *= roofIn( at.xz + way.xz * under, uRoofGlass.xy, 0.003 + under * run * 0.006 );
  lit *= 1.0 - roofBar( on.x, uRoofBars.y, soft );
  float pane = mod( on.y + uRoofGlass.y + 0.5 * uRoofBars.x, uRoofBars.x ) - 0.5 * uRoofBars.x;
  lit *= 1.0 - roofBar( pane, uRoofBars.z, soft );
  float beyond = abs( at.z ) - uRoofRooms.z;
  if ( beyond > 0.0 ) {
    float back = -sign( at.z ) * way.z; // how far back towards the room, for each metre up
    if ( back < 0.0001 ) return 0.0;
    float rise = beyond / back;
    float edge = 0.003 + rise * run * 0.006;
    lit *= smoothstep( -edge, edge, uRoofDoor.x - abs( at.x + way.x * rise ) ) * smoothstep( -edge, edge, uRoofDoor.y - ( at.y + rise ) );
  }
  float over = ${SEAT_HIGH.toFixed(3)} - p.y;
  if ( over > 0.03 ) {
    for ( int i = 0; i < 4; i ++ ) {
      vec4 seat = uRoofBench[ i ];
      if ( seat.z > 0.0 ) lit *= 1.0 - roofIn( p.xz + way.xz * over - seat.xy, seat.zw, 0.002 + over * run * 0.006 );
    }
  }
  return lit;
}`;

// The same sun on whatever else stands or hangs in the room: these lines go into one of three.js's own
// materials, which keeps the light it has. Under the floor (in the floor's mirror picture) a thing hangs
// upside down: it is turned back first.
export const SUN_PLACE = `
vec4 sunAt = vec4( transformed, 1.0 );
vec3 sunFace = objectNormal;
#ifdef USE_INSTANCING
sunAt = instanceMatrix * sunAt;
sunFace = mat3( instanceMatrix ) * sunFace;
#endif
vSunAt = ( modelMatrix * sunAt ).xyz;
vSunFace = mat3( modelMatrix ) * sunFace;`;

export const SUN_ON = `
{
  float sunSide = vSunAt.y < 0.0 ? -1.0 : 1.0;
  vec3 sunFace = normalize( vSunFace ) * vec3( 1.0, sunSide, 1.0 );
  float sunFacing = dot( sunFace, uRoofSunWay );
  if ( sunFacing > 0.0 ) reflectedLight.indirectDiffuse += diffuseColor.rgb * uRoofSun * roofSun( vec3( vSunAt.x, vSunAt.y * sunSide, vSunAt.z ) + sunFace * 0.006 ) * sunFacing;
}`;

// A slat of the blinds: a strip of cloth hung from the rail and turned about its own middle, all of them
// by the same angle and each a little off it. These lines go into one of three.js's own materials.
export const SLAT_PARS = `
uniform vec4 uBlindTurn;
attribute vec3 aHang; // the slat's own small twist (x) and a number of its own (z)
varying vec3 vSlatAt;
varying vec4 vSlat;   // across the slat (towards the glass when it stands open), the way its width runs (towards its glass, along its row), its own number
varying vec3 vSlatRow; // the way from the slat's row out to its glass (x, z), and how far apart the row's slats hang`;

export const SLAT_TURN = `
// A slat hangs a little off the angle they share. Shut, they press on one another and line up.
float slatOwn = aHang.x * ( 0.25 + 0.75 * uBlindTurn.x * uBlindTurn.x );
vec2 slatTurn = vec2( uBlindTurn.x * cos( slatOwn ) - uBlindTurn.y * sin( slatOwn ), uBlindTurn.y * cos( slatOwn ) + uBlindTurn.x * sin( slatOwn ) );
// Cloth hangs a little hollow across its width.
float slatAcross = position.x / ${(BLIND.wide / 2).toFixed(4)};
float slatBow = ${BLIND.bow.toFixed(4)} * ( 1.0 - slatAcross * slatAcross );
float slatSlope = -2.0 * ${BLIND.bow.toFixed(4)} * slatAcross / ${(BLIND.wide / 2).toFixed(4)};
vec3 objectNormal = normalize( vec3( -slatTurn.y - slatSlope * slatTurn.x, 0.0, slatTurn.x - slatSlope * slatTurn.y ) );`;

export const SLAT_BEGIN = `
vec3 transformed = vec3( position.x * slatTurn.x - slatBow * slatTurn.y, position.y, position.x * slatTurn.y + slatBow * slatTurn.x );`;

export const SLAT_PLACE = `
vSlatAt = ( modelMatrix * instanceMatrix * vec4( transformed, 1.0 ) ).xyz;
// A row stands as it is placed: square to the east glass before a window wall, to its own pane before a
// corner window. What lights a slat is reckoned as the row stands, out towards its glass and along it; a
// row hung in the second room is the first room's seen in a mirror, and its slats turn the other way.
vec2 slatOutward = normalize( instanceMatrix[ 0 ].xz );
vec2 slatWide = normalize( ( instanceMatrix * vec4( slatTurn.x, 0.0, slatTurn.y, 0.0 ) ).xz );
vSlat = vec4( position.x, dot( slatWide, slatOutward ), dot( slatWide, vec2( -slatOutward.y, slatOutward.x ) ), aHang.z );
vSlatRow = vec3( slatOutward, aHang.y );`;

// What lights a slat. Each face looks out of the channel between it and the next slat: through one end at
// the room, through the other at the garden, and at its neighbour between the two. How much of each it sees
// is reckoned from where on the slat's width the place is, so a slat is lightest along the edge nearest the
// glass by day and along the edge nearest the room at night. The sun lies on the strip of a face that the
// next slat does not shade. Cloth lets light through: the face away from the eye shows through the near one.
export const SLAT_PARS_FRAGMENT = `
varying vec3 vSlatAt;
varying vec4 vSlat;
varying vec3 vSlatRow;
${WINDOW_PARS}
float slatHash( vec2 p ) {
  return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
}
float slatNoise( vec2 p ) {
  vec2 whole = floor( p );
  vec2 part = fract( p );
  part = part * part * ( 3.0 - 2.0 * part );
  return mix( mix( slatHash( whole ), slatHash( whole + vec2( 1.0, 0.0 ) ), part.x ), mix( slatHash( whole + vec2( 0.0, 1.0 ) ), slatHash( whole + vec2( 1.0, 1.0 ) ), part.x ), part.y );
}
// A place or a way as the slat's row stands to it: out towards its glass, and along the row.
vec2 slatRowed( vec2 xz ) {
  return vec2( dot( xz, vSlatRow.xy ), dot( xz, vec2( -vSlatRow.y, vSlatRow.x ) ) );
}
// to: +1 for the face that looks the way the row runs when the slats stand open, -1 for the other.
// Gives how much of the room that face sees, how much of the garden, and how squarely the sun lies on it.
vec3 slatSees( float to, float u ) {
  float apart = vSlatRow.z;
  float half_ = ${(BLIND.wide / 2).toFixed(4)};
  vec2 sunWay = slatRowed( uWinSunWay.xz );
  float across = max( apart * vSlat.y, 0.0004 );
  float along = to * apart * vSlat.z;
  float toRoom = along - half_ - u;
  float toGlass = along + half_ - u;
  float room = 0.5 + 0.5 * toRoom / length( vec2( across, toRoom ) );
  float garden = 0.5 - 0.5 * toGlass / length( vec2( across, toGlass ) );
  float facing = to * ( sunWay.y * vSlat.y - sunWay.x * vSlat.z );
  float sun = 0.0;
  if ( facing > 0.0 && sunWay.x > 0.03 ) {
    float shaded = half_ - apart * sunWay.x / facing;
    sun = facing * smoothstep( shaded - 0.0012, shaded + 0.0012, u );
  }
  return vec3( room, garden, sun );
}`;

export const SLAT_CLOTH = `
{
  // The weave: threads thicker than the rest across the cloth and down it, fine ones only seen close by.
  float slatUp = abs( vSlatAt.y );
  float slatFine = 1.0 - smoothstep( 0.0006, 0.002, fwidth( slatUp ) + fwidth( vSlat.x ) );
  float slatSlub = slatNoise( vec2( vSlat.x * 70.0 + vSlat.w * 37.0, slatUp * 260.0 ) ) - 0.5;
  float slatThread = slatNoise( vec2( vSlat.x * 1100.0, slatUp * 1100.0 + vSlat.w * 11.0 ) ) - 0.5;
  diffuseColor.rgb *= 1.0 + 0.05 * slatSlub * ( 1.0 - smoothstep( 0.002, 0.008, fwidth( slatUp ) ) ) + 0.1 * slatThread * slatFine + 0.03 * ( vSlat.w - 0.5 );
  // The hem is sewn across the foot of the slat.
  float slatSeam = abs( slatUp - ${(BLIND.foot + BLIND.hem).toFixed(4)} );
  diffuseColor.rgb *= 1.0 - 0.14 * ( 1.0 - smoothstep( 0.0005, 0.0012 + fwidth( slatUp ), slatSeam ) );
}`;

export const SLAT_LIT = `
{
  float slatSide = vSlatAt.y < 0.0 ? -1.0 : 1.0;
  vec3 slatAt = vec3( vSlatAt.x, vSlatAt.y * slatSide, vSlatAt.z );
  // The face the eye is on.
  float slatTo = dot( vec2( -vSlat.z, vSlat.y ), slatRowed( cameraPosition.xz - slatAt.xz ) ) < 0.0 ? -1.0 : 1.0;
  vec3 slatNear = slatSees( slatTo, vSlat.x );
  vec3 slatFar = slatSees( -slatTo, vSlat.x );
  vec3 slatRoom = reflectedLight.indirectDiffuse;
  vec3 slatIn = winRoom( slatAt );
  // The sun comes to a window wall's slats through that wall, to a corner window's through its panes.
  #ifdef SLAT_CORNER
  float slatHigh = wCorners.w;
  float slatSunHere = slatNear.z + slatFar.z > 0.0 ? cornerSunLit( slatIn, 0.0 ) : 0.0;
  #else
  float slatHigh = wWindow.w;
  float slatSunHere = slatNear.z + slatFar.z > 0.0 ? winSunBare( slatIn ) : 0.0;
  #endif
  vec3 slatOut = diffuseColor.rgb * mix( uWinGround, uWinSky, 0.5 + 0.2 * slatAt.y / max( slatHigh, 1.0 ) ) * 0.88;
  vec3 slatSun = diffuseColor.rgb * uWinSun * slatSunHere;
  vec3 slatNearLit = slatRoom * slatNear.x + slatOut * slatNear.y + slatSun * slatNear.z;
  vec3 slatFarLit = slatRoom * slatFar.x + slatOut * slatFar.y + slatSun * slatFar.z;
  // The next slat's face looks back at this one, lit as this slat's other face is, and throws some of it on.
  float slatCloth = dot( diffuseColor.rgb, vec3( 0.3333 ) );
  vec3 slatThrown = slatFarLit * max( 1.0 - slatNear.x - slatNear.y, 0.0 ) * slatCloth * 0.55;
  slatFarLit += slatNearLit * max( 1.0 - slatFar.x - slatFar.y, 0.0 ) * slatCloth * 0.55;
  slatNearLit += slatThrown;
  // The hem is cloth twice over, with a weight in it: less comes through.
  float slatHem = 1.0 - smoothstep( ${(BLIND.foot + BLIND.hem - 0.001).toFixed(4)}, ${(BLIND.foot + BLIND.hem + 0.001).toFixed(4)}, slatAt.y );
  float slatSheer = uBlindTurn.z * ( 1.0 - 0.65 * slatHem );
  reflectedLight.indirectDiffuse = slatNearLit * ( 1.0 - 0.3 * slatSheer ) + slatFarLit * slatSheer * 0.62;
}`;

// The window's glass, for the garden's own shading: what is seen through it is dimmed a little, and what the
// glass mirrors of the room is laid over it. Little is mirrored seen square on, nearly all seen along the glass.
export const GARDEN_GLASS = `
${ROOM_SEEN}
uniform vec4 uWindow;
uniform vec4 uCorners;
uniform vec4 uGlass2;
uniform float uGlassVeil;
vec3 gGlass( vec3 seen, vec3 p ) {
  if ( uFlip < 0.0 || ( uWindow.w < 0.5 && uCorners.w < 0.5 && uGlass2.x < 0.5 && uGlass2.z < 0.5 ) ) return seen;
  vec3 eye = cameraPosition;
  vec3 to = p - eye;
  // The glass the eye looks out through: the east wall's, or a corner window's in the west wall, in the
  // first room's south wall or in the second room's north wall, whichever the line to what is seen comes to
  // first. None when the eye is outside itself.
  bool corners = uCorners.w > 0.5 || uGlass2.z > 0.5;
  float tE = to.x > 0.0001 ? ( uCorners.y - eye.x ) / to.x : 2.0;
  float tW = corners && to.x < -0.0001 ? ( uCorners.x - eye.x ) / to.x : 2.0;
  float tS = uCorners.w > 0.5 && to.z > 0.0001 ? ( uCorners.z - eye.z ) / to.z : 2.0;
  float tN = uGlass2.z > 0.5 && to.z < -0.0001 ? ( 2.0 * uRooms.x - uCorners.z - eye.z ) / to.z : 2.0;
  if ( tE <= 0.0001 ) tE = 2.0;
  if ( tW <= 0.0001 ) tW = 2.0;
  if ( tS <= 0.0001 ) tS = 2.0;
  if ( tN <= 0.0001 ) tN = 2.0;
  float t = min( min( tE, tN ), min( tW, tS ) );
  if ( t >= 1.0 ) return seen;
  bool eastGlass = t == tE;
  vec3 out_ = eastGlass ? vec3( 1.0, 0.0, 0.0 ) : t == tW ? vec3( -1.0, 0.0, 0.0 ) : t == tS ? vec3( 0.0, 0.0, 1.0 ) : vec3( 0.0, 0.0, -1.0 );
  vec3 look = normalize( to );
  vec3 on = eye + to * t;
  float share = 0.075 + 0.925 * pow( 1.0 - clamp( dot( look, out_ ), 0.0, 1.0 ), 5.0 );
  vec3 mirrored = roomSeen( on - out_ * 0.03, reflect( look, out_ ), 0.02 );
  // Blinds hang between the glass and the room: the glass mirrors their backs, and the room between them.
  // The second room's row is asked about as the first room's (ROOMS_PARS).
  float turn = on.z > uRooms.x ? 1.0 : -1.0;
  if ( eastGlass && ( turn > 0.0 ? uWindow.w : uGlass2.x ) > 0.5 ) {
    if ( uBlind.w > 0.0 ) {
      float lean = turn * look.z / max( look.x, 0.001 );
      mirrored = mix( uBlindSeen * 0.5, mirrored, blindGap( ( turn > 0.0 ? on.z : 2.0 * uRooms.x - on.z ) + ( uWindow.x - uBlind.x ) * lean, -lean, 0.006 ) );
    }
  } else if ( uCornerBlind.z > 0.0 ) {
    // A corner window's own blinds: the same, with no telling one gap from the next. The line leans along
    // the pane's row away from the corner: into the room along a side wall, towards the middle along an end wall.
    float lean = eastGlass || t == tW ? -turn * look.z / max( abs( look.x ), 0.001 ) : sign( 0.5 * ( uCorners.x + uCorners.y ) - on.x ) * look.x / max( abs( look.z ), 0.001 );
    mirrored = mix( uBlindSeen * 0.5, mirrored, clamp( 1.0 - 2.0 * uCornerBlind.z * abs( uCornerBlind.y + uCornerBlind.x * lean ) / uCornerRows.y, 0.0, 1.0 ) );
  }
  return seen * 0.9 * ( 1.0 - share ) + mirrored * share * uGlassVeil;
}`;

// The lamps light the walls, the ceiling, the floor and the lining of the passage from inside those surfaces'
// own shading: their light is added to the room's light before the picture is made fit for a screen, so a
// lamp shows as much as it would beside daylight or in the dark, in its own colour, and a dimmer or a colour
// only changes a number. Nothing more is drawn for a lamp. These lines go into three.js's own shaders.
// The same lines carry what else makes a surface look real: daylight that has a direction, the colour one
// surface throws on the next, the trowel marks in the plaster, a gloss, the dark gap at the foot of a wall
// and the halo a lens draws round anything bright.
export const LAMP_PARS = `
varying vec3 vLampAt;
varying vec3 vLampFace;
uniform vec3 uStrip;
uniform vec3 uStripLine;
uniform vec3 uHalo;
uniform vec3 uSpot;
uniform vec3 uRoom;
uniform vec2 uPassage;
uniform sampler2D uLamps;
uniform sampler2D uDetail;
uniform float uDay;
uniform vec3 uBounce;
uniform vec3 uWallBounce;
uniform vec3 uSkyGlow;
uniform float uGlow;
uniform float uGrain;
uniform vec2 uShine;
// How much of a strip's light is left so far from it: half of it at the distance called reach.
float lampFall( float far, float reach ) {
  return reach * reach / ( reach * reach + far * far );
}
// The strip itself: a glowing line so wide, its middle so far off. Thinner than a pixel it grows faint
// rather than break into dashes.
float lampLine( float off, float wide ) {
  float pixel = max( fwidth( off ), 0.00001 );
  return clamp( ( wide * 0.5 - abs( off ) ) / pixel + 0.5, 0.0, 1.0 ) * min( 1.0, wide / pixel );
}
// The halo a lens draws round a strip so far from the edge it lies along: a few pixels wide however far
// off the strip is, as a camera sees it.
float lampHalo( float off ) {
  float pixel = max( fwidth( off ), 0.00001 );
  return uGlow * 0.2 * exp( -max( off - 0.028, 0.0 ) / ( 6.0 * pixel + 0.004 ) );
}
// Even a dark wall gives a little of a lamp's light back.
vec3 lampOn( vec3 surface ) {
  return surface * 0.94 + 0.06;
}`;

export const LAMP_PLACE = "vLampAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;\nvLampFace = normalize( mat3( modelMatrix ) * objectNormal );";

// Plaster takes the wall's colour a little unevenly: more so the coarser it is.
export const WALL_PAINT = "diffuseColor.rgb = diffuse * ( 0.88 + ( sampledDiffuseColor.rgb - 0.88 ) * 2.0 * uGrain );";
// The same on a ceiling, which keeps the brightness it was given whatever its grain.
export const CEILING_PAINT = "diffuseColor.rgb = diffuse * ( 1.0 + ( sampledDiffuseColor.rgb - 0.88 ) * 2.0 * uCeilGrain / 0.88 );";
export const CEILING_PARS = "varying vec3 vWell;\nuniform vec3 uSkyWell;\nuniform float uCeilGrain;\nuniform vec2 uCeilShine;\nuniform float uCeilMirror;\nuniform vec3 uCeilTint;\nuniform float uCeilPicture;\nuniform sampler2D uOverhead;\nuniform vec2 uMirrorSize;";

// A floor's own colour and pattern: the pattern is what its picture has more or less of than the floor's
// colour as a whole, shown as strongly as its grain says, in the colour the floor is given.
// The floor's own colour, with its pattern as strong as its grain asks. The pattern is what the paint has
// lighter or darker than its usual tone. A marble given a dark colour turns its veins pale, as dark marbles do.
export const FLOOR_PAINT = [
  "vec3 floorRel = sampledDiffuseColor.rgb / uFloorTone - 1.0;",
  "diffuseColor.rgb = uFloorColour * max( vec3( 0.0 ), 1.0 + floorRel * 2.0 * uFloorGrain );",
  "if ( uFloorVeins > 0.001 ) {",
  "  float floorVein = smoothstep( 0.08, 0.9, -( floorRel.r + floorRel.g + floorRel.b ) * 0.9 * uFloorGrain );",
  "  diffuseColor.rgb = mix( diffuseColor.rgb, mix( uFloorColour, vec3( 0.78, 0.77, 0.74 ), floorVein ), uFloorVeins );",
  "}",
].join("\n");
export const FLOOR_PARS = "uniform vec3 uGloss;\nuniform float uMirrorOn;\nuniform float uMirrorStand;\nuniform float uMirrorFlip;\nuniform vec3 uMirrorTint;\nuniform vec2 uMirrorSize;\nuniform sampler2D uMirror;\nuniform vec3 uStrip;\nuniform float uDay;\nuniform sampler2D uDetail;\nuniform vec2 uFloorCloud;\nuniform vec3 uFloorColour;\nuniform vec3 uFloorTone;\nuniform float uFloorGrain;\nuniform float uFloorVeins;\nvarying vec3 vFloorAt;";
// What the floor mirrors. Most floors lay a small, blurred picture of the room upside down over themselves
// (it is drawn with the visitor's own eye, so a point of the floor shows the picture's own pixel). A floor
// that is all mirror is shown a sharp picture taken by an eye as far under it as the visitor's is over it,
// which is the other way up. Where neither is there the room's plain tones stand in, if the floor asks.
export const FLOOR_MIRROR = [
  "float floorFacing = saturate( dot( normalize( vViewPosition ), normal ) );",
  // No floor is polished the same all over: where it shines less the mirror image is fainter and more blurred.
  "float floorDull = ( texture2D( uDetail, vMapUv * uFloorCloud.x ).b - 0.5 ) * uFloorCloud.y;",
  "float mirrorShare = max( uMirrorOn, uMirrorStand ) * uGloss.y * mix( uGloss.x, 1.0, pow( 1.0 - floorFacing, 5.0 ) ) * clamp( 1.0 - 1.3 * floorDull, 0.0, 1.2 );",
  "vec3 mirrored = vec3( 0.0 );",
  "if ( uMirrorOn > 0.5 ) {",
  "  vec2 floorOn = gl_FragCoord.xy / uMirrorSize;",
  "  mirrored = textureLod( uMirror, vec2( floorOn.x, mix( floorOn.y, 1.0 - floorOn.y, uMirrorFlip ) ), max( 0.0, uGloss.z + 3.0 * floorDull ) ).rgb;",
  "} else if ( uMirrorStand > 0.5 ) {",
  "  mirrored = min( roomSeen( vec3( vFloorAt.x, 0.02, vFloorAt.z ), reflect( normalize( vFloorAt - cameraPosition ), vec3( 0.0, 1.0, 0.0 ) ), 0.004 + 0.02 * uGloss.z ), vec3( 1.0 ) );",
  "}",
  "outgoingLight = mix( outgoingLight, mirrored * uMirrorTint, min( mirrorShare, 1.0 ) );",
].join("\n");

export const LAMP_ON = {
  // A wall: the pools of the spots and the glow behind the frames from its own picture of them, and the LED
  // strip in the slot where it meets the ceiling, washing down it.
  wall: `
vec3 lampMap = texture2D( uLamps, vAoMapUv ).rgb;
lampMap *= lampMap;
float lampUp = abs( vLampAt.y );
float lampDown = uRoom.y - lampUp;
// Daylight comes from the skylight: more of it where the wall faces the glass squarely.
reflectedLight.indirectDiffuse *= 1.0 + uDay * ( texture2D( aoMap, vAoMapUv ).g * 2.0 - 1.0 );
// The floor throws its own colour back up the wall, most of it low down.
reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * ( 0.5 - 0.5 * lampUp / sqrt( lampUp * lampUp + 16.0 ) );
// A window wall lights the walls beside and across from it, and the sun lies on them in patches: the glass
// of the room this wall is in (winRoom).
{
  vec3 winAt = winRoom( vec3( vLampAt.x, lampUp, vLampAt.z ) );
  vec3 winFace = winTurn( normalize( vec3( vLampFace.x, 0.0, vLampFace.z ) ) );
  if ( wWindow.w > 0.5 ) {
    reflectedLight.indirectDiffuse += diffuseColor.rgb * ( uBlindTint * mix( uWinGround, uWinSky, 0.5 ) * winSeen( winAt, winFace ) + uWinSun * winSun( winAt + winFace * 0.01 ) * max( dot( winFace, wSunWay ), 0.0 ) + uWinBounce * winPatch( winAt, winFace ) );
  }
  // A corner window lights the walls beside it the same way, and the sun comes in by it.
  if ( wCorners.w > 0.5 ) {
    reflectedLight.indirectDiffuse += diffuseColor.rgb * ( mix( uWinGround, uWinSky, 0.5 ) * cornerSeen( winAt, winFace ) + uWinSun * cornerSun( winAt + winFace * 0.01 ) * max( dot( winFace, wSunWay ), 0.0 ) );
  }
}
// The sun through the roof lies on a wall in a patch, between the shadows of the well and of the glazing bars.
{
  vec3 roofFace = normalize( vec3( vLampFace.x, 0.0, vLampFace.z ) );
  float roofFacing = dot( roofFace, uRoofSunWay );
  if ( roofFacing > 0.0 ) reflectedLight.indirectDiffuse += diffuseColor.rgb * uRoofSun * roofSun( vec3( vLampAt.x, lampUp, vLampAt.z ) + roofFace * 0.01 ) * roofFacing;
}
// Light that runs along a wall shows every mark of the trowel.
vec3 lampRelief = ( texture2D( uDetail, vMapUv * 3.0 ).rgb - 0.5 ) * uGrain * uGrain * 1.1;
float lampCove = 0.55 * exp( -lampDown / 0.09 ) + 0.8 * lampFall( lampDown, 0.34 ) + 0.14 * exp( -lampDown / 1.3 );
lampCove *= 1.0 + 1.8 * lampRelief.r * exp( -lampDown / 0.8 );
reflectedLight.indirectDiffuse += lampOn( diffuseColor.rgb ) * ( uSpot * lampMap.r + uHalo * lampMap.g * ( 1.0 + 0.45 * lampRelief.g ) + uStrip * ( lampCove + lampMap.b * ( 1.0 - 1.8 * lampRelief.r ) ) );
// A wall with a shine mirrors the room: little seen straight on, more seen along it, and unevenly where
// the plaster is coarse.
if ( uShine.x > 0.001 ) {
  float lampSide = vLampAt.y < 0.0 ? -1.0 : 1.0;
  vec3 lampHere = vec3( vLampAt.x, lampUp, vLampAt.z );
  vec3 lampFlat = normalize( vLampFace );
  vec3 lampLook = normalize( lampHere - vec3( cameraPosition.x, cameraPosition.y * lampSide, cameraPosition.z ) );
  // Seen along the wall, only the marks that face the visitor show, and they turn what is mirrored less:
  // a coarse wall breaks its shine up seen square on, and keeps a smooth sheen seen along it.
  float lampFacing = clamp( dot( -lampLook, lampFlat ), 0.0, 1.0 );
  vec3 lampTilt = normalize( lampFlat + 0.7 * min( 1.0, 2.5 * lampFacing ) * ( vec3( lampFlat.z, 0.0, -lampFlat.x ) * lampRelief.g + vec3( 0.0, lampRelief.r, 0.0 ) ) );
  float lampShare = uShine.x * ( 0.05 + 0.5 * pow( 1.0 - lampFacing, 5.0 ) ) * clamp( 1.0 + 1.5 * lampRelief.b, 0.5, 1.5 );
  vec3 lampBack = reflect( lampLook, lampTilt );
  lampBack += lampFlat * max( 0.0, 0.03 - dot( lampBack, lampFlat ) );
  vec3 lampSeen = roomSeen( lampHere + lampFlat * 0.02, normalize( lampBack ), uShine.y );
  reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * ( 1.0 - lampShare ) + lampShare * lampSeen;
}
// The wall stops short of the floor: a gap a finger wide runs along its foot, and it is dark in there.
float lampGap = max( fwidth( lampUp ), 0.00001 );
reflectedLight.indirectDiffuse *= 1.0 - 0.9 * clamp( ( 0.014 - lampUp ) / lampGap + 0.5, 0.0, 1.0 );
totalEmissiveRadiance += uStripLine * ( lampLine( lampDown - 0.014, 0.028 ) + lampHalo( lampDown ) );`,
  // A ceiling: the same slot, all the way round its edge. The four sides of the well that goes up to the
  // skylight's glass are part of it: `vWell` says how far up a side a point is (below zero on the ceiling
  // itself) and how far from the well's two nearest corners. The ceiling is plaster with a finish of its own,
  // as a wall is, or a mirror; the sides of a well are plaster always.
  ceiling: `
vec2 lampIn = vAoMapUv * uRoom.xz;
float lampEdge = min( min( lampIn.x, uRoom.x - lampIn.x ), min( lampIn.y, uRoom.z - lampIn.y ) );
// The walls throw their colour on the ceiling, most of it along its edges.
reflectedLight.indirectDiffuse += diffuseColor.rgb * uWallBounce * ( 0.16 + 0.34 * exp( -lampEdge / 1.1 ) );
// The glare of the skylight on the ceiling round it, and the strip in its slot.
vec2 lampGlass = abs( lampIn - 0.5 * uRoom.xz ) - vec2( 0.18 * uRoom.x, 0.31 * uRoom.z );
float lampToGlass = length( max( lampGlass, 0.0 ) );
vec3 lampGlare = uSkyGlow * exp( -lampToGlass / ( 16.0 * fwidth( lampToGlass ) + 0.03 ) ) + uStripLine * ( lampLine( lampEdge - 0.014, 0.028 ) + lampHalo( lampEdge ) );
// Light that runs along a ceiling shows every mark of the trowel, as it does on a wall.
vec3 ceilRelief = ( texture2D( uDetail, vMapUv * 3.0 ).rgb - 0.5 ) * uCeilGrain * uCeilGrain * 1.1;
// What the ceiling mirrors is worked out for the place as it really is: under the floor (in the floor's
// mirror picture) the ceiling lies upside down, and is turned back first.
float ceilSide = vLampAt.y < 0.0 ? -1.0 : 1.0;
vec3 ceilHere = vec3( vLampAt.x, uRoom.y - 0.02, vLampAt.z );
vec3 ceilLook = normalize( vec3( vLampAt.x, abs( vLampAt.y ), vLampAt.z ) - vec3( cameraPosition.x, cameraPosition.y * ceilSide, cameraPosition.z ) );
// Paint with a shine mirrors the room as a wall's does: little seen straight up, more seen along it.
float ceilShare = 0.0;
vec3 ceilSeen = vec3( 0.0 );
if ( uCeilShine.x > 0.001 ) {
  // A ceiling is nearly always seen along itself: its marks turn what it mirrors only a little there.
  float ceilFacing = clamp( ceilLook.y, 0.0, 1.0 );
  vec3 ceilTilt = normalize( vec3( ceilRelief.g, 0.0, ceilRelief.r ) * 0.7 * min( 1.0, 2.5 * ceilFacing ) + vec3( 0.0, -1.0, 0.0 ) );
  ceilShare = uCeilShine.x * ( 0.05 + 0.5 * pow( 1.0 - ceilFacing, 5.0 ) ) * clamp( 1.0 + 1.5 * ceilRelief.b, 0.5, 1.5 );
  vec3 ceilBack = reflect( ceilLook, ceilTilt );
  ceilBack.y = min( ceilBack.y, -0.03 );
  ceilSeen = roomSeen( ceilHere, normalize( ceilBack ), uCeilShine.y );
}
// A mirror shows the room as an eye as far above it as the visitor's is below it would see it: a picture is
// taken that way before each frame, and a point of the ceiling shows what the picture has at the same place
// across the screen, as far from the top as the point is from the foot. Where there is no such picture (in
// another mirror, or on a phone that needs its strength elsewhere) the room's plain tones stand in.
vec3 ceilMirrored = vec3( 0.0 );
if ( uCeilMirror > 0.001 ) {
  if ( uCeilPicture > 0.5 ) {
    vec2 ceilAt = gl_FragCoord.xy / uMirrorSize;
    ceilMirrored = textureLod( uOverhead, vec2( ceilAt.x, 1.0 - ceilAt.y ), 0.0 ).rgb;
  } else {
    ceilMirrored = min( roomSeen( ceilHere, reflect( ceilLook, vec3( 0.0, -1.0, 0.0 ) ), 0.004 ), vec3( 1.0 ) );
  }
}
if ( vWell.x > -0.5 ) {
  // A side of the well: less of the room's light finds its way up it and more of the sky's the higher up,
  // less of either into its corners, and the LED strips of the far wall look in over its edge.
  float wellUp = clamp( vWell.x, 0.0, 1.0 );
  float wellOpen = 0.84 + 0.16 * smoothstep( 0.0, 0.4, min( vWell.y, vWell.z ) );
  reflectedLight.indirectDiffuse *= wellOpen * ( 0.8 - 0.3 * wellUp );
  reflectedLight.indirectDiffuse += diffuseColor.rgb * uSkyWell * wellOpen * ( 0.34 + 0.4 * wellUp );
  reflectedLight.indirectDiffuse += lampOn( diffuseColor.rgb ) * uStrip * 0.1 * ( 1.0 - 0.75 * wellUp );
  // The sun shines on the sides of the well that face it, under the shadow of the glazing's frame.
  vec2 wellFrom = vLampAt.xz - seenMiddle( vLampAt.z );
  vec2 wellOff = abs( abs( wellFrom ) - uRoofGlass.xy );
  vec3 wellFace = wellOff.x < wellOff.y ? vec3( -sign( wellFrom.x ), 0.0, 0.0 ) : vec3( 0.0, 0.0, -sign( wellFrom.y ) );
  float wellFacing = dot( wellFace, uRoofSunWay );
  if ( wellFacing > 0.0 ) reflectedLight.indirectDiffuse += diffuseColor.rgb * uRoofSun * roofSun( vec3( vLampAt.x, abs( vLampAt.y ), vLampAt.z ) + wellFace * 0.004 ) * wellFacing;
} else {
  float lampCove = 0.4 * exp( -lampEdge / 0.09 ) + 0.62 * lampFall( lampEdge, 0.3 ) + 0.1 * exp( -lampEdge / 1.2 );
  float lampRough = 1.0 + 0.7 * ceilRelief.r * exp( -lampEdge / 0.5 );
  reflectedLight.indirectDiffuse += lampOn( diffuseColor.rgb ) * uStrip * lampCove * lampRough;
  // What the garden's ground throws up through the window wall lies on the ceiling beside it.
  vec3 winAt = winRoom( vec3( vLampAt.x, uRoom.y - 0.01, vLampAt.z ) );
  if ( wWindow.w > 0.5 ) reflectedLight.indirectDiffuse += diffuseColor.rgb * ( uBlindTint * uWinGround * winSeen( winAt, vec3( 0.0, -1.0, 0.0 ) ) + uWinBounce * winPatch( winAt, vec3( 0.0, -1.0, 0.0 ) ) );
  if ( wCorners.w > 0.5 ) reflectedLight.indirectDiffuse += diffuseColor.rgb * uWinGround * cornerSeen( winAt, vec3( 0.0, -1.0, 0.0 ) );
  // The lamp rail lies against the ceiling: a soft shadow runs along both its sides.
  vec2 lampRail = abs( lampIn - 0.5 * uRoom.xz ) - ( 0.5 * uRoom.xz - ${RAIL_OFFSET.toFixed(3)} );
  float lampToRail = max( abs( length( max( lampRail, 0.0 ) ) + min( max( lampRail.x, lampRail.y ), 0.0 ) ) - ${(RAIL_WIDE / 2).toFixed(4)}, 0.0 );
  reflectedLight.indirectDiffuse *= 1.0 - 0.24 * exp( -lampToRail / 0.012 ) - 0.1 * exp( -lampToRail / 0.07 );
  reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * ( 1.0 - ceilShare ) + ceilShare * ceilSeen;
  // A mirror has nothing of its own to show but the haze of the strip beside it: no mirror is quite clean.
  reflectedLight.indirectDiffuse = mix( reflectedLight.indirectDiffuse, uCeilTint * ceilMirrored + 0.02 * uStrip * lampCove, uCeilMirror );
  totalEmissiveRadiance += lampGlare;
}`,
  // The slatted lining of the passage, walls and lid alike: a strip along each of its four long edges.
  lining: `
vec2 lampIn = vec2( abs( vLampAt.x ), abs( vLampAt.y ) );
float lampLow = distance( lampIn, vec2( uPassage.x, 0.0 ) );
float lampHigh = distance( lampIn, uPassage );
float lampAcross = exp( -distance( lampIn, vec2( -uPassage.x, 0.0 ) ) / 1.1 ) + exp( -distance( lampIn, vec2( -uPassage.x, uPassage.y ) ) / 1.1 );
float lampWash = 0.45 * ( exp( -lampLow / 0.09 ) + exp( -lampHigh / 0.09 ) )
  + 0.8 * ( lampFall( lampLow, 0.34 ) + lampFall( lampHigh, 0.34 ) )
  + 0.16 * ( exp( -lampLow / 1.1 ) + exp( -lampHigh / 1.1 ) + lampAcross );
reflectedLight.indirectDiffuse += lampOn( diffuseColor.rgb ) * uStrip * lampWash;
float lampNear = min( lampLow, lampHigh );
totalEmissiveRadiance += uStripLine * ( lampLine( lampNear - 0.014, 0.028 ) + lampHalo( lampNear ) );
// What of the sun through the roof comes in by the doorway.
{
  vec3 roofFace = normalize( vLampFace ) * vec3( 1.0, vLampAt.y < 0.0 ? -1.0 : 1.0, 1.0 );
  float roofFacing = dot( roofFace, uRoofSunWay );
  if ( roofFacing > 0.0 ) reflectedLight.indirectDiffuse += diffuseColor.rgb * uRoofSun * roofSun( vec3( vLampAt.x, abs( vLampAt.y ), vLampAt.z ) + roofFace * 0.01 ) * roofFacing;
}`,
  // The floor: the daylight that pools under the skylights from the blue of its shading picture, and what
  // the strips under the benches and along the foot of the passage throw on it from the green.
  floor: `
vec3 lampFloor = texture2D( aoMap, vAoMapUv ).rgb;
reflectedLight.indirectDiffuse *= 1.0 + uDay * ( lampFloor.b * 2.0 - 1.0 );
reflectedLight.indirectDiffuse += ( diffuseColor.rgb * 0.94 + 0.06 ) * uStrip * lampFloor.g * lampFloor.g;
// The sky's light through the window wall of the room this floor is in, and the sun in long patches between
// the mullions' shadows.
{
  vec3 winAt = winRoom( vec3( vFloorAt.x, 0.01, vFloorAt.z ) );
  if ( wWindow.w > 0.5 ) {
    reflectedLight.indirectDiffuse += diffuseColor.rgb * ( uBlindTint * uWinSky * winSeen( winAt, vec3( 0.0, 1.0, 0.0 ) ) + uWinSun * winSun( winAt ) * uWinSunWay.y );
  }
  // The same through a corner window.
  if ( wCorners.w > 0.5 ) {
    reflectedLight.indirectDiffuse += diffuseColor.rgb * ( uWinSky * cornerSeen( winAt, vec3( 0.0, 1.0, 0.0 ) ) + uWinSun * cornerSun( winAt ) * uWinSunWay.y );
  }
}
// The sun through the roof lies on the floor in a patch, the bars of the glazing across it.
reflectedLight.indirectDiffuse += diffuseColor.rgb * uRoofSun * roofSun( vec3( vFloorAt.x, 0.004, vFloorAt.z ) ) * uRoofSunWay.y;`,
};

// A work's own surface. A work is a photograph, shown as it is; these lines add what stands between it and
// the visitor. The frame stands proud of the work and keeps light off its edges, most along the top, where
// the light comes from. Behind glass the work mirrors a little of the room. On canvas it shows its weave
// from close up and a sheen from the spot over it, which is found from where the work hangs: 1.25 m out
// from the wall, 21 cm under the ceiling.
export const WORK_PARS = `
varying vec3 vWorkAt;
varying vec3 vWorkMiddle;
varying vec3 vWorkFace;
varying vec2 vWorkUv;
uniform vec2 uWorkSize;
uniform vec2 uGlass;
uniform float uCanvas;
uniform vec4 uLip;
uniform vec3 uSheen;
uniform float uWorkGain;
uniform float uWorkOn;
uniform sampler2D uDetail;`;

export const WORK_PLACE = `
vWorkAt = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
vWorkMiddle = ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
vWorkFace = normalize( mat3( modelMatrix ) * vec3( 0.0, 0.0, 1.0 ) );
vWorkUv = uv;`;

export const WORK_SURFACE = `
{
  // Where the sun through the roof reaches a work it is brighter and a little warmer, as the wall round it is.
  vec3 sunFace = normalize( vWorkFace );
  float sunFacing = dot( sunFace, uRoofSunWay );
  if ( sunFacing > 0.0 ) {
    float sunSide = vWorkAt.y < 0.0 ? -1.0 : 1.0;
    vec3 sunLies = uRoofSun * roofSun( vec3( vWorkAt.x, vWorkAt.y * sunSide, vWorkAt.z ) + sunFace * 0.01 ) * sunFacing;
    outgoingLight = min( outgoingLight * ( 1.0 + 0.4 * sunLies ), vec3( 1.0 ) );
  }
  float workTop = ( 1.0 - vWorkUv.y ) * uWorkSize.y;
  float workFoot = vWorkUv.y * uWorkSize.y;
  float workEdge = ( 0.5 - abs( vWorkUv.x - 0.5 ) ) * uWorkSize.x;
  float lipTop = 1.0 - clamp( workTop / uLip.x, 0.0, 1.0 );
  float lipSide = 1.0 - clamp( workEdge / uLip.y, 0.0, 1.0 );
  float lipFoot = 1.0 - clamp( workFoot / uLip.z, 0.0, 1.0 );
  outgoingLight *= 1.0 - uLip.w * max( lipTop * lipTop, max( 0.7 * lipSide * lipSide, 0.45 * lipFoot * lipFoot ) );
  if ( uWorkOn > 0.5 ) {
    // Under the floor (in the floor's mirror picture) the work hangs upside down: it is turned back first.
    float workSide = vWorkAt.y < 0.0 ? -1.0 : 1.0;
    vec3 workAt = vec3( vWorkAt.x, vWorkAt.y * workSide, vWorkAt.z );
    vec3 workFace = normalize( vWorkFace );
    vec3 workLook = normalize( workAt - vec3( cameraPosition.x, cameraPosition.y * workSide, cameraPosition.z ) );
    vec3 workWay = reflect( workLook, workFace );
    if ( uCanvas > 0.5 ) {
      // The weave: threads 1.6 mm apart, gone once a pixel is too coarse to tell them apart.
      vec2 thread = vWorkUv * uWorkSize / 0.0016;
      float threads = max( fwidth( thread.x ), fwidth( thread.y ) );
      float weave = 0.5 * ( sin( 6.2832 * thread.x ) + sin( 6.2832 * thread.y ) ) * ( 1.0 - smoothstep( 0.2, 0.5, threads ) );
      // The paint lies on it unevenly: the brush left ridges a few centimetres long.
      vec3 tooth = texture2D( uDetail, vWorkUv * uWorkSize / 0.4 ).rgb - 0.5;
      outgoingLight *= 1.0 + 0.07 * weave + 0.05 * tooth.b;
      // Varnish gives the spot back as a broad soft sheen, broken up by those ridges, and a little of the
      // room besides.
      vec3 workTilt = normalize( workFace + 0.5 * ( vec3( workFace.z, 0.0, -workFace.x ) * tooth.g + vec3( 0.0, tooth.r, 0.0 ) ) );
      vec3 workSpot = vec3( vWorkMiddle.x, uSeenRoom.y - 0.21, vWorkMiddle.z ) + workFace * 1.25;
      float sheen = pow( max( dot( reflect( workLook, workTilt ), normalize( workSpot - workAt ) ), 0.0 ), 10.0 );
      vec3 gloss = uSheen * sheen * ( 1.0 + 0.6 * weave ) + 0.007 * roomSeen( workAt + workFace * 0.02, workWay, 0.3 );
      outgoingLight += clamp( gloss, 0.0, 1.0 ) * ( 1.0 - outgoingLight );
    } else if ( uGlass.y > 0.0 ) {
      float workShare = uGlass.x + ( uGlass.y - uGlass.x ) * pow( 1.0 - clamp( dot( -workLook, workFace ), 0.0, 1.0 ), 5.0 );
      vec3 workSeen = roomSeen( workAt + workFace * 0.02, workWay, 0.004 );
      vec3 workUnder = outgoingLight * ( 1.0 - workShare );
      outgoingLight = workUnder + clamp( workShare * workSeen, 0.0, 1.0 ) * ( 1.0 - 0.55 * workUnder );
    }
  }
  // The eye opens up in the dark of the passage, and a work seen from in there is brighter for it.
  outgoingLight = outgoingLight * uWorkGain / ( 1.0 + ( uWorkGain - 1.0 ) * outgoingLight );
}`;

// A frame is four bars cut on the mitre. Where two meet a hairline shows, and each face of a bar catches
// its own share of the spot over the work: most on what faces up, next to nothing underneath.
export const FRAME_PLACE = "vMitre = aMitre;\nvFrameLit = aLit;";
export const FRAME_JOINT = `
float mitre = min( vMitre.x, vMitre.y );
float mitrePixel = max( fwidth( mitre ), 0.00001 );
diffuseColor.rgb *= 1.0 - uJoint * clamp( ( 0.0004 - mitre ) / mitrePixel + 0.5, 0.0, 1.0 ) * min( 1.0, 0.0012 / mitrePixel );`;

// The glare a lens draws round a lamp that shines into it: one soft disc for each spot, turned to the
// visitor, and only there when the lamp's own lens is.
export const GLARE_VERTEX = `
attribute vec3 aAt;
attribute vec3 aAim;
uniform float uSize;
varying vec2 vP;
varying float vSeen;
void main() {
  vP = position.xy * 2.0;
  vSeen = dot( aAim, normalize( cameraPosition - aAt ) );
  vec4 middle = viewMatrix * vec4( aAt, 1.0 );
  middle.xy += position.xy * uSize;
  // A hand's width nearer than the lamp, so that the whole of its lens lies behind the glare, not half of it.
  middle.z += 0.07;
  gl_Position = projectionMatrix * middle;
}`;

export const GLARE_FRAGMENT = `
uniform vec3 uColour;
varying vec2 vP;
varying float vSeen;
void main() {
  float far = length( vP );
  float glare = ( 0.6 * exp( -far * far * 150.0 ) + 0.16 * exp( -far * 5.0 ) ) * ( 1.0 - smoothstep( 0.6, 1.0, far ) );
  gl_FragColor = vec4( uColour * glare * smoothstep( 0.3, 0.75, vSeen ), 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// The glass of a skylight. The sky behind it is far off, so what shows of it goes by the way the visitor
// looks and not by where on the glass: the clouds stay where they are while the glazing bars slide across
// them, and towards the horizon the sky pales. Glass also mirrors: next to nothing seen straight up, most
// of what is under it seen along it. What it mirrors is first the far side of its own well and past that
// the room below, so after dark the LED strips show in it.
export const GLASS_VERTEX = `
varying vec3 vAt;
void main() {
  vec4 world = modelMatrix * vec4( position, 1.0 );
  vAt = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

export const GLASS_FRAGMENT = `
uniform vec3 uSkyHigh;      // the sky straight overhead, as the glass shows it
uniform vec3 uSkyRim;       // and low down
uniform vec3 uCloudLit;     // a cloud where the sun is on it
uniform vec3 uCloudDark;    // and its grey underside
uniform vec3 uSunSeen;      // the sun's own disc (the moon's after dark)
uniform vec3 uSunGlow;      // the glow of the sky round it
uniform vec4 uRoofCloud;    // how much of the sky the clouds take, the clock they drift by, the wind they drift on
uniform vec3 uRoofSunWay;
uniform float uStars;
uniform vec3 uSeenWell;
uniform float uWellDeep;
${ROOM_SEEN}
varying vec3 vAt;
float skyChance( vec2 p ) {
  return fract( sin( dot( mod( p, 251.0 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
}
float skyNoise( vec2 p ) {
  vec2 cell = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( skyChance( cell ), skyChance( cell + vec2( 1.0, 0.0 ) ), u.x ), mix( skyChance( cell + vec2( 0.0, 1.0 ) ), skyChance( cell + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
// How thick the cloud is over a place. The big shapes are the garden's own gCloud (garden-shaders.ts), word
// for word: they are what dims the sun. Smaller and smaller shapes break them up, each drifting a little on
// its own, so a cloud changes as it goes. A shape smaller than a pixel is left out: it would only glitter.
float skyCloud( vec2 q, float pixel, int most ) {
  float thick = 0.5 + 0.27 * sin( q.x * 1.7 + 1.3 * sin( q.y * 1.3 + 0.5 ) ) + 0.23 * sin( q.y * 2.3 - q.x * 0.9 + 2.0 + 0.8 * sin( q.x * 0.7 ) );
  vec2 p = q * 0.9;
  float share = 0.5;
  float fine = 0.9;
  for ( int i = 0; i < most; i ++ ) {
    thick += 1.35 * share * ( skyNoise( p + uRoofCloud.y * vec2( 0.006, -0.004 ) * float( i + 1 ) ) - 0.5 ) * ( 1.0 - smoothstep( 0.25, 0.7, pixel * fine ) );
    p = mat2( 0.8, 0.6, -0.6, 0.8 ) * p * 2.03 + 7.3;
    fine *= 2.03;
    share *= 0.5;
  }
  return thick + ( uRoofCloud.x - 0.42 ) * 0.7;
}
// The small shapes that fray a cloud's edge: four sizes of them, each half the last and each drifting a
// little on its own. Between -0.47 and 0.47.
float skyFray( vec2 q, float pixel ) {
  vec2 p = mat2( 0.28, 0.96, -0.96, 0.28 ) * q * 3.7 + 21.9;
  float share = 0.5;
  float fine = 3.7;
  float sum = 0.0;
  for ( int i = 0; i < 4; i ++ ) {
    sum += share * ( skyNoise( p + uRoofCloud.y * vec2( 0.011, -0.007 ) * float( i + 1 ) ) - 0.5 ) * ( 1.0 - smoothstep( 0.25, 0.7, pixel * fine ) );
    p = mat2( 0.8, 0.6, -0.6, 0.8 ) * p * 2.03 + 7.3;
    fine *= 2.03;
    share *= 0.5;
  }
  return sum;
}
void main() {
  // Under the floor (in the floor's mirror picture) the glass lies upside down: it is turned back first.
  float side = vAt.y < 0.0 ? -1.0 : 1.0;
  vec3 at = vec3( vAt.x, vAt.y * side, vAt.z );
  vec3 eye = vec3( cameraPosition.x, cameraPosition.y * side, cameraPosition.z );
  vec3 look = normalize( at - eye );
  float up = max( look.y, 0.04 );
  float toSun = max( dot( look, uRoofSunWay ), 0.0 );
  vec3 sky = mix( uSkyRim, uSkyHigh, pow( up, 0.55 ) ) + uSunGlow * ( 0.5 * pow( toSun, 48.0 ) + 0.1 * pow( toSun, 6.0 ) );
  // The stars: one in some of the squares the sky is ruled into, never smaller than a pixel.
  if ( uStars > 0.001 ) {
    vec2 dome = look.xz / ( up + 0.4 ) * 42.0;
    vec2 cell = floor( dome );
    float pick = skyChance( cell );
    vec2 where = 0.5 + 0.7 * ( vec2( skyChance( cell + 17.0 ), skyChance( cell + 43.0 ) ) - 0.5 );
    float size = max( 1.2 * length( fwidth( dome ) ), 0.035 );
    float star = ( 1.0 - smoothstep( 0.0, size, distance( fract( dome ), where ) ) ) * max( pick - 0.7, 0.0 ) * 3.3 * min( 1.0, 0.045 / size );
    sky += vec3( 0.86, 0.92, 1.0 ) * star * uStars;
  }
  float hidden = 0.0;
  if ( uRoofCloud.x > 0.003 ) {
    // Where this look meets the clouds, counted as the place on the ground their shadow falls: the garden
    // counts its cloud shadows the same way.
    vec2 over = eye.xz + look.xz * ( ${CLOUD_HIGH.toFixed(1)} / up ) - uRoofSunWay.xz * ( ${CLOUD_HIGH.toFixed(1)} / max( uRoofSunWay.y, 0.2 ) );
    vec2 q = over * 0.011 - uRoofCloud.zw * uRoofCloud.y * 0.085;
    float pixel = length( fwidth( q ) );
    // High over the heaped clouds a thin veil of ice drifts, combed out along the wind and slower than they.
    vec2 comb = vec2( dot( q, uRoofCloud.zw ) + uRoofCloud.y * 0.05, dot( q, vec2( -uRoofCloud.w, uRoofCloud.z ) ) ) * 0.42;
    if ( pixel < 0.12 ) {
      vec2 bend = vec2( skyNoise( comb * 0.24 + 5.0 ), skyNoise( comb * 0.24 + 31.0 ) );
      comb += 2.6 * ( bend - 0.5 );
      float veil = skyNoise( comb * vec2( 1.3, 3.3 ) + 3.0 ) * skyNoise( comb * vec2( 2.9, 7.1 ) + 11.0 );
      veil = smoothstep( 0.14, 0.62, veil ) * smoothstep( 0.38, 0.7, 0.5 * ( bend.x + bend.y ) ) * ( 1.0 - smoothstep( 0.04, 0.12, pixel ) );
      sky = mix( sky, uCloudLit, veil * 0.11 * smoothstep( 0.0, 0.3, uRoofCloud.x ) );
    }
    // A heaped cloud: its big shapes, and an edge the air has frayed. Small shapes eat into it, drawn out
    // and curled, and leave wisps behind; its middle stays whole. Thin cloud lets the sky through.
    float bulk = skyCloud( q, pixel, 2 );
    vec2 curl = vec2( skyNoise( q * 1.9 + 3.1 ), skyNoise( q * 1.9 + 17.7 ) ) - 0.5;
    float fray = skyFray( q + curl * 0.22, pixel );
    float thick = max( bulk - 0.52 + fray * ( 0.34 - 0.5 * clamp( bulk - 0.52, 0.0, 0.4 ) ), 0.0 );
    float cloud = 1.0 - exp( -5.5 * thick * ( 1.0 + 6.0 * thick ) );
    if ( cloud > 0.001 ) {
      // A cloud is brightest along its thin edge and on the side the sun is on, and grey underneath where
      // its bulk is thick; its edge lights up as it nears the sun. The bulk is the cloud without its frayed
      // edge, so the grey lies broad and even under it.
      vec2 sunward = uRoofSunWay.xz / max( length( uRoofSunWay.xz ), 0.001 );
      float deep = smoothstep( 0.58, 1.02, bulk );
      float facing = clamp( 0.5 + ( bulk - skyCloud( q + sunward * 0.35, pixel, 2 ) ) * 1.3, 0.0, 1.0 );
      // The small heaps on it stand proud into the light; the hollows between them are greyer.
      vec3 body = mix( uCloudLit, uCloudDark, clamp( deep * 0.56 + ( 0.5 - facing ) * 0.5 - fray * 0.5, 0.0, 0.8 ) );
      body += uSunGlow * pow( toSun, 10.0 ) * ( 1.0 - deep ) * 1.6;
      // Far off the clouds pale into the sky.
      float far = pow( 1.0 - up, 6.0 );
      sky = mix( sky, mix( body, uSkyRim, far ), cloud * ( 1.0 - 0.5 * far ) );
      hidden = cloud;
    }
  }
  // The sun's disc, drawn a little larger than it is so that it shows from across a room, and its glare.
  sky += uSunSeen * ( smoothstep( 0.99986, 0.99995, toSun ) + 0.03 * pow( toSun, 2500.0 ) + 0.004 * pow( toSun, 300.0 ) ) * ( 1.0 - 0.94 * hidden );
  // What the glass mirrors: the ray goes down the well, and meets one of its sides or leaves it for the room.
  vec2 middle = seenMiddle( at.z );
  vec2 leaves = at.xz - middle + look.xz * ( uWellDeep / up );
  vec2 inWell = vec2( 0.18 * uSeenRoom.x, 0.31 * uSeenRoom.z ) - abs( leaves );
  float inside = min( inWell.x, inWell.y );
  float edge = max( fwidth( inside ), 0.0005 );
  vec3 below = roomSeen( vec3( leaves.x + middle.x, uSeenRoom.y - 0.002, leaves.y + middle.y ), vec3( look.x, -look.y, look.z ), 0.004 );
  vec3 mirrored = mix( uSeenWell, below, smoothstep( -edge, edge, inside ) );
  // The picture the floor mirrors is too small to show any of that.
  float share = side > 0.0 ? 0.07 + 0.93 * pow( 1.0 - up, 5.0 ) : 0.0;
  gl_FragColor = vec4( sky * ( 1.0 - share ) + mirrored * share, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// The metal of the lamp rails and the spots also catches the LED strips, which the picture of the room that
// shiny things mirror leaves out: on whatever faces a wall, and along every edge seen at a slant.
export const FIXTURE_SHEEN = `
{
  vec3 fixtureFace = inverseTransformDirection( normal, viewMatrix );
  float fixtureAlong = 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) );
  totalEmissiveRadiance += uStrip * ( 0.05 * ( 1.0 - abs( fixtureFace.y ) ) + 0.1 * fixtureAlong * fixtureAlong * fixtureAlong );
}`;

// The lacquer panels of the passage. They mirror a picture of everything around the middle of the passage,
// taken once whenever the rooms change, so a frame costs a look-up and nothing is drawn twice for them.
// Under the floor (in the floor's mirror picture) a panel hangs upside down; `uSide` turns it back first.
export const LACQUER_VERTEX = `
uniform float uSide;
varying vec3 vWorld;
varying vec3 vFace;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vec3 face = normalize(mat3(modelMatrix) * normal);
  vWorld = vec3(world.x, world.y * uSide, world.z);
  vFace = vec3(face.x, face.y * uSide, face.z);
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

// The mirrored ray is followed through the passage, which is a plain box: off the panel opposite or the
// ceiling panels (they mirror too, so it goes on from there), down to the floor, or out of a mouth and on to
// the wall, floor or ceiling of the room beyond, another plain box. Where it ends is looked up in the
// picture from the place the picture was taken, so things are mirrored where they really are. The garden
// is not in that picture: through a window wall it is mirrored by the wall's own lines (GARDEN_SEEN),
// through a corner window from a picture of the garden alone, where the rooms' picture is open (seen).
export const LACQUER_FRAGMENT = `
uniform samplerCube uPicture;
uniform samplerCube uPictureOut;
uniform float uOutThere;
uniform vec3 uBoxLow;
uniform vec3 uBoxHigh;
uniform vec3 uNorthLow;
uniform vec3 uNorthHigh;
uniform vec3 uSouthLow;
uniform vec3 uSouthHigh;
uniform vec3 uTakenAt;
uniform vec3 uBody;
uniform float uPanel;
uniform float uSide;
uniform float uFlat;
uniform vec3 uLed;
uniform vec3 uLedLine;
uniform float uGlow;
uniform vec3 uSeenOutHigh;
uniform vec3 uSeenOutLow;
${GARDEN_SEEN}
varying vec3 vWorld;
varying vec3 vFace;
float chance(float n) {
  return fract(sin(n * 91.3458) * 47453.5453);
}
// How far along a ray from inside a box its walls are: one distance for each pair of walls.
vec3 toWalls(vec3 from, vec3 way, vec3 low, vec3 high) {
  vec3 safe = mix(vec3(-1.0), vec3(1.0), step(0.0, way)) * max(abs(way), vec3(0.00001));
  return (mix(low, high, step(0.0, way)) - from) / safe;
}
// Lacquer mirrors little looked at straight on and most of what there is looked along.
float shine(float facing) {
  return 0.05 + 0.47 * pow(1.0 - clamp(facing, 0.0, 1.0), 3.6);
}
// The picture is of the rooms alone, and open (nothing in it) where a room's glass is: a corner window, with
// its frame and whatever hangs before it. There the garden is mirrored from a second picture, of the garden
// alone as the same eye sees it; until there is one, in its sky's colour and its ground's.
vec3 seen(vec3 at, vec3 way) {
  vec4 rooms = textureLod(uPicture, at - uTakenAt, 0.6);
  if (rooms.a > 0.996) return rooms.rgb;
  vec3 garden = uOutThere > 0.5 ? textureLod(uPictureOut, at - uTakenAt, 0.5).rgb : mix(uSeenOutLow, uSeenOutHigh, smoothstep(-0.03, 0.1, way.y));
  return rooms.rgb + (1.0 - rooms.a) * garden;
}
// An LED strip runs along each of the passage's four long edges, where a wall meets the lid or the floor.
// This is the haze of its light on the lacquer so far from it: lacquer is never quite clean.
vec3 haze(float edge) {
  return uLed * (0.42 * exp(-edge / 0.05) + 0.09 * exp(-edge / 0.3));
}
// A grain finer than a screen can show: without it a soft glow on black breaks into bands.
float grain(vec2 at) {
  return fract(sin(mod(dot(at, vec2(12.9898, 78.233)), 3.14159)) * 43758.5453);
}
void main() {
  vec3 colour = uBody;
  // While the picture itself is taken the panels are plain black: what they mirror is worked out here instead.
  if (uFlat < 0.5) {
    vec3 eye = vec3(cameraPosition.x, cameraPosition.y * uSide, cameraPosition.z);
    vec3 plain = normalize(vFace);
    vec3 face = plain;
    // Each panel sits a hair out of true, so what it mirrors breaks at the joints, as it does on real panels.
    float along = (vWorld.z - uBoxLow.z) / uPanel;
    float panel = floor(along);
    vec3 lean = (vec3(chance(panel + 1.7), chance(panel + 5.3), chance(panel + 9.1)) - 0.5) * 0.012;
    face = normalize(face + lean - face * dot(lean, face));
    vec3 look = normalize(vWorld - eye);
    vec3 way = reflect(look, face);
    float share = shine(dot(-look, face));
    vec3 from = vWorld;
    for (int bounce = 0; bounce < 3; bounce++) {
      vec3 reach = toWalls(from, way, uBoxLow, uBoxHigh);
      vec3 at = from + way * max(0.0, min(reach.x, min(reach.y, reach.z)));
      if (reach.z <= min(reach.x, reach.y)) {
        vec3 low = way.z < 0.0 ? uNorthLow : uSouthLow;
        vec3 high = way.z < 0.0 ? uNorthHigh : uSouthHigh;
        vec3 further = toWalls(at, way, low, high);
        vec3 end = at + way * max(0.0, min(further.x, min(further.y, further.z)));
        // The east wall of the room it looks into may be glass: the garden is mirrored through it, where it really stands.
        if (uSeenGardenAt.w > 0.5 && (way.z > 0.0 ? uSeenOut.x : uSeenOut.y) > 0.5 && way.x > 0.0 && further.x <= min(further.y, further.z)) colour += share * gardenSeen(end, way, 0.003, 0.012);
        else colour += share * seen(end, way);
        break;
      }
      if (reach.y <= reach.x && way.y < 0.0) {
        colour += share * seen(at, way);
        break;
      }
      // A panel across the passage or overhead: its own black, and the strip along its edge if the ray meets it there.
      vec3 wall = reach.y <= reach.x ? vec3(0.0, -1.0, 0.0) : vec3(-sign(way.x), 0.0, 0.0);
      float edge = reach.y <= reach.x ? uBoxHigh.x - abs(at.x) : min(at.y, uBoxHigh.y - at.y);
      colour += share * (uBody + uLedLine * (1.0 - smoothstep(0.014, 0.03, edge)) + haze(edge));
      share *= shine(dot(-way, wall));
      way = reflect(way, wall);
      from = at;
    }
    // The joint between two panels: a dark line 5 mm wide, fading out where a pixel covers more than a centimetre.
    float toJoint = min(fract(along), 1.0 - fract(along)) * uPanel;
    float wide = max(fwidth(vWorld.z), 0.0001);
    float joint = clamp((0.0025 - toJoint) / wide + 0.5, 0.0, 1.0) * min(1.0, 0.01 / wide);
    colour *= 1.0 - 0.85 * joint;
    // The strip along this panel's own edge, and its light on the lacquer beside it.
    float here = abs(plain.y) > 0.5 ? uBoxHigh.x - abs(vWorld.x) : min(vWorld.y, uBoxHigh.y - vWorld.y);
    float pixel = max(fwidth(here), 0.00001);
    float halo = uGlow * 0.2 * exp(-max(here - 0.028, 0.0) / (6.0 * pixel + 0.004));
    colour += uLedLine * (clamp((0.028 - here) / pixel + 0.5, 0.0, 1.0) * min(1.0, 0.028 / pixel) + halo) + haze(here);
  }
  gl_FragColor = vec4(colour, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor.rgb += (grain(gl_FragCoord.xy) - 0.5) / 255.0;
}`;

export type LampSurface = keyof typeof LAMP_ON;
