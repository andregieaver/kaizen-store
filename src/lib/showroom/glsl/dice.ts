// The chance numbers the photoreal look's surfaces are made with (D1080). Reckoned on the spot, one smooth patch takes eight numbers of three
// rounds each, and a program holds hundreds of such patches: Direct3D and Metal write every one of them out, and took minutes over it before a
// visitor saw anything. So the numbers lie in a picture, and a patch is one look at it. The rays' own chance (`chance`) stays reckoned.

/** How many numbers there are each way before they begin anew. */
export const DICE_SIDE = 256;

/**
 * At each place four numbers from 0 to 255: its own, that of the next place along, of the next one up, and of the one that is both. Each comes
 * just as often as any other, and they are the same on every device: which board of a floor is a dark one must not change with the visitor.
 */
export function dice(): Uint8Array<ArrayBuffer> {
  const own = Uint8Array.from({ length: DICE_SIDE * DICE_SIDE }, (_, i) => i % 256);
  let last = 20261223;
  for (let i = own.length - 1; i > 0; i--) {
    last = (Math.imul(last, 1664525) + 1013904223) >>> 0;
    const j = Math.floor((last / 2 ** 32) * (i + 1));
    [own[i], own[j]] = [own[j], own[i]];
  }
  const at = (x: number, y: number) => own[(y % DICE_SIDE) * DICE_SIDE + (x % DICE_SIDE)];
  return Uint8Array.from({ length: own.length * 4 }, (_, i) => {
    const [x, y] = [(i >> 2) % DICE_SIDE, Math.floor((i >> 2) / DICE_SIDE)];
    return at(x + (i & 1), y + ((i >> 1) & 1));
  });
}

export const DICE = /* glsl */ `
uniform sampler2D uDice;             // chance numbers: at each place its own, those of the next one along and of the next one up, and of the one that is both
// Never 0 and never 1: a count of eight boards told by one of them must not come to a ninth.
vec4 drawn(ivec2 p, int k) { return texelFetch(uDice, (p + k * ivec2(37, 17)) & ${DICE_SIDE - 1}, 0) * ${255 / 256} + ${0.5 / 256}; }
// A number between 0 and 1 for each whole place, and two of them. The third is best a small whole one: it is what tells one use from another.
float speck(vec3 p) { ivec3 i = ivec3(floor(p)); return drawn(i.xy, i.z).x; }
vec2 specks(vec2 p, int k) { return drawn(ivec2(floor(p)), k).xw; }
// Smooth from one whole place to the next: along a line, over a plane (another one for each whole k), and through a room.
float wave(float x, float k) { float i = floor(x), f = x - i; vec4 v = drawn(ivec2(i, k), 77); return mix(v.x, v.y, f * f * (3.0 - 2.0 * f)); }
float field(vec2 p, float k) {
  vec2 i = floor(p), f = p - i;
  f *= f * (3.0 - 2.0 * f);
  vec4 v = drawn(ivec2(i), int(k));
  v.xy = mix(v.xz, v.yw, f.x);
  return mix(v.x, v.y, f.y);
}
// From one plane to the next the four numbers themselves are mixed: that comes to the same as mixing what each plane has there, and is written out once, not twice, wherever it is asked for.
float noise(vec3 p) {
  vec3 i = floor(p), f = p - i;
  f *= f * (3.0 - 2.0 * f);
  ivec3 at = ivec3(i);
  vec4 v = mix(drawn(at.xy, at.z), drawn(at.xy, at.z + 1), f.z);
  v.xy = mix(v.xz, v.yw, f.x);
  return mix(v.x, v.y, f.y);
}
`;
