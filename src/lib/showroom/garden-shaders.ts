// How the garden is shaded: the lines every surface out there shares (the wind, the sun and its shadows,
// the sky, the haze of distance, the seasons) and then each kind of surface.
// All of it works in the garden's own space (metres, y up, as the room's), whichever way up it is drawn:
// in the picture the room's floor mirrors, the garden is drawn upside down and `uFlip` says so.

export const PARS = `
precision highp sampler2DShadow;
precision highp sampler3D;
uniform float uTime;
uniform vec4 uWind;        // which way it blows (x, z), how hard, and whether it is held still for a picture of the shadows
uniform vec3 uOrigin;      // where the garden's own middle lies in the room's space
uniform float uFlip;       // -1 in the floor's mirror picture
uniform float uCut;        // 1 where leaves are cut out hard (pictures with no smoothing of edges)
uniform vec3 uSunWay;      // towards the sun (or the moon)
uniform vec3 uSunLight;
uniform vec3 uSkyLight;    // the sky's light on what faces up
uniform vec3 uGroundLight; // and what the ground throws back on what faces down
uniform vec4 uHaze;        // the colour distance fades to, and how fast
uniform vec4 uYear;        // leaf on the trees, autumn colour, snow, the fresh green of spring
uniform vec4 uYear2;       // blossom, dry grass, ice, fallen leaves
#define uEye vec3( cameraPosition.x, cameraPosition.y * uFlip, cameraPosition.z )
`;

// The wind: gusts that travel across the garden, so one tree leans a moment before the next.
export const WIND = `
#ifndef G_WIND
#define G_WIND
float gGust( vec2 p ) {
  vec2 q = p * 0.05 - uWind.xy * uTime * 0.17;
  float a = sin( q.x * 1.9 + 1.3 * sin( q.y * 1.1 + uTime * 0.07 ) );
  float b = sin( dot( q, vec2( 0.8, 1.7 ) ) * 1.3 + 2.0 );
  return clamp( 0.5 + 0.3 * a + 0.2 * b, 0.0, 1.0 );
}
// How far the wind moves a point that gives so much (0 a trunk's foot, 1 a twig's tip).
// For the pictures of its shadows the garden holds still (uWind.w): everything stands where the wind leans
// it on the whole. The shadows are moved afterwards, where they fall (gDrift), every frame and smoothly.
vec3 gSway( vec3 p, float flex, float phase ) {
  float give = flex * flex;
  if ( uWind.w > 0.5 ) {
    float held = uWind.z * 0.5;
    return vec3( uWind.x * held * 0.5, -0.11 * held * uWind.z * 0.625, uWind.y * held * 0.5 ) * give;
  }
  float force = uWind.z * ( 0.25 + 0.75 * gGust( p.xz ) );
  float lean = force * ( 0.8 + 0.2 * sin( uTime * 1.1 + phase * 6.3 + p.x * 0.21 ) );
  vec3 moved = vec3( uWind.x, 0.0, uWind.y ) * lean * give * 0.5;
  moved += vec3( -uWind.y, 0.0, uWind.x ) * sin( uTime * 1.9 + phase * 17.0 + p.z * 0.6 ) * force * give * 0.13;
  moved.y += ( sin( uTime * 2.6 + phase * 11.0 + p.x * 0.8 ) * 0.09 - 0.11 * lean ) * force * give;
  return moved;
}
// Where the wind has carried the shadow of a twig's tip from where it lay when the pictures were taken: the
// sway above, as far as the place a shadow falls can tell (over the ground, in metres). Two layers of leaf
// (0 and 1) drift a little apart, as the near and the far side of a crown do: their shadows cross and part.
vec2 gDrift( vec2 p, float layer ) {
  float force = uWind.z * ( 0.25 + 0.75 * gGust( p ) );
  float own = sin( p.x * 0.83 + layer * 2.1 ) + sin( p.y * 1.07 - layer * 1.3 );
  float lean = force * ( 0.8 + 0.2 * sin( uTime * 1.1 + own * 1.6 + p.x * 0.21 ) ) - uWind.z * 0.5;
  vec2 moved = uWind.xy * lean * 0.5;
  moved += vec2( -uWind.y, uWind.x ) * sin( uTime * 1.9 + own * 2.3 + p.y * 0.6 ) * force * 0.13;
  // The quick flutter of twigs: a finger's width.
  moved += force * 0.02 * vec2( sin( uTime * 5.3 + p.x * 4.1 + p.y * 2.7 + layer * 3.0 ), cos( uTime * 4.7 - p.x * 2.3 + p.y * 4.9 + layer * 5.0 ) );
  return moved;
}
#endif`;

// How the fragment of something solid opens. In the floor's mirror picture nothing of it is drawn under the
// ground, and in a picture of depths (DEPTH_ONLY) only how high it stands is written.
const SOLID_OPENS = `void main() {
  if ( uFlip < 0.0 && vAt.y < 0.012 ) discard;
  #ifdef DEPTH_ONLY
  gl_FragColor = vec4( clamp( ( vAt.y - uOrigin.y ) / 16.0, 0.0, 1.0 ), 0.0, 0.0, 1.0 );
  return;
  #endif`;
// What a glow's corners hand its fragments (where on its card, how bright, where in the garden), and how its
// card is stood once the corner's place `at` is worked out.
const GLOW_HANDS = `varying vec2 vUv;
varying float vBright;
varying vec3 vAt;`;
const GLOW_STANDS = `  vAt = at + uOrigin;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( at, 1.0 );
}`;
// How the fragment of a glow opens, a round patch of light on a card: it is in no picture of depths.
const GLOW_OPENS = `void main() {
  if ( uFlip < 0.0 && vAt.y < 0.012 ) discard;
  #ifdef DEPTH_ONLY
  discard;
  #endif
  vec2 p = vUv * 2.0 - 1.0;`;

export const LIGHT = `
${WIND}
uniform sampler2DShadow uShade;
uniform mat4 uShadeAt;
uniform vec2 uShadeSize;   // one pixel of the shadow picture, and whether there is one
uniform float uShadeWide;  // a hand's width (12 cm) in the shadow picture's own measure
uniform float uSpare;         // 1 where the machine is hard pressed: the costly things are asked less often
uniform sampler2D uSunSeen;      // the garden as the sun sees it, small: how high what it sees stands (red, a sixteenth), how far it gives to the wind (green)
uniform sampler2D uSunOnGround;  // the ground from above: how much of the sun reaches it (red), how far the shadows there give to the wind (green), how much sky it sees (blue)
uniform vec4 uSunOnGroundAt;     // that picture's corner (x, z), and one over how far it reaches each way
uniform float uSunOnGroundIs;    // whether there is one
uniform sampler2D uSkyA;
uniform sampler2D uSkyB;
uniform vec3 uSkyMix;      // how much of the second sky, and how bright each is shown
uniform vec3 uLampLight;       // how far the garden's lamps are on (x): not at all by day
uniform sampler3D uLampAir;    // the lamps' light in the air over the garden, worked out once (see LAMP_FRAGMENT): how much arrives at a place (red, green, blue: the root of an eighth of it) and how much of the room's own light comes out to it through the glass (alpha: its root)
uniform sampler3D uLampWay;    // and where most of it comes from
uniform sampler2D uLampGround; // the same on the ground, fine enough for the pool of light at a lamp's foot; where the pool lies, the glow of the lamps under its water
uniform vec4 uLampFrom;        // the low corner of that box of air, in the garden's own metres, and whether it has been worked out
uniform vec3 uLampOver;        // one over its size each way
uniform vec3 uRoomLight;       // what the room's lamps send out through the glass
uniform sampler2D uRoof;   // the garden from straight above: how high whatever stands at each place reaches
uniform vec4 uRoofAt;      // that picture's corner (x, z) and how far it reaches each way
uniform float uRoofIs;     // whether there is one
uniform vec4 uCloud;       // how much of the sun a passing cloud takes
uniform vec3 uBounceStone; // what laid stone and gravel throw back of the light that falls on them
uniform vec3 uBounceLawn;  // and what the lawns do
uniform samplerCube uOwnPicture; // the garden's picture of itself, taken six ways from before the glass
uniform vec4 uOwnPictureAt;      // where it was taken, and how fine it is (0: there is none, 1: 512 dots a side, 2: 1,024)
uniform vec4 uLaid;              // from the axis to the south hedge, from the glass to the far hedge, from the axis to the north hedge

// What a mirror out in the garden shows along a ray: the ray is followed to the hedges round the garden (or
// up to the sky) and that place is looked up in the garden's picture of itself.
vec3 gMirrored( vec3 from, vec3 way, float blurred ) {
  vec3 low = uOrigin + vec3( -8.0, -0.5, -uLaid.z );
  vec3 high = uOrigin + vec3( uLaid.y + 2.0, 90.0, uLaid.x );
  vec3 safe = mix( vec3( -1.0 ), vec3( 1.0 ), step( 0.0, way ) ) * max( abs( way ), vec3( 0.0001 ) );
  vec3 reach = ( mix( low, high, step( 0.0, way ) ) - from ) / safe;
  vec3 there = from + way * max( min( reach.x, min( reach.y, reach.z ) ), 0.5 );
  return textureLod( uOwnPicture, there - uOwnPictureAt.xyz, blurred + log2( max( uOwnPictureAt.w, 1.0 ) ) ).rgb;
}

// Clouds cross the sun: their shadows drift over the garden with the wind, a few hundred metres across.
float gCloud( vec3 p ) {
  if ( uCloud.x < 0.001 ) return 1.0;
  vec2 q = ( p.xz - uSunWay.xz * ( ( p.y - uOrigin.y ) / max( uSunWay.y, 0.2 ) ) ) * 0.011 - uWind.xy * uTime * 0.085;
  float n = 0.5 + 0.27 * sin( q.x * 1.7 + 1.3 * sin( q.y * 1.3 + 0.5 ) ) + 0.23 * sin( q.y * 2.3 - q.x * 0.9 + 2.0 + 0.8 * sin( q.x * 0.7 ) );
  return 1.0 - uCloud.x * smoothstep( 0.5, 0.85, n );
}
// How much of the sky a place sees: all of it in the open, less at the foot of a hedge or a planter, little
// under a tree's crown. Read from the picture of the garden from above, at three widths: whatever stands
// higher than this place within half a metre, within two, within five hides so much of its sky.
float gOpen( vec3 p ) {
  if ( uRoofIs < 0.5 ) return 1.0;
  vec2 at = ( p.xz - uRoofAt.xy ) / uRoofAt.zw;
  vec2 inside = min( at, 1.0 - at );
  float there = smoothstep( 0.0, 0.04, min( inside.x, inside.y ) );
  if ( there <= 0.0 ) return 1.0;
  float here = p.y - uOrigin.y;
  float a = textureLod( uRoof, at, 2.0 ).r * 16.0 - here;
  float b = textureLod( uRoof, at, 4.0 ).r * 16.0 - here;
  float c = textureLod( uRoof, at, 5.6 ).r * 16.0 - here;
  float hidden = 0.3 * clamp( a / 0.45, 0.0, 1.0 ) + 0.38 * clamp( b / 1.3, 0.0, 1.0 ) + 0.32 * clamp( c / 2.6, 0.0, 1.0 );
  return 1.0 - 0.72 * hidden * there;
}

// The sky in one direction: a photograph of half the sky, the half that faces the windows.
vec3 gSkyAt( vec2 at ) {
  return mix( texture2D( uSkyA, at ).rgb * uSkyMix.y, texture2D( uSkyB, at ).rgb * uSkyMix.z, uSkyMix.x );
}
// Behind the house (seen from a corner window, or by whatever mirrors) the same half is shown again the
// other way round, so the two meet without a seam, and drawn from the part of the picture that has no sun in
// it: there is one sun in the sky. Only next to due south, where the sun's half ends, the picture runs on
// as it is for a few degrees and fades into that.
vec3 gSky( vec3 way ) {
  float about = atan( way.z, way.x );
  float up = clamp( asin( clamp( way.y, -1.0, 1.0 ) ) / 1.5707963, 0.004, 0.998 );
  float across = 0.5 + about / 3.14159265;
  vec3 sky;
  if ( across > 1.0 ) {
    float back = 2.0 - across;
    sky = gSkyAt( vec2( 0.72 * back, up ) );
    float near = smoothstep( 0.94, 1.0, back );
    if ( near > 0.0 ) sky = mix( sky, gSkyAt( vec2( min( back, 0.998 ), up ) ), near );
  } else {
    sky = gSkyAt( vec2( clamp( across < 0.0 ? -0.72 * across : across, 0.002, 0.998 ), up ) );
  }
  return mix( sky, uHaze.rgb, smoothstep( 0.0, -0.1, way.y ) );
}
// The shadow picture is taken with the garden held still. A place asks it about where its shadow lay then:
// moved back by as far as the wind has carried whatever throws the shadow (a crown a hand's width or two, a
// planter not at all), reckoned at the ground this ray of sun lands on, so a shadow moves as one down a
// hedge, over the lawn and across the room's floor.
vec2 gStill( vec2 at, vec3 p ) {
  float give = min( textureLod( uSunSeen, at, 2.5 ).g * 1.5, 1.0 );
  if ( give < 0.004 ) return at;
  vec2 lands = p.xz - uSunWay.xz * ( max( p.y - uOrigin.y, 0.0 ) / max( uSunWay.y, 0.2 ) );
  vec2 moved = gDrift( lands, 0.0 ) * give;
  return at - ( uShadeAt * vec4( moved.x, 0.0, moved.y, 0.0 ) ).xy * 0.5;
}
// How much of the sun reaches a place: 1 in the open, 0 in shade, between the two at a shadow's edge.
float gShadow( vec3 p, vec3 face ) {
  float cloud = gCloud( p );
  if ( uShadeSize.y < 0.5 ) return cloud;
  vec4 lit = uShadeAt * vec4( p + face * 0.05 + uSunWay * 0.03, 1.0 );
  vec3 at = lit.xyz * 0.5 + 0.5;
  if ( at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || at.z > 1.0 ) return cloud;
  at.xy = gStill( at.xy, p );
  float deep = at.z - 0.0004;
  float wide = uShadeSize.x * 1.4;
  float sum = texture( uShade, vec3( at.xy, deep ) ) * 2.0;
  sum += texture( uShade, vec3( at.xy + vec2( wide, wide * 0.4 ), deep ) );
  sum += texture( uShade, vec3( at.xy + vec2( -wide, -wide * 0.4 ), deep ) );
  // A machine that is hard pressed asks three times, not five: the edge of a shadow on a hedge is a little less even.
  if ( uSpare > 0.5 ) return sum / 4.0 * cloud;
  sum += texture( uShade, vec3( at.xy + vec2( -wide * 0.4, wide ), deep ) );
  sum += texture( uShade, vec3( at.xy + vec2( wide * 0.4, -wide ), deep ) );
  return sum / 6.0 * cloud;
}
// The same for a leaf in a crown, asked about a place beyond the crown: whatever shades a crown stands far
// from it, and a shadow thrown from far off has a soft edge.
float gShadowWide( vec3 p ) {
  float cloud = gCloud( p );
  if ( uShadeSize.y < 0.5 ) return cloud;
  vec4 lit = uShadeAt * vec4( p, 1.0 );
  vec3 at = lit.xyz * 0.5 + 0.5;
  if ( at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || at.z > 1.0 ) return cloud;
  at.xy = gStill( at.xy, p );
  float deep = at.z - 0.0006;
  float wide = uShadeWide;
  float sum = texture( uShade, vec3( at.xy, deep ) ) * 2.0;
  sum += texture( uShade, vec3( at.xy + vec2( wide, wide * 0.4 ), deep ) );
  sum += texture( uShade, vec3( at.xy + vec2( -wide * 0.4, wide ), deep ) );
  sum += texture( uShade, vec3( at.xy + vec2( -wide, -wide * 0.4 ), deep ) );
  sum += texture( uShade, vec3( at.xy + vec2( wide * 0.4, -wide ), deep ) );
  if ( uSpare > 0.5 ) return sum / 6.0 * cloud;
  sum += texture( uShade, vec3( at.xy + vec2( wide * 1.9, -wide * 1.1 ), deep ) );
  sum += texture( uShade, vec3( at.xy + vec2( wide * 1.1, wide * 1.9 ), deep ) );
  sum += texture( uShade, vec3( at.xy + vec2( -wide * 1.9, wide * 1.1 ), deep ) );
  sum += texture( uShade, vec3( at.xy + vec2( -wide * 1.1, -wide * 1.9 ), deep ) );
  return sum / 10.0 * cloud;
}
// The sun and the sky on the ground (x and y): looked up in the picture of the ground's light, which was
// worked out once and with care (a shadow thrown from far off has a wide soft edge, one thrown from a hand's
// breadth away a sharp one), and moved by the wind. Two layers of leaf drift apart and their shadows with
// them, so the dapple under a tree shifts within itself as it sways.
vec2 gGround( vec3 p ) {
  vec2 at = ( p.xz - uSunOnGroundAt.xy ) * uSunOnGroundAt.zw;
  if ( uSunOnGroundIs < 0.5 || at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 ) return vec2( gShadow( p, vec3( 0.0, 1.0, 0.0 ) ), gOpen( p ) );
  vec3 here = texture2D( uSunOnGround, at ).rgb;
  float sun = here.r;
  if ( here.g > 0.004 ) {
    vec2 a = gDrift( p.xz, 0.0 ) * here.g * uSunOnGroundAt.zw;
    vec2 b = gDrift( p.xz, 1.0 ) * here.g * uSunOnGroundAt.zw;
    sun = 0.5 * ( texture2D( uSunOnGround, at - a ).r + texture2D( uSunOnGround, at - b ).r );
  }
  return vec2( sun * gCloud( p ), here.b );
}
// What the ground beside a place throws back up at it: laid stone a warm grey, lawn its green, snow nearly
// all it gets; a great deal where the sun lies on that ground and little where it is in shade. This is the
// light that fills the side of a planter turned from the sun and greens the underside of a crown.
vec3 gBounce( vec3 p, vec3 face ) {
  vec3 q = p - uOrigin;
  float stone = max( 1.0 - smoothstep( 4.4, 6.0, q.x ), 1.0 - smoothstep( 4.6, 5.8, abs( q.z ) ) );
  vec3 gives = mix( uBounceLawn, uBounceStone, stone );
  // The ground that lights a place is the ground before it: a little out from its foot, further the higher it is.
  float out_ = 0.3 + 0.5 * max( q.y, 0.0 );
  vec3 foot = vec3( p.x + face.x * out_, uOrigin.y + 0.03, p.z + face.z * out_ );
  float lit = gCloud( foot );
  if ( uShadeSize.y > 0.5 ) {
    vec4 from = uShadeAt * vec4( foot + uSunWay * 0.06, 1.0 );
    vec3 at = from.xyz * 0.5 + 0.5;
    if ( at.x > 0.0 && at.x < 1.0 && at.y > 0.0 && at.y < 1.0 && at.z < 1.0 ) lit *= texture( uShade, vec3( at.xy, at.z - 0.0006 ) );
  }
  return gives * ( uSunLight * max( uSunWay.y, 0.0 ) * lit + uSkyLight );
}
// The garden's own lamps, lit in the evening and at night, and the room's light that falls out through the
// glass. None of them is asked about here: what they all give was worked out once, for every place in the
// air over the garden and on its ground, with what stands in their way, and is looked up.
// The light in the air at a place: how much arrives (rgb), how much of the room's own (a), and from where.
vec4 gLampAir( vec3 p, out vec3 way ) {
  way = vec3( 0.0, 1.0, 0.0 );
  if ( uLampLight.x < 0.0005 || uLampFrom.w < 0.5 ) return vec4( 0.0 );
  vec3 at = ( p - uOrigin - uLampFrom.xyz ) * uLampOver;
  if ( at.x < 0.0 || at.x > 1.0 || at.z < 0.0 || at.z > 1.0 || at.y > 1.0 ) return vec4( 0.0 );
  // The box is cut finely near the ground, where the lamps are, and coarsely high up.
  vec3 where = vec3( at.x, at.z, sqrt( max( at.y, 0.0 ) ) );
  vec4 air = texture( uLampAir, where );
  way = texture( uLampWay, where ).xyz * 2.0 - 1.0;
  return vec4( air.rgb * air.rgb * 8.0, air.a * air.a ) * uLampLight.x;
}
// The picture of the ground: the lamps' light on it (rgb) and the room's (a).
vec4 gLampGround( vec3 p ) {
  if ( uLampLight.x < 0.0005 || uLampFrom.w < 0.5 ) return vec4( 0.0 );
  vec2 at = ( p.xz - uOrigin.xz - uLampFrom.xz ) * uLampOver.xz;
  if ( at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 ) return vec4( 0.0 );
  vec4 here = texture2D( uLampGround, at );
  return vec4( here.rgb * here.rgb * 8.0, here.a * here.a ) * uLampLight.x;
}
// What they give a surface: all of it where the surface faces the lamp, none where it is turned away, half
// where lamps stand on every side. A leaf lit from behind hands some of the light on.
vec3 gLampSeen( vec3 p, vec3 face, float through ) {
  #ifdef G_ON_GROUND
  vec4 lies = gLampGround( p );
  return ( lies.rgb + uRoomLight * lies.a ) * ( 0.7 + 0.3 * face.y );
  #else
  vec3 way;
  vec4 air = gLampAir( p, way );
  if ( air.r + air.g + air.b + air.a < 0.00002 ) return vec3( 0.0 );
  float directed = length( way );
  float toward = dot( face, way / max( directed, 0.001 ) );
  float facing = mix( 0.5, max( toward, 0.0 ), min( directed * 1.1, 1.0 ) );
  facing += through * 0.45 * max( -toward, 0.0 ) * directed;
  vec3 q = p - uOrigin;
  vec3 toGlass = normalize( vec3( -q.x - 0.4, 1.5 - q.y, -q.z * 0.5 ) );
  return air.rgb * facing + uRoomLight * air.a * ( 0.2 + 0.8 * max( dot( face, toGlass ), 0.0 ) );
  #endif
}
vec3 gLamps( vec3 p, vec3 face ) {
  return gLampSeen( p, face, 0.0 );
}
// What a surface gives back: sun where it reaches, the sky everywhere, the sun shining through a leaf
// seen from behind, and a sheen.
vec3 gLit( vec3 colour, vec3 face, vec3 p, float shade, float open, float through, float sheen, float rough ) {
  vec3 look = normalize( uEye - p );
  float toSun = dot( face, uSunWay );
  float upward = 0.5 + 0.5 * face.y;
  vec3 below = uGroundLight;
  // Near the ground it is the ground just there that lights a thing from below; high up, the garden as a whole.
  if ( upward < 0.97 ) below = mix( uGroundLight, gBounce( p, face ), exp( -max( p.y - uOrigin.y, 0.0 ) * 0.1 ) );
  vec3 light = uSunLight * max( toSun, 0.0 ) * shade + mix( below, uSkyLight, upward ) * open + gLampSeen( p, face, through ) * mix( 1.0, open, 0.4 );
  vec3 seen = colour * light;
  seen += colour * uSunLight * through * shade * max( -toSun, 0.0 ) * ( 0.5 + 0.5 * pow( max( dot( -look, uSunWay ), 0.0 ), 3.0 ) ) * vec3( 1.15, 1.1, 0.42 );
  vec3 half_ = normalize( uSunWay + look );
  seen += uSunLight * sheen * pow( max( dot( face, half_ ), 0.0 ), mix( 90.0, 6.0, rough ) ) * max( toSun, 0.0 ) * shade;
  return seen;
}
vec3 gHaze( vec3 colour, vec3 p ) {
  vec3 way = p - uEye;
  float far = length( way );
  // The air between is lit by the sun: looked through towards the sun it glows warm.
  vec3 air = uHaze.rgb + uSunLight * 0.3 * pow( max( dot( way / max( far, 0.001 ), uSunWay ), 0.0 ), 6.0 ) * smoothstep( -0.05, 0.12, uSunWay.y );
  return mix( colour, air, 1.0 - exp( -far * uHaze.w ) );
}
float gLum( vec3 c ) {
  return dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
}
//GLASS`;

// What stands between the garden and the eye: the room hands the garden its window's glass, which dims what
// is seen through it a little and lays what it mirrors of the room over it. These lines stand in for it
// where "//GLASS" is written; with no glass a thing is seen as it is.
export const NO_GLASS = "vec3 gGlass( vec3 seen, vec3 p ) { return seen; }";

const BARE = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;
const FINISH = `
  gl_FragColor.rgb = gGlass( gl_FragColor.rgb, vAt );${BARE}`;

// ---------------------------------------------------------------- the sky

export const SKY_VERTEX = `
${PARS}
varying vec3 vWay;
void main() {
  vWay = position;
  vec4 at = projectionMatrix * viewMatrix * modelMatrix * vec4( position, 1.0 );
  gl_Position = at.xyww;
}`;

export const SKY_FRAGMENT = `
${PARS}
${LIGHT}
varying vec3 vWay;
void main() {
  vec3 way = normalize( vWay );
  vec3 sky = gSky( way );
  // The sun itself: a picture of the sky cannot hold how bright it is. Its disc dazzles and the air round
  // it glares, unless a cloud is before it; after dark there is none.
  float toSun = max( dot( way, uSunWay ), 0.0 );
  float sunOut = smoothstep( 0.25, 1.0, dot( uSunLight, vec3( 0.3333 ) ) ) * gCloud( uEye ) * gCloud( uEye ) * smoothstep( -0.01, 0.03, way.y );
  sky += uSunLight * sunOut * ( 2.5 * smoothstep( 0.99988, 0.99997, toSun ) + 0.3 * pow( toSun, 700.0 ) + 0.035 * pow( toSun, 48.0 ) );
  gl_FragColor = vec4( gGlass( sky, uEye + way * 900.0 ), 1.0 );
  ${BARE}
}`;

// ---------------------------------------------------------------- what stands still: ground, stone

export const SOLID_VERTEX = `
${PARS}
${WIND}
#ifdef SWAYS
attribute float flex;
#endif
varying vec3 vAt;
varying vec3 vFace;
varying vec2 vUv;
varying float vGive;
void main() {
  vec3 at = position;
  vGive = 0.0;
  #ifdef SWAYS
  at += gSway( at + uOrigin, flex, 0.0 );
  vGive = flex * flex;
  #endif
  #ifdef SHIMMERS
  at += normal * ( gGust( ( at + uOrigin ).xz * 3.0 ) - 0.5 ) * 0.012 * uWind.z * sin( uTime * 3.0 + at.x * 5.0 + at.z * 4.0 );
  #endif
  vAt = at + uOrigin;
  vFace = normal;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( at, 1.0 );
}`;

// Ground that lies flat: lawn, gravel, paving. Its picture is laid out in metres over the garden.
export const GROUND_FRAGMENT = `
#define G_ON_GROUND 1
${PARS}
${WIND}
${LIGHT}
uniform sampler2D uMap;
uniform sampler2D uNormalMap;
uniform sampler2D uLitter;
uniform sampler2D uPatch;  // something uneven, for the patches no ground is without
uniform float uPatchy;
uniform vec4 uLay;   // metres to one repeat, mown stripes (0 or 1), fallen leaves (0 or 1), sheen
uniform vec3 uTint;
varying vec3 vAt;
varying vec3 vFace;
void main() {
  if ( uFlip < 0.0 ) discard;
  #ifdef DEPTH_ONLY
  gl_FragColor = vec4( clamp( ( vAt.y - uOrigin.y ) / 16.0, 0.0, 1.0 ), 0.0, 0.0, 1.0 );
  return;
  #endif
  vec2 at = vAt.xz / uLay.x;
  #ifdef SLABS
  // Laid stone: slabs of 90 by 60, every other row moved on by half a slab, each cut from another part of
  // the block, a dark joint between them.
  vec2 slab = vAt.xz / vec2( 0.9, 0.6 );
  slab.x += 0.5 * mod( floor( slab.y ), 2.0 );
  vec2 which = floor( slab );
  float own = fract( sin( dot( which, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
  vec2 edge = min( fract( slab ), 1.0 - fract( slab ) ) * vec2( 0.9, 0.6 );
  float nearest = min( edge.x, edge.y );
  float joint = 1.0 - smoothstep( 0.0015, 0.0015 + max( fwidth( vAt.x ), fwidth( vAt.z ) ) * 1.2 + 0.002, nearest );
  at = at + vec2( own * 7.3, fract( own * 13.7 ) * 5.1 );
  vec3 colour = texture2D( uMap, at ).rgb * uTint * ( 0.9 + 0.2 * fract( own * 5.9 ) );
  colour = mix( colour, vec3( gLum( colour ) ), 0.35 );
  colour *= 1.0 - 0.5 * joint * smoothstep( 0.06, 0.012, max( fwidth( vAt.x ), fwidth( vAt.z ) ) );
  // A slab is a little worn towards its edges.
  colour *= 0.94 + 0.06 * smoothstep( 0.0, 0.05, nearest );
  #else
  vec3 colour = texture2D( uMap, at ).rgb * uTint;
  #endif
  // Seen from near, a dot of the picture grows larger than a dot of the screen and the ground goes soft. A
  // finer copy of the same picture, laid over it there, keeps the grain of stone, gravel and grass.
  float dotsWide = max( fwidth( vAt.x ), fwidth( vAt.z ) ) / uLay.x * 1024.0;
  float near_ = 1.0 - smoothstep( 0.5, 2.0, dotsWide );
  if ( near_ > 0.001 ) colour *= mix( 1.0, clamp( gLum( texture2D( uMap, at * 4.7 + 0.31 ).rgb ) / max( gLum( texture2D( uMap, at, 10.0 ).rgb ), 0.02 ), 0.6, 1.5 ), 0.6 * near_ );
  vec3 bump = texture2D( uNormalMap, at ).xyz * 2.0 - 1.0;
  if ( near_ > 0.001 ) bump.xy += ( texture2D( uNormalMap, at * 4.7 + 0.31 ).xy * 2.0 - 1.0 ) * 0.6 * near_;
  vec3 face = normalize( vec3( bump.x, bump.z * 1.6, bump.y ) );
  vec3 wide = texture2D( uPatch, vAt.xz * 0.047 + 0.37 ).rgb;
  float patchy = gLum( wide ) / max( gLum( texture2D( uPatch, vAt.xz * 0.047 + 0.37, 6.0 ).rgb ), 0.02 );
  colour *= mix( 1.0, clamp( patchy, 0.6, 1.5 ), uPatchy );
  float sheen = uLay.w;
  if ( uLay.y > 0.5 ) {
    // A mown lawn: the mower lays the blades one way, then the other. Seen along them one stripe is lighter.
    float stripe = clamp( sin( vAt.z * 3.14159265 / 0.92 ) * 5.0, -1.0, 1.0 );
    vec2 toEye = normalize( uEye.xz - vAt.xz );
    colour *= 1.0 - 0.2 * stripe * toEye.x;
    colour *= 1.0 + 0.05 * ( gGust( vAt.xz * 2.0 ) - 0.5 ) * uWind.z;
    // The fresh green of spring, the tired green of late summer.
    colour = mix( colour, colour * vec3( 1.05, 1.12, 0.8 ), uYear.w );
    colour = mix( colour, vec3( gLum( colour ) ) * vec3( 1.15, 1.05, 0.6 ), 0.28 * uYear2.y );
  }
  if ( uLay.z > 0.5 && uYear2.w > 0.001 ) {
    vec4 fallen = texture2D( uLitter, vAt.xz / 2.3 );
    float where = smoothstep( 0.42, 0.75, gLum( texture2D( uPatch, vAt.xz * 0.031 + 0.11 ).rgb ) / max( gLum( texture2D( uPatch, vec2( 0.5 ), 8.0 ).rgb ), 0.02 ) * 0.62 );
    float lies = fallen.a * uYear2.w * ( 0.35 + 0.65 * where );
    colour = mix( colour, fallen.rgb * vec3( 1.1, 0.85, 0.6 ), lies );
    face = normalize( mix( face, vec3( 0.0, 1.0, 0.0 ), lies * 0.6 ) );
  }
  // Snow lies over everything flat, thinner where the ground is rough.
  float snow = uYear.z * smoothstep( 0.0, 0.5, uYear.z * 1.5 - 0.5 * ( 1.0 - gLum( wide ) * 2.0 ) );
  vec3 drift = texture2D( uNormalMap, vAt.xz * 0.19 ).xyz * 2.0 - 1.0;
  colour = mix( colour, vec3( 0.82, 0.86, 0.92 ), snow );
  face = normalize( mix( face, vec3( drift.x * 0.35, 1.0, drift.y * 0.35 ), snow ) );
  sheen = mix( sheen, 0.5, snow );
  vec2 light = gGround( vAt );
  float shade = light.x;
  float open = light.y;
  vec3 seen = gLit( colour, face, vAt, shade, open, 0.0, sheen, mix( 0.7, 0.25, snow ) );
  if ( uLay.y > 0.5 ) {
    // A lawn is blades, not a painted floor. Looked along towards the sun the light comes through them
    // and they glow yellow-green; looked along any way their tips catch the sky and the lawn pales.
    vec3 over = normalize( vAt - uEye );
    float low = pow( 1.0 - max( -over.y, 0.0 ), 3.0 );
    float into = max( dot( over, uSunWay ), 0.0 );
    seen += colour * uSunLight * shade * low * into * into * 0.4 * vec3( 1.2, 1.25, 0.45 ) * ( 1.0 - snow );
    seen += colour * uSkyLight * open * low * 0.35 * ( 1.0 - snow );
  }
  // Looked along, laid stone and raked gravel give back a little of what stands beyond them, blurred: the
  // sky's pale light far down a terrace, the dark of a hedge at its foot.
  if ( uOwnPictureAt.w > 0.5 && sheen > 0.001 ) {
    vec3 back = normalize( vAt - uEye );
    float glance = pow( 1.0 - max( dot( -back, face ), 0.0 ), 5.0 );
    seen = mix( seen, gMirrored( vAt, reflect( back, normalize( mix( vec3( 0.0, 1.0, 0.0 ), face, 0.35 ) ) ), 4.6 ), glance * min( sheen * 1.6, 0.6 ) * mix( 0.5, 1.0, open ) );
  }
  gl_FragColor = vec4( gHaze( seen, vAt ), 1.0 );
  ${FINISH}
}`;

// Stone with sides: coping, plinths, planters. And bark, which is laid round a limb.
export const STONE_FRAGMENT = `
${PARS}
${LIGHT}
uniform sampler2D uMap;
uniform sampler2D uNormalMap;
uniform vec4 uLay;   // repeats, how much the bump shows, snow lies on it (0 or 1), sheen
uniform vec3 uTint;
varying vec3 vAt;
varying vec3 vFace;
varying vec2 vUv;
varying float vGive;
void main() {
  if ( uFlip < 0.0 && vAt.y < 0.012 ) discard;
  #ifdef DEPTH_ONLY
  gl_FragColor = vec4( clamp( ( vAt.y - uOrigin.y ) / 16.0, 0.0, 1.0 ), vGive, 0.0, 1.0 );
  return;
  #endif
  vec3 colour = texture2D( uMap, vUv * uLay.x ).rgb * uTint;
  vec3 face = normalize( vFace );
  if ( uLay.y > 0.001 ) {
    vec3 bump = texture2D( uNormalMap, vUv * uLay.x ).xyz * 2.0 - 1.0;
    vec3 side = normalize( cross( vec3( 0.0, 1.0, 0.0 ), face ) + vec3( 0.0001, 0.0, 0.0 ) );
    vec3 upward = cross( face, side );
    face = normalize( face + ( side * bump.x + upward * bump.y ) * uLay.y );
  }
  float snow = uLay.z * uYear.z * smoothstep( 0.45, 0.8, face.y );
  colour = mix( colour, vec3( 0.82, 0.86, 0.92 ), snow );
  float shade = gShadow( vAt, normalize( vFace ) );
  // The corner where a stone stands on the ground is dark.
  float open = ( 0.7 + 0.3 * smoothstep( 0.0, 0.35, vAt.y + face.y * 0.3 ) ) * gOpen( vAt + normalize( vFace ) * 0.12 );
  vec3 seen = gLit( colour, face, vAt, shade, open, 0.0, uLay.w, 0.55 );
  gl_FragColor = vec4( gHaze( seen, vAt ), 1.0 );
  ${FINISH}
}`;

// The country beyond the garden: hills laid out in fields with hedgerows between them, woods on the heights
// and in the folds, all of it paled by distance.
export const HILL_FRAGMENT = `
${PARS}
${LIGHT}
uniform sampler2D uMap;    // leaf, for the woods
uniform sampler2D uPatch;  // something uneven
varying vec3 vAt;
varying vec3 vFace;
varying vec2 vUv;          // metres along the ridge and metres up it, over 14
float hChance( vec2 v ) {
  return fract( sin( dot( v, vec2( 127.1, 311.7 ) ) ) * 43758.5453 );
}
void main() {
  if ( uFlip < 0.0 && vAt.y < 0.012 ) discard;
  #ifdef DEPTH_ONLY
  gl_FragColor = vec4( 0.0 );
  return;
  #endif
  vec2 m = vUv * 14.0;
  // Fields: strips that run up the slope, none quite straight, a hedgerow round each.
  vec2 lay = vec2( m.x / 46.0 + 0.3 * sin( m.y / 11.0 ), m.y / 9.0 + 0.35 * sin( m.x / 37.0 ) );
  vec2 cell = floor( lay );
  vec2 inCell = fract( lay );
  float kind = hChance( cell );
  float tone = hChance( cell + 7.7 );
  vec3 pasture = mix( vec3( 0.17, 0.27, 0.075 ), vec3( 0.26, 0.33, 0.1 ), tone );
  vec3 crop = mix( vec3( 0.44, 0.4, 0.17 ), vec3( 0.33, 0.37, 0.12 ), tone );
  vec3 colour = kind < 0.62 ? pasture : crop;
  float mean = max( gLum( texture2D( uPatch, vec2( 0.5 ), 8.0 ).rgb ), 0.02 );
  float rough = gLum( texture2D( uPatch, m / 70.0 ).rgb ) / mean;
  colour *= clamp( rough, 0.8, 1.2 );
  vec2 edge = min( inCell, 1.0 - inCell ) * vec2( 46.0, 9.0 );
  float hedge = 1.0 - smoothstep( 0.6, 1.6, min( edge.x, edge.y ) );
  // Woods where the land is rough, more of them the higher up, and now and then a whole field of them.
  float wooded = smoothstep( 0.95, 1.12, gLum( texture2D( uPatch, m / 190.0 + 0.3 ).rgb ) / mean + 0.012 * m.y + ( kind > 0.84 ? 0.4 : 0.0 ) );
  wooded = max( wooded, hedge * 0.85 );
  vec4 leaf = texture2D( uMap, m / vec2( 11.0, 8.0 ) );
  vec3 wood = vec3( 0.075, 0.125, 0.05 ) * ( 0.45 + 1.8 * gLum( leaf.rgb ) );
  // The year: fresh in spring; the woods turn and the fields are stubble in autumn; snow lies on the fields.
  colour = mix( colour, colour * vec3( 1.02, 1.14, 0.8 ), uYear.w );
  colour = mix( colour, vec3( gLum( colour ) ) * vec3( 1.35, 1.12, 0.62 ), 0.55 * uYear2.y );
  wood = mix( wood, vec3( gLum( wood ) ) * mix( vec3( 2.4, 1.5, 0.4 ), vec3( 2.0, 0.9, 0.3 ), tone ), uYear.y * ( 1.0 - uYear.z ) * ( 0.45 + 0.4 * rough - 0.3 ) );
  wood = mix( wood, vec3( gLum( wood ) ) * vec3( 1.5, 1.35, 1.3 ), uYear.z * 0.8 );
  colour = mix( colour, vec3( 0.82, 0.86, 0.92 ), uYear.z );
  colour = mix( colour, wood, wooded );
  vec3 face = normalize( normalize( vFace ) + vec3( 0.0, 0.25, 0.0 ) * ( rough - 1.0 ) * 2.0 );
  // Woods stand up out of the land: their sunny side is lit, the other is in their own shade.
  float shade = gCloud( vAt ) * mix( 1.0, 0.45 + 0.9 * gLum( leaf.rgb ), wooded );
  vec3 seen = gLit( colour, face, vAt, shade, mix( 1.0, 0.7, wooded ), 0.0, 0.0, 0.8 );
  // The hills stand kilometres off, further than they are built: that much air pales them and takes their contrast.
  vec3 through = gHaze( seen, vAt );
  gl_FragColor = vec4( mix( through, gHaze( vec3( gLum( seen ) ), vAt + ( vAt - uEye ) * 6.0 ), 0.5 ), 1.0 );
  ${FINISH}
}`;

// A clipped hedge: leaves over leaves, the same picture laid on from three sides so no side is stretched.
export const HEDGE_FRAGMENT = `
${PARS}
${LIGHT}
uniform sampler2D uMap;
uniform sampler2D uNormalMap;
uniform vec4 uLay;   // metres to one repeat, turns copper in autumn (0 or 1), nothing, sheen
uniform vec3 uTint;
varying vec3 vAt;
varying vec3 vFace;
${SOLID_OPENS}
  vec3 flat_ = normalize( vFace );
  vec3 share = pow( abs( flat_ ), vec3( 5.0 ) );
  share /= share.x + share.y + share.z;
  vec3 p = vAt / uLay.x;
  vec4 cx = texture2D( uMap, p.zy );
  vec4 cy = texture2D( uMap, p.xz );
  vec4 cz = texture2D( uMap, p.xy );
  vec4 leaf = cx * share.x + cy * share.y + cz * share.z;
  vec3 bx = texture2D( uNormalMap, p.zy ).xyz * 2.0 - 1.0;
  vec3 by = texture2D( uNormalMap, p.xz ).xyz * 2.0 - 1.0;
  vec3 bz = texture2D( uNormalMap, p.xy ).xyz * 2.0 - 1.0;
  bx = vec3( bx.xy + flat_.zy, abs( bx.z ) * flat_.x );
  by = vec3( by.xy + flat_.xz, abs( by.z ) * flat_.y );
  bz = vec3( bz.xy + flat_.xy, abs( bz.z ) * flat_.z );
  vec3 face = normalize( bx.zyx * share.x + by.xzy * share.y + bz.xyz * share.z );
  face = normalize( mix( flat_, face, 0.75 ) );
  vec3 colour = leaf.rgb * uTint;
  // Beech and hornbeam turn copper and keep their leaves all winter; yew stays as it is.
  float turned = uLay.y * uYear.y * smoothstep( 0.1, 0.6, uYear.y + ( leaf.a - 0.5 ) * 0.4 );
  colour = mix( colour, vec3( 0.52, 0.25, 0.08 ) * ( 0.3 + 2.4 * gLum( leaf.rgb ) ), turned );
  colour = mix( colour, colour * vec3( 1.08, 1.16, 0.78 ), uYear.w * uLay.y );
  float open = mix( 0.22, 1.0, leaf.a * leaf.a ) * ( 0.75 + 0.25 * smoothstep( 0.0, 0.5, vAt.y ) ) * gOpen( vAt + flat_ * 0.2 );
  float snow = uYear.z * smoothstep( 0.3, 0.75, flat_.y + ( leaf.a - 0.6 ) * 0.5 );
  colour = mix( colour, vec3( 0.82, 0.86, 0.92 ), snow );
  float shade = gShadow( vAt, flat_ );
  vec3 seen = gLit( colour, face, vAt, shade, open, 0.35 * ( 1.0 - snow ), uLay.w, 0.5 );
  gl_FragColor = vec4( gHaze( seen, vAt ), 1.0 );
  ${FINISH}
}`;

// ---------------------------------------------------------------- leaves

// A spray of leaves on a card: thousands of them make a crown. Each knows its tree: how much it gives in
// the wind, where the middle of its crown is (a crown is lit as a rounded mass), how deep in the crown it lies.
export const CARD_VERTEX = `
${PARS}
${WIND}
attribute vec4 aInfo;    // which of the four sprays, its own chance, its give in the wind, how far out it lies
attribute vec4 aCrown;   // the middle of its crown, and how far the crown reaches (0: it has none)
attribute vec4 aClump;   // the middle of the clump of leaf it belongs to, and how far that reaches
uniform vec4 uKind;      // loses its leaves (1), is the bare twig left behind (1), blossoms (1), flutter
uniform vec2 uCells;
varying vec3 vAt;
varying vec3 vFace;
varying vec3 vSide;
varying vec3 vUpward;
varying vec4 vRound;
varying vec4 vClump;
varying vec2 vUv;
varying vec4 vInfo;
varying float vGive;
// Drawn twice, for depths and then for colours: both times to the very same place.
invariant gl_Position;
void main() {
  vec3 foot = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  float fallen = 1.0 - step( aInfo.y * 0.97 + 0.015, uYear.x );
  float bloom = uKind.z * step( fract( aInfo.y * 3.71 ), uYear2.x * 0.88 );
  float keep = mix( 1.0, 1.0 - fallen, uKind.x );
  keep = max( keep, bloom );
  keep = mix( keep, fallen * step( fract( aInfo.y * 7.31 ), 0.72 ), uKind.y );
  float force = uWind.z * ( 0.25 + 0.75 * gGust( ( foot + uOrigin ).xz ) ) * uKind.w;
  vec3 local = position;
  float twist = sin( uTime * ( 4.0 + 3.0 * aInfo.y ) + aInfo.y * 40.0 ) * 0.3 * force;
  local.xz = mat2( cos( twist ), -sin( twist ), sin( twist ), cos( twist ) ) * local.xz;
  local.z += sin( uTime * 6.5 + aInfo.y * 60.0 + position.y * 4.0 + position.x * 3.0 ) * 0.07 * force * position.y;
  vec3 at = ( instanceMatrix * vec4( local * keep, 1.0 ) ).xyz;
  at += gSway( foot + uOrigin, aInfo.z, aInfo.y );
  mat3 turn = mat3( instanceMatrix );
  vFace = normalize( turn * normal );
  vSide = normalize( turn * vec3( 1.0, 0.0, 0.0 ) );
  vUpward = normalize( turn * vec3( 0.0, 1.0, 0.0 ) );
  vec3 fromCrown = at - aCrown.xyz;
  // The way out of its crown, and a number of chance that is the tree's own: no two trees are one green.
  vRound = vec4( normalize( fromCrown + vec3( 0.0, 0.4, 0.0 ) ), aCrown.w > 0.5 ? fract( sin( dot( aCrown.xz, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) : 0.5 );
  // How much leaf stands between this spray and the sun: the way through the crown to its sunward edge.
  float along = dot( fromCrown, uSunWay );
  float through = -along + sqrt( max( along * along - dot( fromCrown, fromCrown ) + aCrown.w * aCrown.w, 0.0 ) );
  vClump = vec4( ( at - aClump.xyz ) / max( aClump.w, 0.2 ), aCrown.w > 0.5 ? max( through, 0.0 ) : 0.35 );
  vAt = at + uOrigin;
  float cell = aInfo.x;
  vUv = vec2( ( mod( cell, uCells.x ) + uv.x ) / uCells.x, ( uCells.y - 1.0 - floor( cell / uCells.x ) + uv.y ) / uCells.y );
  vInfo = vec4( aInfo.y, bloom, aInfo.w, keep );
  vGive = aInfo.z * aInfo.z;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( at, 1.0 );
}`;

export const CARD_FRAGMENT = `
${PARS}
${LIGHT}
uniform sampler2D uMap;
uniform sampler2D uNormalMap;
uniform sampler2D uMapTurned;   // the same sprays in autumn leaf, where a tree has them
uniform sampler2D uMapBloom;
uniform vec4 uKind;
uniform vec4 uLeaf;      // has an autumn picture (1), has a normal picture (1), light through it, sheen
uniform vec3 uTint;
uniform vec3 uGold;      // what its leaves turn to in autumn
uniform vec3 uRust;
varying vec3 vAt;
varying vec3 vFace;
varying vec3 vSide;
varying vec3 vUpward;
varying vec4 vRound;
varying vec4 vClump;
varying vec2 vUv;
varying vec4 vInfo;
varying float vGive;
float gChance( vec2 v ) {
  return fract( 1.0e4 * sin( 17.0 * v.x + 0.1 * v.y ) * ( 0.1 + abs( sin( 13.0 * v.y + v.x ) ) ) );
}
// A number of chance that stays where it is on the spray and is one pixel fine at any distance.
float gGrain( vec3 at ) {
  float fine = 1.0 / max( length( dFdx( at.xy ) ), length( dFdy( at.xy ) ) );
  vec2 fines = vec2( exp2( floor( log2( fine ) ) ), exp2( ceil( log2( fine ) ) ) );
  vec2 grain = vec2( gChance( floor( fines.x * at.xy ) + at.z ), gChance( floor( fines.y * at.xy ) + at.z ) );
  float t = fract( log2( fine ) );
  float x = mix( grain.x, grain.y, t );
  float a = min( t, 1.0 - t );
  vec3 cases = vec3( x * x / ( 2.0 * a * ( 1.0 - a ) ), ( x - 0.5 * a ) / ( 1.0 - a ), 1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) ) );
  return clamp( x < 1.0 - a ? ( x < a ? cases.x : cases.y ) : cases.z, 0.0, 1.0 );
}
void main() {
  // Drawn for its colours after its depths, a leaf has nothing left to throw away: the depths say where it is.
  #ifndef DEPTHS_FIRST
  if ( uFlip < 0.0 && vAt.y < 0.012 ) discard;
  if ( vInfo.w < 0.01 ) discard;
  #endif
  // How many dots of the picture one pixel takes in. A leaf is some fifty dots long.
  float dots = max( fwidth( vUv.x ), fwidth( vUv.y ) ) * 1024.0;
  // Far off, where a leaf is a pixel or two, the picture is read a little softer: a crown seen across a
  // garden is masses of light and shade, not ten thousand separate leaves each with its own dark outline.
  float soft = 0.7 * smoothstep( 3.0, 12.0, dots );
  vec4 leaf = texture2D( uMap, vUv, soft );
  // How far this spray has turned: no two turn on the same day.
  float turned = uKind.x * smoothstep( vInfo.x * 0.55, vInfo.x * 0.55 + 0.45, uYear.y );
  if ( uLeaf.x > 0.5 ) leaf = mix( leaf, texture2D( uMapTurned, vUv, soft ), turned );
  if ( vInfo.y > 0.5 ) leaf = texture2D( uMapBloom, vUv, soft );
  // A picture seen small loses its thin parts: the bar is lowered with it, so a spray stays as full.
  float cover = ( leaf.a - mix( 0.42, 0.3, smoothstep( 2.0, 12.0, dots ) ) ) / max( fwidth( leaf.a ), 0.0001 ) + 0.5;
  // Far off a leaf is smaller than a pixel and the picture of a spray runs to a blot. There each pixel is
  // leaf or gap by chance, as often as the spray is leaf there: a crown keeps its fine, broken edge.
  float small = smoothstep( 9.0, 26.0, dots );
  float grain = gGrain( vec3( vUv * 64.0, floor( vInfo.x * 64.0 ) ) );
  if ( small > 0.0 ) cover = mix( cover, ( leaf.a * 1.7 - 0.08 - grain * 0.92 ) * 3.0 + 0.5, small );
  #ifndef DEPTHS_FIRST
  if ( cover < mix( 0.03, 0.5, uCut ) ) discard;
  #else
  cover = 1.0;
  #endif
  #ifdef DEPTH_ONLY
  gl_FragColor = vec4( clamp( ( vAt.y - uOrigin.y ) / 16.0, 0.0, 1.0 ), vGive, 0.0, clamp( cover, 0.0, 1.0 ) );
  return;
  #endif
  vec3 colour = leaf.rgb;
  if ( vInfo.y < 0.5 ) {
    colour *= uTint * ( 0.91 + 0.18 * fract( vInfo.x * 13.7 ) );
    // One tree is a yellower green, the next a bluer and darker one.
    colour *= mix( vec3( 1.1, 1.03, 0.8 ), vec3( 0.88, 0.97, 1.08 ), vRound.w ) * ( 0.88 + 0.24 * fract( vRound.w * 7.3 ) );
    if ( uLeaf.x < 0.5 ) colour = mix( colour, mix( uGold, uRust, fract( vInfo.x * 5.3 ) ) * ( 0.3 + 2.6 * gLum( leaf.rgb ) ), turned );
    else colour = mix( colour, colour * vec3( 1.25, 0.8, 0.55 ), turned * fract( vInfo.x * 5.3 ) );
    colour = mix( colour, colour * vec3( 1.3, 1.42, 0.78 ), uYear.w * uKind.x );
    colour = mix( colour, vec3( gLum( colour ) ) * vec3( 0.75, 0.68, 0.6 ), uKind.y );
  }
  vec3 flat_ = normalize( vFace ) * ( gl_FrontFacing ? 1.0 : -1.0 );
  vec3 face = flat_;
  if ( uLeaf.y > 0.5 ) {
    vec3 bump = texture2D( uNormalMap, vUv ).xyz * 2.0 - 1.0;
    face = normalize( vSide * bump.x + vUpward * bump.y + flat_ * bump.z );
  }
  // A crown is lit as clumps of leaf, each rounded, lit above and dark beneath, on one rounded mass; each
  // leaf adds its own glint to that.
  vec3 whole = normalize( vRound.xyz );
  float inClump = length( vClump.xyz );
  vec3 clump = vClump.xyz / max( inClump, 0.001 );
  vec3 mass = normalize( whole * 0.55 + clump * 0.75 + vec3( 0.0, 0.1, 0.0 ) );
  vec3 own = face;
  face = normalize( mix( face, mass, 0.68 ) );
  float out_ = clamp( vInfo.z, 0.0, 1.0 );
  // Little of the sky is seen from deep in a crown, from the heart of a clump or from beneath one.
  float open = mix( 0.3, 1.0, out_ * out_ ) * ( 0.66 + 0.34 * whole.y ) * mix( 0.55, 1.0, smoothstep( 0.2, 0.95, inClump ) ) * ( 0.72 + 0.28 * clump.y );
  float snow = uYear.z * uKind.y * smoothstep( 0.2, 0.7, vUpward.y ) * 0.5;
  colour = mix( colour, vec3( 0.82, 0.86, 0.92 ), snow );
  // The sun on a leaf. What stands between the two of its own crown is counted smoothly: so many metres
  // of leaf to cross, and whether the leaf is on the sunward or the far side of its own clump. The shadow
  // picture is asked only about what stands beyond the crown (another tree, a hedge), and softly. Asked
  // about the crown's own leaves it answers leaf by leaf, yes or no, and a crown comes out speckled
  // where it should be masses of light and shade.
  float beyond = gShadowWide( vAt + uSunWay * ( vClump.w + 0.9 ) );
  float sunward = smoothstep( -0.6, 0.35, dot( vClump.xyz, uSunWay ) );
  float shade = beyond * exp( -vClump.w * 0.6 ) * mix( 0.3, 1.0, sunward );
  // Deep in a crown little of the sun arrives even where there is a gap.
  shade *= mix( 0.55, 1.0, smoothstep( 0.3, 0.9, out_ ) );
  vec3 seen = gLit( colour, face, vAt, shade, open, uLeaf.z, 0.0, 0.45 );
  // A leaf with a gloss glints where it happens to lie right for the sun, each one by itself: a crown in the
  // sun glitters here and there. Worked out on the rounded mass it would shine like one polished ball.
  vec3 toEye = normalize( uEye - vAt );
  seen += uSunLight * uLeaf.w * 0.55 * pow( max( dot( own, normalize( uSunWay + toEye ) ), 0.0 ), 22.0 ) * shade * ( 1.0 - snow );
  // A crown is not solid. Where the shadow picture says shade, the sun still arrives through the leaves in
  // between, greener and weaker with every metre of crown it has crossed: the side of a tree away from the
  // sun is lit from within, and its thin edge glows.
  vec3 look = normalize( uEye - vAt );
  float against = 0.45 + 0.55 * max( dot( -look, uSunWay ), 0.0 );
  vec3 handed = uSunLight * vec3( 0.66, 1.0, 0.26 ) * uLeaf.z * ( 0.82 * exp( -vClump.w * 0.5 ) + 0.18 * exp( -vClump.w * 0.12 ) ) * smoothstep( -0.05, 0.25, uSunWay.y );
  seen += colour * handed * ( 1.0 - shade ) * against * ( 0.78 + 0.22 * grain ) * 1.42 * ( 1.0 - snow );
  if ( vInfo.y > 0.5 ) {
    // Petals are thin and pale: they hand the light on white, and a tree in blossom is bright all through.
    float lit = mix( 0.42, 1.0, shade ) * ( 0.45 + 0.55 * max( dot( face, uSunWay ), 0.0 ) );
    seen = colour * ( uSunLight * lit + mix( uGroundLight, uSkyLight, 0.5 + 0.5 * face.y ) * mix( open, 1.0, 0.5 ) * 1.25 + gLamps( vAt, face ) );
  }
  gl_FragColor = vec4( gHaze( seen, vAt ), clamp( cover, 0.0, 1.0 ) );
  ${FINISH}
}`;

// Grasses and flowers: two cards crossed, standing on the ground, bending from the foot.
export const TUFT_VERTEX = `
${PARS}
${WIND}
attribute vec4 aInfo;   // which picture, its own chance, its give, nothing
uniform vec2 uCells;
uniform vec4 uShow;     // how much of each of the four pictures there is at this time of year
varying vec3 vAt;
varying vec3 vFace;
varying vec2 vUv;
varying vec4 vInfo;
void main() {
  vec3 foot = ( instanceMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz;
  vec4 pick = vec4( equal( vec4( aInfo.x ), vec4( 0.0, 1.0, 2.0, 3.0 ) ) );
  float show = dot( pick, uShow );
  vec3 at = ( instanceMatrix * vec4( position * vec3( 1.0, show, 1.0 ) * step( 0.02, show ), 1.0 ) ).xyz;
  float high = position.y * position.y;
  vec3 moved = gSway( foot + uOrigin, 1.0, aInfo.y ) * aInfo.z * high * 1.3;
  moved.xz += sin( uTime * 5.0 + aInfo.y * 50.0 + position.y * 3.0 ) * 0.025 * uWind.z * high * aInfo.z * vec2( uWind.y, uWind.x );
  at += moved;
  vFace = normalize( mat3( instanceMatrix ) * normal );
  vAt = at + uOrigin;
  float cell = aInfo.x;
  vUv = vec2( ( mod( cell, uCells.x ) + uv.x ) / uCells.x, ( uCells.y - 1.0 - floor( cell / uCells.x ) + uv.y ) / uCells.y );
  vInfo = vec4( aInfo.y, show, position.y, aInfo.w );
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( at, 1.0 );
}`;

export const TUFT_FRAGMENT = `
${PARS}
${LIGHT}
uniform sampler2D uMap;
uniform vec4 uLeaf;   // dries to straw (1), nothing, light through it, sheen
uniform vec3 uTint;
varying vec3 vAt;
varying vec3 vFace;
varying vec2 vUv;
varying vec4 vInfo;
void main() {
  if ( uFlip < 0.0 && vAt.y < 0.012 ) discard;
  if ( vInfo.y < 0.02 ) discard;
  vec4 leaf = texture2D( uMap, vUv );
  float cover = ( leaf.a - 0.4 ) / max( fwidth( leaf.a ), 0.0001 ) + 0.5;
  if ( cover < mix( 0.03, 0.5, uCut ) ) discard;
  #ifdef DEPTH_ONLY
  gl_FragColor = vec4( clamp( ( vAt.y - uOrigin.y ) / 16.0, 0.0, 1.0 ), 0.0, 0.0, 1.0 );
  return;
  #endif
  vec3 colour = leaf.rgb * uTint * ( 0.85 + 0.3 * fract( vInfo.x * 13.7 ) );
  colour = mix( colour, vec3( gLum( colour ) ) * vec3( 1.5, 1.22, 0.7 ), uLeaf.x * uYear2.y );
  colour = mix( colour, vec3( 0.82, 0.86, 0.92 ), uYear.z * 0.3 * vInfo.z );
  vec3 face = normalize( mix( normalize( vFace ) * ( gl_FrontFacing ? 1.0 : -1.0 ), vec3( 0.0, 1.0, 0.0 ), 0.6 ) );
  float shade = gShadow( vAt, vec3( 0.0, 1.0, 0.0 ) );
  float open = ( 0.45 + 0.55 * smoothstep( 0.0, 0.7, vInfo.z ) ) * gOpen( vAt );
  vec3 seen = gLit( colour, face, vAt, shade, open, uLeaf.z, uLeaf.w, 0.5 );
  gl_FragColor = vec4( gHaze( seen, vAt ), clamp( cover, 0.0, 1.0 ) );
  ${FINISH}
}`;

// ---------------------------------------------------------------- water

// The pool: still water that mirrors the garden and the sky, ruffled by every gust, ringed where the
// fountains fall, and frozen over in winter. It lies level with the room's floor, so the picture the floor
// mirrors (the room and the garden upside down, drawn with the visitor's own eye) is the water's mirror too.
export const WATER_FRAGMENT = `
${PARS}
${WIND}
${LIGHT}
uniform sampler2D uRipple;
uniform sampler2D uMirror;
uniform vec4 uMirrorIs;   // there is a picture (1), it is the other way up (1), and its size in pixels
uniform vec4 uJets[ 3 ];  // where each fountain falls, and how strongly
uniform vec4 uGlints[ 12 ];  // the lamps that stand along the pool, in the garden's own metres, and how bright each is
uniform vec3 uGlintLight;
varying vec3 vAt;
void main() {
  if ( uFlip < 0.0 ) discard;
  #ifdef DEPTH_ONLY
  discard;
  #endif
  vec2 at = vAt.xz;
  float gust = gGust( at );
  float ruffle = uWind.z * ( 0.2 + 0.8 * gust ) * ( 1.0 - uYear2.z );
  vec2 drift = uWind.xy * uTime;
  vec3 a = texture2D( uRipple, at * 0.31 + drift * 0.045 ).xyz * 2.0 - 1.0;
  vec3 b = texture2D( uRipple, at * 0.83 - drift.yx * 0.03 + 0.4 ).xyz * 2.0 - 1.0;
  vec2 tilt = ( a.xy * 0.7 + b.xy * 0.5 ) * ( 0.05 + 0.5 * ruffle );
  for ( int i = 0; i < 3; i++ ) {
    vec2 from = at - uJets[ i ].xy;
    float far = length( from );
    float ring = sin( far * 11.0 - uTime * 6.5 ) * exp( -far * 0.5 ) / ( 0.6 + far );
    tilt += ( from / max( far, 0.05 ) ) * ring * 0.2 * uJets[ i ].z * ( 1.0 - uYear2.z );
  }
  vec3 face = normalize( vec3( tilt.x, 1.0, tilt.y ) );
  vec3 look = normalize( uEye - vAt );
  float facing = max( dot( face, look ), 0.0 );
  float mirrors = 0.02 + 0.98 * pow( 1.0 - facing, 5.0 );
  vec3 back = reflect( -look, face );
  back.y = abs( back.y );
  vec3 mirrored;
  float far = distance( vAt, uEye );
  if ( uMirrorIs.x > 0.5 ) {
    vec2 on = gl_FragCoord.xy / uMirrorIs.zw + tilt * vec2( 1.0, 0.45 ) * ( 0.9 / ( 1.0 + far * 0.08 ) );
    mirrored = textureLod( uMirror, vec2( on.x, mix( on.y, 1.0 - on.y, uMirrorIs.y ) ), uYear2.z * 4.5 ).rgb;
  } else if ( uOwnPictureAt.w > 0.5 ) {
    // No picture of this frame to mirror: the garden's own picture of itself, which does not move.
    mirrored = gMirrored( vAt, back, 0.8 + uYear2.z * 4.0 );
  } else {
    // Nor that: the sky, and the dark of the hedges low on the far side.
    mirrored = mix( uHaze.rgb * vec3( 0.2, 0.3, 0.16 ), gSky( back ), smoothstep( 0.02, 0.16, back.y ) );
  }
  float shade = gGround( vAt ).x;
  vec3 depth = vec3( 0.012, 0.03, 0.032 ) * ( uSkyLight + uSunLight * 0.5 * shade );
  vec3 seen = mix( depth, mirrored, mirrors );
  // The sun's glitter on every ripple that is tilted just right.
  seen += uSunLight * 7.0 * pow( max( dot( back, uSunWay ), 0.0 ), 420.0 ) * shade * ( 0.3 + ruffle );
  if ( uLampLight.x > 0.0005 ) {
    // The lamps in the pool's walls and under the fountains light the water from within: seen where the
    // surface lets the eye in, hardly at all where it mirrors.
    seen += gLampGround( vAt ).rgb * ( 1.0 - mirrors ) * ( 1.0 - 0.7 * uYear2.z );
    // Each lamp along the pool is mirrored where a ripple is tilted just right for it: over ruffled water
    // that is a long broken streak towards the eye, on still water one point.
    vec3 streaks = vec3( 0.0 );
    for ( int i = 0; i < 12; i++ ) {
      if ( uGlints[ i ].w < 0.001 ) continue;
      vec3 to = uGlints[ i ].xyz + uOrigin - vAt;
      streaks += uGlintLight * uGlints[ i ].w * pow( max( dot( back, to * inversesqrt( dot( to, to ) ) ), 0.0 ), 5000.0 );
    }
    seen += min( streaks, uGlintLight * 0.4 ) * uLampLight.x * mirrors * ( 1.0 - 0.8 * uYear2.z );
  }
  if ( uYear2.z > 0.001 ) {
    // Ice: dull, pale, with snow blown over it in drifts.
    float drifted = smoothstep( 0.35, 0.7, a.z * 0.5 + b.x * 0.9 + 0.5 );
    vec3 ice = mix( vec3( 0.5, 0.6, 0.66 ), vec3( 0.84, 0.88, 0.93 ), drifted );
    vec3 frozen = gLit( ice, normalize( vec3( a.x * 0.08, 1.0, a.y * 0.08 ) ), vAt, shade, 1.0, 0.0, 0.6, 0.2 );
    seen = mix( seen, mix( frozen, mirrored, 0.22 * mirrors * ( 1.0 - drifted ) ), uYear2.z );
  }
  gl_FragColor = vec4( gHaze( seen, vAt ), 1.0 );
  ${FINISH}
}`;

// Polished metal: the sculpture mirrors the sky above it and the garden below it.
export const METAL_FRAGMENT = `
${PARS}
${LIGHT}
uniform vec3 uTint;
uniform vec3 uGroundSeen;
varying vec3 vAt;
varying vec3 vFace;
${SOLID_OPENS}
  vec3 face = normalize( vFace );
  vec3 look = normalize( uEye - vAt );
  vec3 back = reflect( -look, face );
  float shade = gShadow( vAt, face );
  vec3 ground = uGroundSeen * ( uSunLight * uSunWay.y * ( 0.35 + 0.65 * shade ) + uSkyLight );
  vec3 mirrored = mix( ground, gSky( back ), smoothstep( -0.04, 0.06, back.y ) );
  // Polished bronze shows the garden round it: the lawns, the hedges and the trees, bent along its curves.
  if ( uOwnPictureAt.w > 0.5 ) mirrored = mix( mirrored, gMirrored( vAt, back, 1.6 ), 0.85 );
  float edge = pow( 1.0 - max( dot( face, look ), 0.0 ), 5.0 );
  vec3 seen = mirrored * mix( uTint, vec3( 1.0 ), edge );
  seen += uSunLight * uTint * 9.0 * pow( max( dot( back, uSunWay ), 0.0 ), 260.0 ) * shade;
  // The spots at its foot: bronze gives them back as a soft light all over and a glint where it is turned just right.
  vec3 lampWay;
  vec4 lamps = gLampAir( vAt, lampWay );
  seen += ( lamps.rgb + uRoomLight * lamps.a ) * uTint * ( 0.2 + 0.25 * max( dot( face, normalize( lampWay + vec3( 0.0001 ) ) ), 0.0 ) + 2.2 * pow( max( dot( back, normalize( lampWay + vec3( 0.0001 ) ) ), 0.0 ), 18.0 ) );
  seen = mix( seen, vec3( 0.82, 0.86, 0.92 ) * ( uSkyLight + uSunLight * max( dot( face, uSunWay ), 0.0 ) * shade ), uYear.z * smoothstep( 0.55, 0.9, face.y ) );
  gl_FragColor = vec4( gHaze( seen, vAt ), 1.0 );
  ${FINISH}
}`;

// ---------------------------------------------------------------- what falls and what flies

// Petals, leaves and snow: each falls from where it starts, drifts with the wind, turns over as it comes
// down and lies a while where it lands. Nothing is remembered: a flake's place is worked out from the time.
export const FALL_VERTEX = `
${PARS}
${WIND}
attribute vec4 aStart;   // where it starts, and its own chance
attribute vec4 aFall;    // how fast it falls, how long one round takes, how big it is, another chance
uniform vec4 uFalls;     // how many of them there are just now (0 to 1), how far the wind carries them, tumbling, floor
varying vec2 vUv;
varying vec3 vAt;
varying vec4 vInfo;
void main() {
  float lap = aFall.y;
  float t = mod( uTime + aStart.w * lap, lap );
  float down = aFall.x * t;
  vec3 at = aStart.xyz;
  float airborne = min( down, max( at.y - uFalls.w, 0.0 ) );
  float inAir = airborne / max( aFall.x, 0.001 );
  at.y -= airborne;
  vec2 gone = uWind.xy * uWind.z * uFalls.y * inAir;
  gone += vec2( sin( inAir * 1.7 + aStart.w * 30.0 ), cos( inAir * 1.3 + aFall.w * 30.0 ) ) * 0.35 * uFalls.z;
  at.xz += gone;
  float lying = step( at.y, uFalls.w + 0.001 );
  // Each one turns as it falls and lies flat once it is down.
  float spin = ( inAir * ( 2.0 + 3.0 * aFall.w ) + aStart.w * 6.3 ) * uFalls.z;
  vec3 axisA = normalize( vec3( cos( aStart.w * 40.0 ), 0.6, sin( aStart.w * 40.0 ) ) );
  vec3 flatA = vec3( cos( aFall.w * 50.0 ), 0.0, sin( aFall.w * 50.0 ) );
  vec3 flatB = vec3( -flatA.z, 0.0, flatA.x );
  vec3 airA = normalize( cross( axisA, vec3( sin( spin ), cos( spin ), 0.3 ) ) );
  vec3 airB = normalize( cross( axisA, airA ) );
  vec3 sideA = mix( airA, flatA, lying );
  vec3 sideB = mix( airB, flatB, lying );
  #ifdef FACES_EYE
  vec3 toEye = normalize( uEye - ( at + uOrigin ) );
  sideA = normalize( cross( vec3( 0.0, 1.0, 0.0 ), toEye ) );
  sideB = cross( toEye, sideA );
  #endif
  float there = step( aStart.w, uFalls.x ) * ( 1.0 - lying * smoothstep( lap * 0.75, lap * 0.98, t ) );
  at += ( sideA * position.x + sideB * position.y ) * aFall.z * there;
  vAt = at + uOrigin;
  vUv = uv;
  vInfo = vec4( aStart.w, aFall.w, lying, there );
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( at, 1.0 );
}`;

export const FALL_FRAGMENT = `
${PARS}
${LIGHT}
uniform vec3 uTint;
uniform vec3 uTint2;
uniform float uRoundness;   // 1 a soft round flake, 0 a pointed leaf
varying vec2 vUv;
varying vec3 vAt;
varying vec4 vInfo;
void main() {
  if ( uFlip < 0.0 && vAt.y < 0.012 ) discard;
  if ( vInfo.w < 0.5 ) discard;
  vec2 p = vUv * 2.0 - 1.0;
  float shape_ = mix( length( vec2( p.x * 1.7, p.y ) ) + 0.25 * abs( p.x ) * ( 1.0 - p.y ), length( p ), uRoundness );
  float cover = ( 1.0 - shape_ ) / max( fwidth( shape_ ), 0.0001 );
  if ( cover < mix( 0.05, 0.5, uCut ) ) discard;
  #ifdef DEPTH_ONLY
  discard;
  #endif
  vec3 colour = mix( uTint, uTint2, fract( vInfo.x * 7.7 ) ) * ( 0.8 + 0.4 * vInfo.y );
  float shade = gShadow( vAt, vec3( 0.0, 1.0, 0.0 ) );
  vec3 seen = colour * ( uSunLight * ( 0.25 + 0.55 * shade ) + uSkyLight * 0.9 + gLamps( vAt, vec3( 0.0, 1.0, 0.0 ) ) );
  gl_FragColor = vec4( gHaze( seen, vAt ), clamp( cover, 0.0, 1.0 ) );
  ${FINISH}
}`;

// A fountain's water: drops thrown up, each on its own arc, caught by the wind on the way down.
export const SPRAY_VERTEX = `
${PARS}
${WIND}
attribute vec4 aJet;    // the nozzle, and its own chance
attribute vec4 aThrow;  // which way it is thrown, and how long it is in the air
varying vec2 vUv;
varying vec3 vAt;
varying float vAge;
varying float vTone;
void main() {
  float air = aThrow.w;
  float column = step( 1.0, aJet.w );
  float own = fract( aJet.w );
  float t = fract( uTime / air + own ) * air;
  vec3 speed = aThrow.xyz;
  vec3 at = aJet.xyz + speed * t + vec3( 0.0, -4.905 * t * t, 0.0 );
  float gust = uWind.z * ( 0.3 + 0.7 * gGust( ( aJet.xyz + uOrigin ).xz ) );
  at.xz += uWind.xy * gust * t * t * 0.55;
  vec3 going = normalize( speed + vec3( 0.0, -9.81 * t, 0.0 ) + vec3( 0.0001 ) );
  vec3 toEye = normalize( uEye - ( at + uOrigin ) );
  vec3 side = normalize( cross( going, toEye ) );
  // A puff of the column is large and soft and grows as it rises; a drop is small and drawn out along its fall.
  float size = mix( 0.01 + 0.014 * fract( own * 17.0 ), ( 0.03 + 0.04 * fract( own * 17.0 ) ) * ( 0.55 + 1.3 * t / air ), column );
  float gone = step( at.y, 0.0 ) + uYear2.z;
  float drawn = mix( 2.0 + 0.3 * length( speed + vec3( 0.0, -9.81 * t, 0.0 ) ), 1.5, column );
  at += ( side * position.x * size + going * position.y * size * drawn ) * ( 1.0 - min( gone, 1.0 ) );
  vAt = at + uOrigin;
  vUv = uv;
  vAge = t / air + column * 2.0;
  vTone = fract( own * 31.0 );
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( at, 1.0 );
}`;

export const SPRAY_FRAGMENT = `
${PARS}
${LIGHT}
varying vec2 vUv;
varying vec3 vAt;
varying float vAge;
varying float vTone;
${GLOW_OPENS}
  float soft = clamp( 1.0 - dot( p, p ), 0.0, 1.0 );
  float shade = gShadow( vAt, vec3( 0.0, 1.0, 0.0 ) );
  vec3 look = normalize( uEye - vAt );
  // Water in the air is brightest seen against the sun.
  float against = pow( max( dot( -look, uSunWay ), 0.0 ), 4.0 );
  // The column is white with air; a single drop mostly lets the garden through.
  float column = step( 1.5, vAge );
  // Each puff of the column is its own mix of water and air: some white, some nearly clear.
  float froth = mix( 1.0, 0.55 + 0.75 * vTone, column );
  vec3 seen = ( uSunLight * ( mix( 0.1, 0.2, column ) + mix( 0.55, 0.35, column ) * against ) * shade + uSkyLight * mix( 0.25, 0.42, column ) ) * froth;
  // Lit from under the water, a jet is brightest at its foot; every drop throws the light about, whichever way it faces.
  vec3 lampWay;
  vec4 lamps = gLampAir( vAt, lampWay );
  seen += ( lamps.rgb * mix( 1.3, 0.62, column ) + uRoomLight * lamps.a * 0.3 ) * froth;
  float there = soft * soft * mix( 0.5, 0.06 + 0.09 * vTone, column );
  gl_FragColor = vec4( gHaze( seen, vAt ) * there, there );
  ${BARE}
}`;

// A bird, modelled: a body with a head that turns, two wings that fold along its flanks and beat from the
// shoulder with the hand trailing the arm, a tail that fans and cocks, and legs. Where it is, how it holds
// itself and what it does are worked out by the page (`garden-birds.ts`); its feathers are painted here, by where on
// the bird a place lies.
export const BIRD_VERTEX = `
${PARS}
attribute vec4 aPart;   // what it is part of (0 the body, 1 a wing, 2 the tail, 3 a leg, 4 the beak) and three numbers of its own
attribute vec3 aFold;   // where a place on a wing lies when the wing is folded
attribute vec4 aBird;   // where its wings are in their beat, how far they are open, its coat, how far its tail is cocked
attribute vec4 aPose;   // its head turned and nodded, its tail fanned, standing (1) or flying (0)
attribute vec4 aLean;   // its body pitched up and rolled, how low it crouches, how wide its wings beat
varying vec3 vAt;
varying vec3 vFace;
varying vec3 vRest;
varying vec3 vRestFace;
varying vec4 vPart;
varying float vCoat;
vec2 birdTurn( vec2 p, float by ) {
  float c = cos( by );
  float s = sin( by );
  return vec2( p.x * c - p.y * s, p.x * s + p.y * c );
}
// Tipped up about the line across the bird: what lies ahead of the middle rises.
vec3 birdTip( vec3 p, float by ) {
  float c = cos( by );
  float s = sin( by );
  return vec3( p.x, p.y * c + p.z * s, p.z * c - p.y * s );
}
void main() {
  vec3 p = position;
  vec3 n = normal;
  float kind = aPart.x;
  float stand = aPose.w;
  float leg = step( 2.5, kind ) * step( kind, 3.5 );
  if ( kind > 0.5 && kind < 1.5 ) {
    // A wing. Spread, it swings about the shoulder, and beyond the wrist the hand swings further and later:
    // on the way up it trails, and is drawn in a little, as a wing is that lets the air through.
    float side = aPart.y;
    float beat = aBird.x;
    float wide = aLean.w;
    float arm = side * ( wide * sin( beat ) + 0.1 );
    float hand = side * ( wide * ( sin( beat ) + 0.7 * sin( beat - 1.15 ) ) + 0.1 );
    vec2 root = vec2( side * SHOULDER.x, SHOULDER.y );
    vec2 from = p.xy - root;
    float reach = from.x * side;
    float inner = min( reach, WRIST ) * side;
    float outer = ( from.x - inner ) * ( 1.0 - 0.32 * max( cos( beat ), 0.0 ) * min( wide, 1.0 ) );
    bool beyond = reach > WRIST + 0.0001;
    vec2 spread = root + birdTurn( vec2( inner, beyond ? 0.0 : from.y ), arm ) + birdTurn( vec2( outer, beyond ? from.y : 0.0 ), hand );
    vec2 faced = birdTurn( n.xy, beyond ? hand : arm );
    float open = smoothstep( 0.0, 1.0, aBird.y );
    p = mix( aFold, vec3( spread, p.z ), open );
    // Half open it is lifted clear of the body.
    p.y += 0.28 * open * ( 1.0 - open ) * aPart.z;
    n = normalize( mix( vec3( side * 0.92, 0.38, -0.08 ), vec3( faced, n.z ), open ) );
  } else if ( kind > 1.5 && kind < 2.5 ) {
    // The tail: fanned out to brake, cocked up about its root.
    p.x *= 1.0 + aPose.z * TAIL_FAN * aPart.y;
    vec3 from = vec3( p.x, p.y - TAIL.x, p.z - TAIL.y );
    from = birdTip( from, -aBird.w );
    n = birdTip( n, -aBird.w );
    p = vec3( from.x, from.y + TAIL.x, from.z + TAIL.y );
  } else if ( leg < 0.5 && aPart.y > 0.0 ) {
    // The head, and the neck by degrees: it nods, then turns.
    float nod = aPose.y * aPart.y;
    float turn = aPose.x * aPart.y;
    vec3 from = birdTip( p - NECK, nod );
    n = birdTip( n, nod );
    from.xz = vec2( from.x * cos( turn ) + from.z * sin( turn ), from.z * cos( turn ) - from.x * sin( turn ) );
    n.xz = vec2( n.x * cos( turn ) + n.z * sin( turn ), n.z * cos( turn ) - n.x * sin( turn ) );
    p = NECK + from;
  }
  if ( leg > 0.5 ) {
    // In flight the legs are drawn up into the belly; on the ground they bend as it crouches.
    vec3 drawn = HIP + ( p - HIP ) * vec3( 1.0, 0.22, 1.0 ) - vec3( 0.0, 0.0, 0.07 * aPart.z );
    p = mix( drawn, p, stand );
    p.y *= 1.0 - 0.3 * aLean.z * stand;
  }
  // The whole bird tips and banks about its hips; a leg that stands on the ground stays as it is.
  float lean = 1.0 - leg * stand;
  vec3 from = birdTip( p - HIP, aLean.x * lean );
  n = birdTip( n, aLean.x * lean );
  from.xy = birdTurn( from.xy, aLean.y * lean );
  n.xy = birdTurn( n.xy, aLean.y * lean );
  p = HIP + from;
  p.y -= HIP.y * 0.3 * aLean.z * stand * ( 1.0 - leg );
  vec3 at = ( instanceMatrix * vec4( p, 1.0 ) ).xyz;
  vFace = normalize( mat3( instanceMatrix ) * n );
  vAt = at + uOrigin;
  vRest = position;
  vRestFace = normal;
  vPart = aPart;
  vCoat = aBird.z;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( at, 1.0 );
}`;

export const BIRD_FRAGMENT = `
${PARS}
${LIGHT}
varying vec3 vAt;
varying vec3 vFace;
varying vec3 vRest;
varying vec3 vRestFace;
varying vec4 vPart;
varying float vCoat;
${SOLID_OPENS}
  float kind = vPart.x;
  bool isWing = kind > 0.5 && kind < 1.5;
  bool isTail = kind > 1.5 && kind < 2.5;
  bool isLeg = kind > 2.5 && kind < 3.5;
  bool isBeak = kind > 3.5;
  float head = isWing || isTail || isLeg ? 0.0 : vPart.y;
  float z = vRest.z;
  float low = -normalize( vRestFace ).y;   // 1 underneath, -1 on top
  float under = smoothstep( -0.15, 0.45, low );
  float crown = smoothstep( 0.45, 0.75, -low );
  // The eye: a dark bead on the side of the head.
  float toEye = length( vec3( abs( vRest.x ), vRest.y, z ) - EYE );
  float eye = ( 1.0 - smoothstep( 0.015, 0.021, toEye ) ) * step( 0.5, head );
  vec3 back = vec3( 0.25, 0.2, 0.125 );
  vec3 belly = vec3( 0.72, 0.69, 0.62 );
  vec3 wing = vec3( 0.19, 0.15, 0.095 );
  vec3 tail = wing;
  vec3 beak = vec3( 0.07, 0.06, 0.05 );
  vec3 legs = vec3( 0.3, 0.2, 0.14 );
  float sheen = 0.05;
  vec3 mark = vec3( 0.0 );
  float marked = 0.0;
  if ( vCoat < 0.5 ) {
    // A robin: an orange face and breast, climbing over the eye to the forehead.
    float line = mix( 0.25, -0.62, smoothstep( 0.2, 0.3, z ) );
    marked = smoothstep( -0.05, 0.04, z ) * smoothstep( line - 0.15, line + 0.1, low );
    mark = vec3( 0.8, 0.31, 0.06 );
  } else if ( vCoat < 1.5 ) {
    // A blackbird: black all over, an orange bill, a yellow ring about the eye.
    back = vec3( 0.018, 0.018, 0.021 );
    belly = back * 1.15;
    wing = back;
    tail = back;
    beak = vec3( 0.92, 0.5, 0.04 );
    legs = vec3( 0.1, 0.075, 0.06 );
    sheen = 0.2;
    marked = ( smoothstep( 0.021, 0.024, toEye ) - smoothstep( 0.03, 0.034, toEye ) ) * step( 0.5, head );
    mark = vec3( 0.85, 0.6, 0.08 );
  } else if ( vCoat < 2.5 ) {
    // A blue tit: a blue cap, white cheeks with a dark line through the eye, a yellow front, a green back.
    back = vec3( 0.31, 0.4, 0.2 );
    belly = vec3( 0.86, 0.75, 0.17 );
    wing = vec3( 0.14, 0.3, 0.6 );
    tail = vec3( 0.13, 0.27, 0.56 );
    legs = vec3( 0.22, 0.27, 0.34 );
    if ( head > 0.5 ) {
      marked = 1.0;
      mark = vec3( 0.9, 0.9, 0.87 );
      mark = mix( mark, vec3( 0.1, 0.3, 0.72 ), crown );
      mark = mix( mark, vec3( 0.03, 0.05, 0.13 ), 1.0 - smoothstep( 0.009, 0.016, abs( vRest.y - EYE.y ) ) );
      mark = mix( mark, vec3( 0.03, 0.05, 0.13 ), smoothstep( 0.55, 0.8, low ) );
    }
  } else if ( vCoat < 3.5 ) {
    // A house sparrow: a grey crown, chestnut behind the eye, pale cheeks, a black bib, a streaked brown back.
    back = mix( vec3( 0.38, 0.26, 0.14 ), vec3( 0.07, 0.055, 0.045 ), smoothstep( 0.35, 0.8, sin( vRest.x * 95.0 ) ) * ( 1.0 - under ) );
    belly = vec3( 0.62, 0.59, 0.54 );
    wing = vec3( 0.3, 0.2, 0.11 );
    tail = vec3( 0.2, 0.15, 0.1 );
    beak = vec3( 0.14, 0.13, 0.12 );
    legs = vec3( 0.45, 0.32, 0.25 );
    if ( head > 0.5 ) {
      marked = 1.0;
      mark = mix( vec3( 0.72, 0.7, 0.66 ), vec3( 0.36, 0.16, 0.07 ), smoothstep( -0.2, 0.15, -low ) * ( 1.0 - smoothstep( 0.32, 0.36, z ) ) );
      mark = mix( mark, vec3( 0.4, 0.4, 0.41 ), crown );
    }
    float bib = smoothstep( 0.4, 0.65, low ) * smoothstep( 0.1, 0.16, z );
    mark = mix( mark, vec3( 0.03 ), bib );
    marked = max( marked, bib );
  } else {
    // A swallow: blue-black above with a gloss, a red-brown throat and forehead, cream beneath.
    back = vec3( 0.022, 0.035, 0.09 );
    belly = vec3( 0.84, 0.79, 0.69 );
    wing = vec3( 0.028, 0.035, 0.07 );
    tail = wing;
    beak = vec3( 0.03 );
    sheen = 0.32;
    float band = smoothstep( 0.1, 0.14, z ) * under;
    mark = mix( back, vec3( 0.46, 0.13, 0.05 ), smoothstep( 0.2, 0.25, z ) * max( under, smoothstep( 0.36, 0.39, z ) ) );
    marked = max( band, head * smoothstep( 0.36, 0.39, z ) );
  }
  vec3 colour = mix( back, belly, under );
  colour = mix( colour, mark, marked );
  vec3 face = normalize( vFace ) * ( gl_FrontFacing ? 1.0 : -1.0 );
  float rough = 0.55;
  if ( isWing ) {
    // The flight feathers, each a shade apart, lapping one over the next; beneath, a wing is paler.
    float quill = fract( vPart.z * 11.0 + vPart.w * 1.5 );
    colour = wing * ( 0.82 + 0.3 * quill * smoothstep( 0.2, 0.5, vPart.w ) );
    if ( vCoat > 2.5 && vCoat < 3.5 ) colour = mix( colour, vec3( 0.84, 0.82, 0.78 ), ( 1.0 - smoothstep( 0.03, 0.05, abs( vPart.z - 0.2 ) ) ) * ( 1.0 - smoothstep( 0.4, 0.5, vPart.w ) ) );
    if ( vCoat > 1.5 && vCoat < 2.5 ) colour = mix( colour, vec3( 0.88, 0.9, 0.9 ), ( 1.0 - smoothstep( 0.02, 0.035, abs( vPart.z - 0.3 ) ) ) * ( 1.0 - smoothstep( 0.35, 0.45, vPart.w ) ) );
    if ( !gl_FrontFacing ) colour = mix( colour, belly, vCoat > 3.5 ? 0.75 * ( 1.0 - smoothstep( 0.35, 0.5, vPart.w ) ) : 0.4 );
  } else if ( isTail ) {
    colour = tail * ( 0.85 + 0.25 * fract( vPart.z * 2.5 + 0.5 ) );
    if ( !gl_FrontFacing ) colour = mix( colour, belly, 0.25 );
  } else if ( isLeg ) {
    colour = legs;
  } else if ( isBeak ) {
    colour = beak;
    sheen = 0.25;
    rough = 0.3;
  }
  if ( eye > 0.5 ) {
    colour = vec3( 0.012 );
    sheen = 1.4;
    rough = 0.06;
  }
  float shade = gShadow( vAt, face );
  // Less of the sky reaches the underside of a bird that stands close over the ground.
  float open = mix( 0.6, 1.0, smoothstep( -0.9, 0.3, face.y ) );
  vec3 seen = gLit( colour, face, vAt, shade, open, 0.0, sheen, rough );
  gl_FragColor = vec4( gHaze( seen, vAt ), 1.0 );
  ${FINISH}
}`;

// The shadow a bird lays on the ground it stands on or flies low over: soft, and darker just under it. The
// shadow picture is taken once for the whole garden with nothing in it that moves, so a bird brings its own.
export const BLOB_VERTEX = `
${PARS}
attribute vec4 aBlob;   // where on the ground, and how wide
attribute vec2 aDark;   // how dark where the sun is kept off, and how dark close under the bird
varying vec3 vAt;
varying vec2 vUv;
varying vec2 vDark;
void main() {
  // It lies away from the sun, and the longer the lower the sun stands.
  vec2 away = -uSunWay.xz / max( length( uSunWay.xz ), 0.001 );
  float long_ = clamp( 0.8 / max( uSunWay.y, 0.2 ), 1.0, 2.6 );
  vec2 laid = away * ( position.x + 0.5 * aDark.y ) * long_ + vec2( -away.y, away.x ) * position.z;
  vec3 at = aBlob.xyz + vec3( laid.x, 0.0, laid.y ) * aBlob.w;
  vAt = at + uOrigin;
  vUv = uv;
  vDark = aDark;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( at, 1.0 );
}`;

export const BLOB_FRAGMENT = `
${PARS}
${LIGHT}
varying vec3 vAt;
varying vec2 vUv;
varying vec2 vDark;
void main() {
  if ( uFlip < 0.0 ) discard;
  #ifdef DEPTH_ONLY
  discard;
  #endif
  vec2 p = vUv * 2.0 - 1.0;
  float far = dot( p, p );
  float soft = 1.0 - smoothstep( 0.08, 0.8, far );
  // Under its feet, at the near end of that shadow, the ground is darker still.
  vec2 feet = p + vec2( 0.5 * step( 0.5, vDark.y ), 0.0 );
  float close = exp( -dot( feet, feet ) * 14.0 );
  // Only the sun's own light is kept off: under a tree, or with the sun gone, a bird has no shadow to speak of.
  float sun = gLum( uSunLight ) * max( uSunWay.y, 0.0 );
  float share = sun / ( sun + gLum( uSkyLight ) + 0.0001 );
  float dark = soft * vDark.x * gGround( vAt ).x * share * 0.6 + close * vDark.y * 0.14;
  gl_FragColor = vec4( vec3( 1.0 - clamp( dark, 0.0, 0.8 ) ), 1.0 );
}`;

// A butterfly: two wings that beat about a body too small to see. It wanders about the flowers it lives by:
// a slow loop, quick darts within it, bobbing as it goes. Its place is worked out from the time alone.
export const FLUTTER_VERTEX = `
${PARS}
attribute vec4 aHome;   // the flowers it lives by, and its own chance
attribute vec3 aWings;  // its colour
uniform vec4 uFlutter;  // how many of them there are just now (0 to 1), and how wide one is
varying vec3 vAt;
varying vec2 vUv;
varying vec3 vWings;
varying float vThere;
vec3 flutterAt( float t, float c ) {
  return vec3( sin( t * 0.37 ) * 1.5 + sin( t * 1.3 + c * 9.0 ) * 0.4, 0.25 * sin( t * 0.9 + c * 5.0 ) + 0.1 * sin( t * 5.0 ), cos( t * 0.29 + c * 4.0 ) * 1.5 + cos( t * 1.1 ) * 0.4 );
}
void main() {
  float c = aHome.w;
  float t = uTime * ( 0.5 + 0.4 * c ) + c * 100.0;
  vec3 at = aHome.xyz + flutterAt( t, c );
  vec3 ahead = flutterAt( t + 0.06, c ) - flutterAt( t, c );
  vec3 going = normalize( vec3( ahead.x, 0.0, ahead.z ) + vec3( 0.0001, 0.0, 0.0 ) );
  vec3 side = vec3( -going.z, 0.0, going.x );
  // The wings go up over its back and down flat again, some ten times a second.
  float beat = 0.12 + 1.15 * abs( sin( uTime * ( 9.0 + 4.0 * c ) + c * 30.0 ) );
  vThere = step( c, uFlutter.x );
  at += ( side * position.x * cos( beat ) + vec3( 0.0, abs( position.x ) * sin( beat ), 0.0 ) + going * position.y * 0.8 ) * uFlutter.y * vThere;
  vAt = at + uOrigin;
  vUv = uv;
  vWings = aWings;
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4( at, 1.0 );
}`;

export const FLUTTER_FRAGMENT = `
${PARS}
${LIGHT}
varying vec3 vAt;
varying vec2 vUv;
varying vec3 vWings;
varying float vThere;
void main() {
  if ( uFlip < 0.0 && vAt.y < 0.012 ) discard;
  if ( vThere < 0.5 ) discard;
  #ifdef DEPTH_ONLY
  discard;
  #endif
  // Each wing is a rounded lobe, wider at its tip, with a dark edge.
  vec2 p = vec2( abs( vUv.x - 0.5 ) * 2.0, vUv.y * 2.0 - 1.0 );
  float lobe = length( vec2( ( p.x - 0.52 ) / 0.5, p.y / mix( 0.45, 0.95, p.x ) ) );
  float cover = ( 1.0 - lobe ) / max( fwidth( lobe ), 0.0001 );
  if ( cover < mix( 0.05, 0.5, uCut ) ) discard;
  vec3 colour = mix( vWings, vWings * 0.18, smoothstep( 0.62, 0.95, lobe ) );
  float shade = gShadow( vAt, vec3( 0.0, 1.0, 0.0 ) );
  vec3 seen = colour * ( uSunLight * ( 0.3 + 0.55 * shade ) + uSkyLight * 0.9 );
  gl_FragColor = vec4( gHaze( seen, vAt ), clamp( cover, 0.0, 1.0 ) );
  ${FINISH}
}`;

// Something that glows: a lamp's lens, a firefly.
export const GLOW_VERTEX = `
${PARS}
attribute vec4 aGlow;   // where it is, and its own chance
uniform vec4 uGlowIs;   // its size, whether it wanders (1), how bright, nothing
${GLOW_HANDS}
void main() {
  vec3 at = aGlow.xyz;
  float c = aGlow.w;
  if ( uGlowIs.y > 0.5 ) {
    at += vec3( sin( uTime * 0.31 + c * 40.0 ) * 1.6 + sin( uTime * 0.9 + c * 9.0 ) * 0.3, sin( uTime * 0.43 + c * 70.0 ) * 0.35, cos( uTime * 0.27 + c * 55.0 ) * 1.6 + cos( uTime * 0.8 + c * 5.0 ) * 0.3 );
  }
  vBright = uGlowIs.y > 0.5 ? pow( max( sin( uTime * ( 1.3 + c ) + c * 90.0 ), 0.0 ), 6.0 ) : 1.0;
  vec3 toEye = normalize( uEye - ( at + uOrigin ) );
  vec3 side = normalize( cross( vec3( 0.0, 1.0, 0.0 ), toEye ) );
  vec3 upward = cross( toEye, side );
  at += ( side * position.x + upward * position.y ) * uGlowIs.x;
${GLOW_STANDS}`;

export const GLOW_FRAGMENT = `
${PARS}
uniform vec3 uTint;
uniform vec4 uGlowIs;
${GLOW_HANDS}
${GLOW_OPENS}
  float far = dot( p, p );
  float glow = exp( -far * 7.0 ) + 0.25 * exp( -far * 1.6 );
  float there = glow * vBright * uGlowIs.z * ( 1.0 - smoothstep( 0.7, 1.0, far ) );
  gl_FragColor = vec4( uTint * there, 0.0 );
  ${BARE}
}`;

// ---------------------------------------------------------------- the pictures of the sun's light

export const BAKE_VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4( position.xy, 0.0, 1.0 );
}`;

// The sun's light on a flat stretch (the ground, or the glass of the window wall), worked out once for each
// state of the garden: for every place on it, how much of the sun's disc is in sight (red). The sun is a
// disc half a degree wide, so a shadow thrown from far off (a crown ten metres up) has an edge a hand wide
// and one thrown from close by (a planter at its own foot) a sharp one: how far off the thrower stands is
// read from how high it stands, and the disc is asked about that widely, many times. Beside it: how far the
// shadow there gives to the wind (green), and for the ground how much of the sky the place sees (blue).
export const BAKE_FRAGMENT = `
${PARS}
uniform sampler2DShadow uShade;
uniform mat4 uShadeAt;
uniform vec2 uShadeSize;
uniform vec2 uShadeScale;   // a metre in the shadow picture's own measure, across and up
uniform sampler2D uSunSeen;
uniform sampler2D uRoof;
uniform vec4 uRoofAt;
uniform float uRoofIs;
uniform vec3 uFrom;         // the stretch: a corner, and its two sides
uniform vec3 uAcross;
uniform vec3 uUp;
uniform vec2 uTaps;         // how many times the sun's disc is asked, and whether the sky is asked about too
varying vec2 vUv;
void main() {
  vec3 p = uFrom + uAcross * vUv.x + uUp * vUv.y;
  float open = 1.0;
  if ( uTaps.y > 0.5 && uRoofIs > 0.5 ) {
    // As gOpen has it: whatever stands higher than this place within half a metre, within two, within five.
    vec2 from = ( p.xz - uRoofAt.xy ) / uRoofAt.zw;
    vec2 inside = min( from, 1.0 - from );
    float there = smoothstep( 0.0, 0.04, min( inside.x, inside.y ) );
    float here = p.y - uOrigin.y;
    float a = textureLod( uRoof, from, 2.0 ).r * 16.0 - here;
    float b = textureLod( uRoof, from, 4.0 ).r * 16.0 - here;
    float c = textureLod( uRoof, from, 5.6 ).r * 16.0 - here;
    open = 1.0 - 0.72 * ( 0.3 * clamp( a / 0.45, 0.0, 1.0 ) + 0.38 * clamp( b / 1.3, 0.0, 1.0 ) + 0.32 * clamp( c / 2.6, 0.0, 1.0 ) ) * there;
  }
  vec4 lit = uShadeAt * vec4( p + uSunWay * 0.03, 1.0 );
  vec3 at = lit.xyz * 0.5 + 0.5;
  if ( uShadeSize.y < 0.5 || at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0 || at.z > 1.0 ) {
    gl_FragColor = vec4( 1.0, 0.0, open, 1.0 );
    return;
  }
  // How the stretch's own depth runs across the shadow picture: it is not to shade itself where the disc is
  // asked about off to one side.
  vec3 a = ( uShadeAt * vec4( normalize( uAcross ), 0.0 ) ).xyz * 0.5;
  vec3 b = ( uShadeAt * vec4( normalize( uUp ), 0.0 ) ).xyz * 0.5;
  float det = a.x * b.y - a.y * b.x;
  vec2 slope = abs( det ) > 1.0e-9 ? vec2( a.z * b.y - b.z * a.y, b.z * a.x - a.z * b.x ) / det : vec2( 0.0 );
  // What stands between here and the sun, and how high: asked about in a ring as well, for a soft edge
  // reaches out past the thing that throws it.
  float top = textureLod( uSunSeen, at.xy, 0.0 ).r;
  for ( int i = 0; i < 8; i++ ) {
    float turn = float( i ) * 0.7853982;
    top = max( top, textureLod( uSunSeen, at.xy + vec2( cos( turn ), sin( turn ) ) * 0.28 * uShadeScale, 1.0 ).r );
  }
  float far = max( top * 16.0 - ( p.y - uOrigin.y ), 0.0 ) / max( uSunWay.y, 0.12 );
  float wide = clamp( far * 0.0105, 0.011, 0.3 );
  float sum = 0.0;
  for ( int i = 0; i < 64; i++ ) {
    if ( float( i ) >= uTaps.x ) break;
    float r = sqrt( ( float( i ) + 0.5 ) / uTaps.x );
    float turn = float( i ) * 2.3999632;
    vec2 off = vec2( cos( turn ), sin( turn ) ) * r * wide * uShadeScale;
    sum += texture( uShade, vec3( at.xy + off, at.z + clamp( dot( slope, off ), -0.02, 0.02 ) - 0.0005 ) );
  }
  float give = min( max( textureLod( uSunSeen, at.xy, 1.0 ).g, textureLod( uSunSeen, at.xy, 3.0 ).g * 1.5 ), 1.0 );
  gl_FragColor = vec4( sum / uTaps.x, give, open, 1.0 );
}`;

// ---------------------------------------------------------------- the garden's lamps

// A lamp's lens: frosted glass by day, and once it is on far brighter than anything it lights.
export const LENS_FRAGMENT = `
${PARS}
${LIGHT}
uniform vec3 uTint;
varying vec3 vAt;
varying vec3 vFace;
${SOLID_OPENS}
  vec3 face = normalize( vFace );
  vec3 seen = gLit( vec3( 0.5, 0.5, 0.48 ), face, vAt, gShadow( vAt, face ), 1.0, 0.0, 0.3, 0.3 );
  seen += uTint * uLampLight.x;
  gl_FragColor = vec4( gHaze( seen, vAt ), 1.0 );
  ${FINISH}
}`;

// What an eye, or a camera's lens, draws round a lamp it looks at: a point too bright to have a colour, and
// a faint glow about it that falls away fast. It is small: a lamp that looks like a ball of light is a lamp
// in fog.
export const HALO_VERTEX = `
${PARS}
attribute vec4 aGlow;    // where the lamp's lens is, and how wide its glow is drawn
attribute vec4 aShine;   // how bright it is, and whether it is a lens set in the ground (1), seen from above only
${GLOW_HANDS}
void main() {
  vec3 at = aGlow.xyz;
  vec3 toEye = uEye - ( at + uOrigin );
  toEye /= max( length( toEye ), 0.0001 );
  vec3 side = normalize( cross( vec3( 0.0, 1.0, 0.0 ), toEye ) );
  vec3 upward = cross( toEye, side );
  // Of a lens set in the ground, looked at from the side, there is only a glint.
  vBright = aShine.x * mix( 1.0, pow( max( toEye.y, 0.0 ), 0.7 ), aShine.y );
  // Drawn a hand's width towards the eye: clear of the lamp's own post.
  at += toEye * 0.09 + ( side * position.x + upward * position.y ) * aGlow.w;
${GLOW_STANDS}`;

export const HALO_FRAGMENT = `
${PARS}
uniform vec3 uTint;
uniform vec3 uLampLight;
${GLOW_HANDS}
${GLOW_OPENS}
  float far = dot( p, p );
  // The lens itself: a few centimetres. Never drawn smaller than a dot and a half of the screen, or it would
  // flicker as the eye moves; where it is drawn wider it is as much fainter.
  float core = 0.07;
  float wide = max( core, fwidth( p.x ) * 1.5 );
  float hot = exp( -far / ( wide * wide ) ) * ( core * core ) / ( wide * wide ) * 5.0;
  float halo = 0.07 / ( 1.0 + far * 90.0 ) + 0.012 / ( 1.0 + far * 9.0 );
  float there = ( hot + halo ) * vBright * uLampLight.x * ( 1.0 - smoothstep( 0.5, 1.0, far ) );
  gl_FragColor = vec4( uTint * there, 0.0 );
  ${BARE}
}`;

// The lamps' light, worked out once for a flat stretch of the garden: its ground, or one level of the air
// over it. Every lamp is asked about every place within its reach: how its light is thrown (a path light
// out and down from under its cap, a spot in a cone), how it thins with distance, what of its own tree's
// crown it has to cross, and whether a hedge, a planter or a clipped ball stands in the way. The room's own
// light comes out through the whole window wall and is asked about at sixty-four places on the glass.
// Written down as roots (see gLampAir), so that the dim end of a pool of light keeps its steps fine.
export const LAMP_FRAGMENT = `
uniform sampler2D uLampData;   // four fours of numbers to a lamp: where it is, and its kind (0 a path light, 1 a spot); where it points, and how far it reaches; its colour times its strength, and the cosine of its beam's edge; its own tree's crown (middle and radius)
uniform sampler2D uBlockData;  // two to whatever stands in a lamp's light: a box's low corner (kind 0) or a ball's middle (kind 1), then the box's high corner or the ball's radius
uniform vec3 uCounts;          // how many lamps; how many things stand in their light; how many of those stand before the house (they come first)
uniform vec3 uFrom;            // the stretch: a corner and its two sides, in the garden's own metres
uniform vec3 uAcross;
uniform vec3 uUp;
uniform float uWhat;           // 0: the ground; 1: the air; 2: where the air's light comes from
uniform vec4 uGlassIs;         // the window wall: how long, how high
uniform vec4 uPoolIs;          // the pool: from, to, half its width, and how many lamps in each long wall
uniform vec4 uJetAt[ 3 ];      // the fountains: where (x, z), and how strong
varying vec2 vUv;
// How much of the way from a place to a light is clear. The spread is how wide the light is (a patch of the
// window wall; nothing for a lamp): a wide light is hidden by degrees.
float lClear( vec3 p, vec3 light, int blocks, float spread ) {
  vec3 to = light - p;
  float far = length( to );
  vec3 way = to / max( far, 0.0001 );
  vec3 safe = mix( vec3( -1.0 ), vec3( 1.0 ), step( 0.0, way ) ) * max( abs( way ), vec3( 0.00001 ) );
  float clear = 1.0;
  for ( int j = 0; j < 96; j++ ) {
    if ( j >= blocks ) break;
    vec4 a = texelFetch( uBlockData, ivec2( 0, j ), 0 );
    vec4 b = texelFetch( uBlockData, ivec2( 1, j ), 0 );
    if ( a.w < 0.5 ) {
      // A box. A place inside one is lit as its face would be.
      if ( all( greaterThan( p, a.xyz ) ) && all( lessThan( p, b.xyz ) ) ) continue;
      if ( spread > 0.0 ) {
        vec3 middle = ( a.xyz + b.xyz ) * 0.5;
        float t = clamp( dot( middle - p, way ), 0.0, far );
        vec3 q = abs( p + way * t - middle ) - ( b.xyz - a.xyz ) * 0.5;
        float out_ = length( max( q, vec3( 0.0 ) ) ) + min( max( q.x, max( q.y, q.z ) ), 0.0 );
        float soft = 0.02 + 0.5 * spread * t / max( far, 0.001 );
        clear *= smoothstep( -soft, soft, out_ );
      } else {
        vec3 t0 = ( a.xyz - p ) / safe;
        vec3 t1 = ( b.xyz - p ) / safe;
        vec3 lo = min( t0, t1 );
        vec3 hi = max( t0, t1 );
        float enters = max( max( lo.x, lo.y ), lo.z );
        float leaves = min( min( hi.x, hi.y ), hi.z );
        if ( leaves > max( enters, 0.03 ) && enters < far - 0.03 ) return 0.0;
      }
    } else {
      // A clipped ball of leaf: its edge lets a little through.
      vec3 c = a.xyz - p;
      float r = b.x;
      if ( dot( c, c ) < r * r ) continue;
      float t = clamp( dot( c, way ), 0.0, far );
      float soft = 0.5 * spread * t / max( far, 0.001 );
      clear *= smoothstep( r * 0.84 - soft, r * 1.06 + soft, length( c - way * t ) );
    }
    if ( clear < 0.002 ) return 0.0;
  }
  return clear;
}
void main() {
  vec3 p = uFrom + uAcross * vUv.x + uUp * vUv.y;
  bool ground = uWhat < 0.5;
  if ( ground && p.x > uPoolIs.x && p.x < uPoolIs.y && abs( p.z ) < uPoolIs.z ) {
    // Under the pool's water: the glow of the lamps in its two long walls, each a soft fan that widens and
    // fades towards the middle, and of the lamps under the fountains.
    vec3 glow = vec3( 0.0 );
    for ( int k = 0; k < 8; k++ ) {
      if ( float( k ) >= uPoolIs.w ) break;
      float along = p.x - mix( uPoolIs.x, uPoolIs.y, ( float( k ) + 0.5 ) / uPoolIs.w );
      for ( int s = 0; s < 2; s++ ) {
        float in_ = s == 0 ? uPoolIs.z - p.z : uPoolIs.z + p.z;
        float wide = 0.3 + 0.55 * in_;
        glow += vec3( 0.5, 0.8, 0.8 ) * 0.34 * exp( -in_ * 1.5 - along * along / ( wide * wide * 1.6 ) );
      }
    }
    for ( int k = 0; k < 3; k++ ) {
      vec2 d = p.xz - uJetAt[ k ].xy;
      glow += vec3( 0.75, 0.92, 1.0 ) * uJetAt[ k ].z * ( 1.2 * exp( -dot( d, d ) / 0.14 ) + 0.12 * exp( -dot( d, d ) / 1.1 ) );
    }
    gl_FragColor = vec4( sqrt( min( glow / 8.0, vec3( 1.0 ) ) ), 0.0 );
    return;
  }
  vec3 sum = vec3( 0.0 );
  vec3 from = vec3( 0.0 );
  float weight = 0.0;
  int lamps = int( uCounts.x );
  for ( int i = 0; i < 64; i++ ) {
    if ( i >= lamps ) break;
    vec4 a = texelFetch( uLampData, ivec2( 0, i ), 0 );
    vec4 b = texelFetch( uLampData, ivec2( 1, i ), 0 );
    vec3 to = a.xyz - p;
    float far2 = dot( to, to );
    if ( far2 > b.w * b.w ) continue;
    vec4 c = texelFetch( uLampData, ivec2( 2, i ), 0 );
    float far = sqrt( far2 );
    vec3 l = to / max( far, 0.0001 );
    float along = dot( -l, b.xyz );
    float gives;
    if ( a.w < 0.5 ) {
      // A path light: a band of lens under a cap. It throws most of its light out sideways and down, less
      // straight down its own post, and next to none upward.
      gives = ( 0.25 + 0.75 * smoothstep( 0.0, 0.75, 1.0 - along * along ) ) * ( 0.03 + 0.97 * smoothstep( -0.2, 0.12, along ) ) / max( far2, 0.06 );
    } else {
      gives = smoothstep( c.w, mix( c.w, 1.0, 0.5 ), along ) / max( far2, 4.0 );
    }
    gives *= smoothstep( b.w, b.w * 0.6, far );
    if ( ground ) {
      gives *= max( l.y, 0.0 );
      // Round a lens set in the ground, the grass and the gravel at its rim catch a little.
      if ( a.w > 0.5 ) gives += 0.04 * exp( -far2 / 0.07 );
    }
    if ( gives < 0.0003 ) continue;
    vec4 d = texelFetch( uLampData, ivec2( 3, i ), 0 );
    if ( d.w > 0.0 ) {
      // A lamp under a tree lights the underside of its crown; what goes on up through the leaves is less
      // with every metre of crown.
      vec3 out_ = a.xyz - d.xyz;
      float half_ = dot( out_, -l );
      float disc = half_ * half_ - dot( out_, out_ ) + d.w * d.w;
      if ( disc > 0.0 ) {
        float root = sqrt( disc );
        gives *= exp( -0.2 * max( min( -half_ + root, far ) - max( -half_ - root, 0.0 ), 0.0 ) );
      }
    }
    if ( a.w < 0.5 ) gives *= lClear( p, a.xyz, int( uCounts.y ), 0.0 );
    vec3 light = c.rgb * gives;
    sum += light;
    float lum = dot( light, vec3( 0.2126, 0.7152, 0.0722 ) );
    from += l * lum;
    weight += lum;
  }
  if ( uWhat > 1.5 ) {
    gl_FragColor = vec4( 0.5 + 0.5 * from / max( weight, 0.00001 ), 1.0 );
    return;
  }
  // The room's own light: the window wall as one wide lamp. What a place gets of it is how much of all it
  // sees is window: a third a metre out on the terrace, a tenth at five metres.
  float room = 0.0;
  if ( p.x > 0.02 && p.x < 26.0 ) {
    for ( int i = 0; i < 16; i++ ) {
      for ( int j = 0; j < 4; j++ ) {
        vec3 w = vec3( 0.0, ( float( j ) + 0.5 ) / 4.0 * uGlassIs.y, ( ( float( i ) + 0.5 ) / 16.0 - 0.5 ) * uGlassIs.x );
        vec3 toGlass = w - p;
        float far2 = max( dot( toGlass, toGlass ), 0.05 );
        vec3 l = toGlass * inversesqrt( far2 );
        float gives = max( -l.x, 0.0 ) / ( 3.14159265 * far2 );
        if ( ground ) gives *= max( l.y, 0.0 );
        if ( gives < 0.00002 ) continue;
        room += gives * lClear( p, w, int( uCounts.z ), 0.9 );
      }
    }
    room *= uGlassIs.x * uGlassIs.y / 64.0;
  }
  gl_FragColor = vec4( sqrt( min( sum / 8.0, vec3( 1.0 ) ) ), sqrt( min( room, 1.0 ) ) );
}`;
