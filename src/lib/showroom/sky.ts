// The sky over the room and the garden: where its clouds stand, told the same to whoever asks. The roof glass
// draws them, the garden lays their shadows on its lawn, and the sun through any glass is dimmed by them, so a
// cloud seen crossing the sun is the cloud that takes the light off the floor.

import { CLOUD_HIGH } from "./options";

/** How far a heaped cloud's top stands over its flat base at its middle, in metres. */
export const HEAP_TALL = 170;

// How thick the heaped clouds stand over a place `q` (a hundred metres or so to the unit, already carried on by
// the wind) at the moment `t`, in seconds: under 0.5 the sky is open there. The first two waves are the heaps
// themselves. The other three are slower and wider and go by the clock as well as by the place: where they
// rise a heap grows and runs into its neighbours, where they fall it thins and is gone, so no two minutes of
// sky are the same and no part of it is as full as the next.
export function cloudForm(qx: number, qy: number, t: number) {
  let n = 0.5 + 0.27 * Math.sin(qx * 1.7 + 1.3 * Math.sin(qy * 1.3 + 0.5)) + 0.23 * Math.sin(qy * 2.3 - qx * 0.9 + 2.0 + 0.8 * Math.sin(qx * 0.7));
  n += 0.17 * Math.sin(qx * 0.43 + t * 0.019 + 0.9 * Math.sin(qy * 0.31 + t * 0.008));
  n += 0.15 * Math.sin(qy * 0.57 - qx * 0.27 - t * 0.025 + 4.0 + 1.4 * Math.sin(qx * 0.19 - t * 0.01));
  n += 0.13 * Math.sin(qx * 1.07 + qy * 0.83 + t * 0.032 + 1.7 * Math.sin(qy * 0.61 - t * 0.014));
  return n;
}
/** How much of the sun gets past the clouds over a place: all of it under open sky, less by `amount` under a cloud's middle. */
export function cloudPass(qx: number, qy: number, t: number, amount: number) {
  const over = Math.min(1, Math.max(0, (cloudForm(qx, qy, t) - 0.56) / 0.35));
  return 1 - amount * over * over * (3 - 2 * over);
}
// The same in a shader, word for word.
export const CLOUD_FORM = `
float cloudForm( vec2 q, float t ) {
  float n = 0.5 + 0.27 * sin( q.x * 1.7 + 1.3 * sin( q.y * 1.3 + 0.5 ) ) + 0.23 * sin( q.y * 2.3 - q.x * 0.9 + 2.0 + 0.8 * sin( q.x * 0.7 ) );
  n += 0.17 * sin( q.x * 0.43 + t * 0.019 + 0.9 * sin( q.y * 0.31 + t * 0.008 ) );
  n += 0.15 * sin( q.y * 0.57 - q.x * 0.27 - t * 0.025 + 4.0 + 1.4 * sin( q.x * 0.19 - t * 0.01 ) );
  n += 0.13 * sin( q.x * 1.07 + q.y * 0.83 + t * 0.032 + 1.7 * sin( q.y * 0.61 - t * 0.014 ) );
  return n;
}
float cloudPass( vec2 q, float t, float amount ) {
  return 1.0 - amount * smoothstep( 0.56, 0.91, cloudForm( q, t ) );
}`;

// The sky as a skylight shows it: three decks of cloud, one over the other. Lowest the heaped clouds, grey and
// flat underneath, white where the sun is on their sides; over them a field of small high clouds in rows, which
// comes and goes; highest a veil of ice combed out along the wind. Each drifts at its own height, so they pass
// one another, and each grows and thins by the clock.
//
// What is asked of whoever includes this: `uRoofCloud` (how much of the sky the clouds take, the clock, the
// wind's two ways), `uRoofSunWay`, the colours `uCloudLit`, `uCloudDark`, `uSkyRim` and `uSunGlow`.
export const SKY_CLOUDS = `
float skyChance( vec2 p ) {
  return fract( sin( dot( mod( p, 251.0 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
}
float skyNoise( vec2 p ) {
  vec2 cell = floor( p );
  vec2 f = fract( p );
  vec2 u = f * f * ( 3.0 - 2.0 * f );
  return mix( mix( skyChance( cell ), skyChance( cell + vec2( 1.0, 0.0 ) ), u.x ), mix( skyChance( cell + vec2( 0.0, 1.0 ) ), skyChance( cell + vec2( 1.0, 1.0 ) ), u.x ), u.y );
}
// The same shapes changing where they stand: one pattern gives way to the next as the moment t goes from one
// whole number to the next.
float skyTurning( vec2 p, float t ) {
  float now = floor( t );
  float on = fract( t );
  return mix( skyNoise( p + now * vec2( 37.13, 17.71 ) ), skyNoise( p + ( now + 1.0 ) * vec2( 37.13, 17.71 ) ), on * on * ( 3.0 - 2.0 * on ) );
}
${CLOUD_FORM}
// How thick the heaped clouds are over a place: their big shapes (cloudForm: they are what dims the sun) and
// so many sizes of smaller ones (most), each drifting a little on its own. A shape smaller than a pixel is left out:
// it would only glitter.
float skyLumps( vec2 q, float pixel, int most ) {
  float thick = 0.0;
  vec2 p = q * 0.9;
  float share = 0.5;
  float fine = 0.9;
  for ( int i = 0; i < most; i ++ ) {
    if ( pixel * fine > 0.7 ) break;
    thick += 1.25 * share * ( skyNoise( p + uRoofCloud.y * vec2( 0.006, -0.004 ) * float( i + 1 ) ) - 0.5 ) * ( 1.0 - smoothstep( 0.25, 0.7, pixel * fine ) );
    p = mat2( 0.8, 0.6, -0.6, 0.8 ) * p * 2.03 + 7.3;
    fine *= 2.03;
    share *= 0.5;
  }
  return thick;
}
float skyHeap( vec2 q, float pixel, int most ) {
  return cloudForm( q, uRoofCloud.y ) + skyLumps( q, pixel, most ) + ( uRoofCloud.x - 0.42 ) * 0.7;
}
// What a cloud's edge is made of, four sizes of it, each half the last and each drifting a little on its own:
// round heads with creases between them (x), as a cloud has while it grows, and the rags the air pulls out of
// one that is going (y). Both lie between -0.5 and 0.5.
vec2 skyEdge( vec2 q, float pixel ) {
  vec2 p = mat2( 0.28, 0.96, -0.96, 0.28 ) * q * 3.3 + 21.9;
  float share = 0.5;
  float fine = 3.3;
  vec2 sum = vec2( 0.0 );
  for ( int i = 0; i < 4; i ++ ) {
    if ( pixel * fine > 0.7 ) break;
    float n = skyNoise( p + uRoofCloud.y * vec2( 0.011, -0.007 ) * float( i + 1 ) );
    float seen = share * ( 1.0 - smoothstep( 0.25, 0.7, pixel * fine ) );
    sum += seen * vec2( abs( 2.0 * n - 1.0 ) - 0.5, n - 0.5 );
    p = mat2( 0.8, 0.6, -0.6, 0.8 ) * p * 2.03 + 7.3;
    fine *= 2.03;
    share *= 0.5;
  }
  return sum;
}
// A field of little clouds: each is a soft round puff in its own square of a grid, a little out of place in
// it and no two the same size. Each grows and goes by the clock, by itself, and where the field is thin
// (field) fewer stand. x is how much cloud is over the place p; y is how far that place is over on the side of
// its puff that is turned from the sun (sunward, told along the grid).
vec2 skyPuffs( vec2 p, float field, float clock, vec2 sunward ) {
  vec2 corner = floor( p - 0.5 );
  vec3 found = vec3( 0.0 );
  for ( int j = 0; j < 2; j ++ ) {
    for ( int i = 0; i < 2; i ++ ) {
      vec2 square = corner + vec2( float( i ), float( j ) );
      float a = skyChance( square + 3.7 );
      float b = skyChance( square + 41.3 );
      float c = fract( a * 7.31 + b * 3.17 );
      vec2 to = p - ( square + 0.5 + vec2( 0.42, 0.26 ) * ( vec2( a, b ) - 0.5 ) );
      float stands = smoothstep( c - 0.2, c + 0.2, field * 1.35 - 0.1 + 0.26 * sin( clock * ( 0.021 + 0.03 * a ) + b * 6.283 ) );
      float size = ( 0.44 + 0.22 * a ) * ( 0.5 + 0.5 * stands );
      float near = 1.0 - min( dot( to, to ) / ( size * size ), 1.0 );
      float puff = stands * near * near * ( 0.6 + 0.4 * b );
      // Where two stand close they run together; the nearer one says which side is turned from the sun.
      found.x += puff;
      if ( puff > found.z ) found.yz = vec2( -dot( to, sunward ) / size, puff );
    }
  }
  return vec2( min( found.x, 1.0 ), found.y );
}
// The sky with its clouds drawn over it, and (hidden) how much of what is behind them they hide. The look
// starts at a place (from), goes so far along for each metre it goes up (slope), rises so steeply (up) and
// passes so near the sun (toSun).
vec3 skyClouds( vec3 sky, vec2 from, vec2 slope, float up, float toSun, out float hidden ) {
  hidden = 0.0;
  if ( uRoofCloud.x < 0.003 ) return sky;
  float clock = uRoofCloud.y;
  vec2 wind = uRoofCloud.zw;
  vec2 sunward = uRoofSunWay.xz / max( length( uRoofSunWay.xz ), 0.001 );
  // Far off every deck pales into the sky.
  float far = pow( 1.0 - up, 6.0 );
  // Where this look meets the heaped clouds, counted as the place on the ground their shadow falls: the garden
  // counts its cloud shadows the same way.
  vec2 over = from + slope * ${CLOUD_HIGH.toFixed(1)} - uRoofSunWay.xz * ( ${CLOUD_HIGH.toFixed(1)} / max( uRoofSunWay.y, 0.2 ) );
  vec2 q = over * 0.011 - wind * clock * 0.085;
  float pixel = length( fwidth( q ) );

  // Lowest and nearest, the heaped clouds, worked out first: where one hides the sky whole, nothing above it
  // is asked for. No wave draws their outline: the place is pushed about before it is asked. Then small shapes
  // work on the edge, and leave the middle whole.
  vec4 heap = vec4( 0.0 );
  vec2 push = vec2( skyNoise( q * 0.5 + 3.1 ), skyNoise( q * 0.5 + 17.7 ) ) - 0.5;
  vec2 heapAt = q + push * 0.85;
  // How old the cloud is: a young one is firm and round-headed, an old one thins and goes to rags.
  float old = smoothstep( 0.42, 0.8, skyTurning( q * 0.36 + 40.0, clock * 0.014 ) );
  // How thick the sky's cloud must be over a place for a heap to stand there, and how thick it is.
  float foot = 0.56 + 0.16 * old;
  float lumps = skyLumps( heapAt, pixel, 2 ) + ( uRoofCloud.x - 0.42 ) * 0.7;
  float bulk = cloudForm( heapAt, clock ) + lumps;
  float inside = bulk - foot;
  // A heap has a flat base and stands ${HEAP_TALL.toFixed(1)} metres over it at its middle, steep at the edge and round on
  // top: at each height it is as wide as the sky's cloud is thick enough for. So a look that rises through
  // the heaps at a slant is followed up, a few heights at a time: beyond a heap's base it meets the heap's
  // side, and the side stands white over the grey base. Straight up there is only the base to meet. Only the
  // big shapes are asked again at each height (the steps are too far apart to tell the smaller ones).
  vec2 across = slope * min( 1.0, 1.7 / max( length( slope ), 0.001 ) ) * ( 0.011 * ${HEAP_TALL.toFixed(1)} );
  float reach = length( across );
  float most = inside; // the most cloud the look goes through
  float mostAt = 0.0; // and how high up the heap that is, from 0 at its base to 1 at its top
  float met = inside > 0.0 ? 0.0 : -1.0; // how high up the look first goes into a heap
  if ( reach > 0.06 ) {
    int heights = int( clamp( ceil( reach / 0.5 ), 1.0, 6.0 ) );
    float before = inside;
    float beforeAt = 0.0;
    for ( int i = 1; i <= 6; i ++ ) {
      if ( i > heights ) break;
      float at = float( i ) / float( heights );
      float here = cloudForm( heapAt + across * at, clock ) + lumps - foot - 0.22 * at * at;
      if ( met < 0.0 && here > 0.0 ) met = mix( beforeAt, at, clamp( before / ( before - here ), 0.0, 1.0 ) );
      if ( here > most ) {
        most = here;
        mostAt = at;
      }
      before = here;
      beforeAt = at;
    }
  }
  if ( most > -0.3 ) {
    vec2 curl = vec2( skyNoise( q * 1.9 + 3.1 ), skyNoise( q * 1.9 + 17.7 ) ) - 0.5;
    vec2 edge = skyEdge( q + curl * 0.22, pixel );
    float worn = mix( edge.x, edge.y, 0.25 + 0.75 * old );
    float thick = max( most + worn * ( 0.5 - 0.6 * clamp( most, 0.0, 0.45 ) ), 0.0 );
    float whole = 1.0 - exp( -( 7.0 - 3.5 * old ) * thick * ( 1.0 + 6.0 * thick ) );
    if ( whole > 0.001 ) {
      // How high up the heap the look meets it: its base, or so far up its side.
      float highUp = met < 0.0 ? mostAt : met;
      float sideways = smoothstep( 0.02, 0.22, highUp );
      // From underneath a cloud is grey, for the sun is on its other side, and bright along its thin edge,
      // where the light comes through; brightest on the side the sun is on. Its heads stand lighter than the
      // hollows between them.
      float deep = smoothstep( 0.0, 0.26, inside + 0.5 * worn );
      float facing = clamp( 0.5 + ( bulk - skyHeap( heapAt + sunward * 0.4, pixel, 2 ) ) * 1.5, 0.0, 1.0 );
      float shade = clamp( deep * ( 0.84 - 0.3 * old ) + ( 0.5 - facing ) * 0.4 - edge.x * 0.45, 0.0, 0.92 );
      vec3 base = mix( uCloudLit, uCloudDark, shade );
      base += uSunGlow * pow( toSun, 10.0 ) * ( 1.0 - deep ) * 1.6;
      // Its side is turned to whoever looks. The sun stands high, so the top of the side is in it and white;
      // lower down the side is in the sun only when the sun is behind whoever looks, and else in the heap's
      // own shade, darkening to the base.
      float sunOn = clamp( 0.5 - 0.5 * dot( sunward, slope / max( length( slope ), 0.001 ) ), 0.0, 1.0 );
      float inSun = clamp( highUp * 1.5 + ( mix( facing, sunOn, 0.6 ) - 0.5 ) * 0.9 - 0.05, 0.0, 1.0 );
      vec3 flank = mix( uCloudLit, uCloudDark, clamp( 0.7 - 0.7 * inSun - edge.x * 0.5, 0.0, 0.9 ) );
      heap = vec4( mix( mix( base, flank, sideways ), uSkyRim, far ), whole );
    }
  }
  // The wind up where the small clouds are has backed, and their place is counted from it. (How small they
  // are on the screen is asked out here: inside a choice a shader may not ask it.)
  vec2 high = mat2( 0.82, -0.57, 0.57, 0.82 ) * wind;
  vec2 m = ( from * 0.0012 + slope ) * 30.0 - high * clock * 0.085;
  float small = length( fwidth( m ) );
  if ( heap.a < 0.985 ) {
    // Highest, a thin veil of ice, combed out along the wind and hardly moving.
    vec2 comb = vec2( dot( q, wind ) + clock * 0.05, dot( q, vec2( -wind.y, wind.x ) ) ) * 0.42;
    if ( pixel < 0.12 ) {
      vec2 bend = vec2( skyNoise( comb * 0.24 + 5.0 ), skyNoise( comb * 0.24 + 31.0 ) );
      comb += 2.6 * ( bend - 0.5 );
      float veil = skyNoise( comb * vec2( 1.3, 3.3 ) + 3.0 ) * skyNoise( comb * vec2( 2.9, 7.1 ) + 11.0 );
      veil = smoothstep( 0.14, 0.62, veil ) * smoothstep( 0.36, 0.68, 0.5 * ( bend.x + bend.y ) ) * ( 1.0 - smoothstep( 0.04, 0.12, pixel ) );
      sky = mix( sky, uCloudLit, veil * 0.14 * smoothstep( 0.0, 0.3, uRoofCloud.x ) * ( 1.0 - far ) );
    }

    // Between the two, three times as high as the heaps, a field of small clouds in rows. It is slower across
    // the sky for being higher, and the wind up there has backed; it stands in patches that come and go.
    {
      float patches = skyTurning( m * 0.06 + 9.0, clock * 0.012 ) + 0.4 * ( skyNoise( m * 0.19 + 3.0 ) - 0.5 ) + ( uRoofCloud.x - 0.42 ) * 0.6;
      float field = smoothstep( 0.42, 0.76, patches );
      if ( field > 0.002 ) {
        // Rows across the wind, and the rows wander; each little cloud's outline is its own.
        vec2 rows = vec2( dot( m, high ), dot( m, vec2( -high.y, high.x ) ) );
        rows += 1.5 * ( vec2( skyNoise( m * 0.3 + 14.0 ), skyNoise( m * 0.3 + 51.0 ) ) - 0.5 );
        rows += 0.38 * ( vec2( skyNoise( rows * 1.9 + 8.0 ), skyNoise( rows * 1.9 + 31.0 ) ) - 0.5 );
        vec2 puffs = skyPuffs( rows * vec2( 0.56, 0.42 ), field, clock, vec2( dot( sunward, high ), dot( sunward, vec2( -high.y, high.x ) ) ) );
        // Too far off to tell one from the next, they are one pale sheet.
        float told = 1.0 - smoothstep( 0.1, 0.34, small );
        // Its edge is ragged, as far as a dot of the screen can tell.
        float ragged = 0.5 * skyNoise( rows * 2.3 + 5.0 ) + 0.34 * skyNoise( rows * 6.1 + 17.0 ) * ( 1.0 - smoothstep( 0.03, 0.09, small ) );
        float thin = mix( 0.3 * field, smoothstep( 0.05, 0.75, puffs.x * ( 0.62 + ragged ) ), told ) * 0.58;
        // A small cloud is lit right through: a little greyer in its middle and on the side turned from the sun.
        float grey = 0.1 + told * puffs.x * ( 0.22 * puffs.x + 0.16 * clamp( puffs.y, -1.0, 1.0 ) );
        vec3 pale = mix( uCloudLit, uCloudDark, clamp( grey, 0.0, 1.0 ) ) * 0.92 + uSunGlow * pow( toSun, 8.0 ) * 0.8;
        sky = mix( sky, mix( pale, uSkyRim, far ), thin * ( 1.0 - 0.6 * far ) );
        hidden = thin * 0.7;
      }
    }
  }
  sky = mix( sky, heap.rgb, heap.a * ( 1.0 - 0.5 * far ) );
  hidden = max( hidden, heap.a );
  return sky;
}`;
