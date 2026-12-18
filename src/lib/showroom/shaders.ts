// The room's shaders: the GLSL each surface is drawn with, as strings three.js compiles. The uniforms they name are filled by the
// room (`room.ts`); nothing here runs in JavaScript.

import { RAIL_OFFSET, RAIL_WIDE } from "./options";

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
uniform vec2 uRooms;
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
  return uSeenWall + uSeenWash * seenWash( down ) + uSeenLine * seenLine( down, blur );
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
} else {
  float lampCove = 0.4 * exp( -lampEdge / 0.09 ) + 0.62 * lampFall( lampEdge, 0.3 ) + 0.1 * exp( -lampEdge / 1.2 );
  float lampRough = 1.0 + 0.7 * ceilRelief.r * exp( -lampEdge / 0.5 );
  reflectedLight.indirectDiffuse += lampOn( diffuseColor.rgb ) * uStrip * lampCove * lampRough;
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
totalEmissiveRadiance += uStripLine * ( lampLine( lampNear - 0.014, 0.028 ) + lampHalo( lampNear ) );`,
  // The floor: the daylight that pools under the skylights from the blue of its shading picture, and what
  // the strips under the benches and along the foot of the passage throw on it from the green.
  floor: `
vec3 lampFloor = texture2D( aoMap, vAoMapUv ).rgb;
reflectedLight.indirectDiffuse *= 1.0 + uDay * ( lampFloor.b * 2.0 - 1.0 );
reflectedLight.indirectDiffuse += ( diffuseColor.rgb * 0.94 + 0.06 ) * uStrip * lampFloor.g * lampFloor.g;`,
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
uniform vec3 uSkyClear;
uniform vec3 uSkyCloud;
uniform vec3 uSkyLow;
uniform vec3 uSeenWell;
uniform float uWellDeep;
uniform sampler2D uDetail;
${ROOM_SEEN}
varying vec3 vAt;
void main() {
  // Under the floor (in the floor's mirror picture) the glass lies upside down: it is turned back first.
  float side = vAt.y < 0.0 ? -1.0 : 1.0;
  vec3 at = vec3( vAt.x, vAt.y * side, vAt.z );
  vec3 look = normalize( at - vec3( cameraPosition.x, cameraPosition.y * side, cameraPosition.z ) );
  float up = max( look.y, 0.03 );
  vec2 over = look.xz / ( up + 0.3 );
  float cloud = texture2D( uDetail, over * 0.33 + vec2( 0.37, 0.61 ) ).b + 0.35 * texture2D( uDetail, over * 1.3 + vec2( 0.11, 0.83 ) ).b - 0.675;
  vec3 sky = mix( uSkyClear, uSkyCloud, smoothstep( -0.1, 0.16, cloud ) ) + uSkyLow * pow( 1.0 - up, 3.0 );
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
// picture from the place the picture was taken, so things are mirrored where they really are.
export const LACQUER_FRAGMENT = `
uniform samplerCube uPicture;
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
vec3 seen(vec3 at) {
  return textureLod(uPicture, at - uTakenAt, 0.6).rgb;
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
        colour += share * seen(at + way * max(0.0, min(further.x, min(further.y, further.z))));
        break;
      }
      if (reach.y <= reach.x && way.y < 0.0) {
        colour += share * seen(at);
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
