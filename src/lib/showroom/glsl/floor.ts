// What the floor is made of (D1080). Part of `photo-shaders.ts`.

export const FLOOR = /* glsl */ `
float joint(float v, float every, float off, float wide) {
  float t = mod(v + 100.0 * every + off, every);
  t = min(t, every - t);
  return 1.0 - smoothstep(0.0018 - wide * 0.5, 0.0018 + wide * 0.5, t);
}
void floorFace(inout Face s, int stuff, vec3 p, vec3 n, float wide, bool near) {
  // Ground and polished concrete: a scan laid twice at sizes that never line up, so no tile shows, over that the sweeps of the trowel, broad
  // patches where it dried sooner or later, and sawn joints.
  vec2 q = vec2(p.x, -p.z), turned = mat2(0.829, 0.559, -0.559, 0.829) * q;
  float dots = log2(max(wide * 2048.0, 1e-4));
  vec3 a = near ? texture(uFloor, q / 2.5).rgb : textureLod(uFloor, q / 2.5, max(dots - 1.32, 0.0)).rgb, b = near ? texture(uFloor, q / 4.7).rgb : textureLod(uFloor, q / 4.7, max(dots - 2.23, 0.0)).rgb;
  float sweep = (near ? texture(uFloor, turned / 6.3, 1.0).b : textureLod(uFloor, turned / 6.3, max(dots - 1.66, 1.0)).b) - 0.5;
  float patch_ = noise(vec3(turned * 0.55, 3.0)) + 0.5 * noise(vec3(turned * 1.7, 9.0)) + 0.3 * noise(vec3(q * 4.3, 5.0)) - 0.9;
  float cloud = remap(a.r * a.r + b.r * b.r, 0.10, 0.42, 0.72, 1.22) * (1.0 + 0.13 * sweep + 0.26 * patch_);
  float seam = max(joint(p.x, 3.25, 0.35, max(wide, 0.0006)), joint(-p.z, 3.4, 1.2, max(wide, 0.0006)));
  if (!near || wide > 0.004) seam *= min(1.0, 0.0036 / max(wide, 0.0036));
  s.tone = mix(s.tone * mix(1.0, cloud, uFine[stuff].y), vec3(0.03), seam);
  s.rough = max(remap(a.g, 0.25, 0.85, 0.45, 1.5) * s.rough * (1.0 - 0.3 * sweep - 0.4 * patch_), seam);
  if (near) {
    // No slab is quite flat: what it mirrors bends a little.
    float e = 0.12;
    vec3 c = p * 1.3;
    float h = noise(c);
    s.n = normalize(n - 0.0022 * vec3(noise(c + vec3(e, 0, 0)) - h, 0.0, noise(c + vec3(0, 0, e)) - h) / e);
  }
}
`;
