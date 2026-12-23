// What the passage's black lacquer shows before the program is there that looks for it with rays (D1080). Part of `photo-shaders.ts`.

import { id } from "./words";

export const PASSAGE = /* glsl */ `
#if defined(LACQUER) && (defined(THINGS) || defined(GLOSS))
uniform samplerCube uPassage;        // the rooms from the middle of the passage, as the ordinary look saw them last: open where their glass is
uniform float uPassageLit;           // how bright what is white in it is here (nothing: there is no such picture)
// The ray goes through the passage, which is a plain box, from panel to panel, and by one of its mouths on to the walls, the floor or the ceiling of the room there, another box.
// Where it ends is looked up from where the picture was taken, so things are seen where they are.
vec3 passageSeen(vec3 p, vec3 way) {
  vec3 low = vec3(-uDoor.x, 0.0, uDoor.w), high = uDoor.xyz, middle = 0.5 * (low + high), share = vec3(uPassageLit);
  way = mix(way, vec3(1e-5), lessThan(abs(way), vec3(1e-5)));
  for (int i = 0; i < 3; i++) {
    vec3 to = (mix(low, high, step(0.0, way)) - p) / way;
    float far = max(min(to.x, min(to.y, to.z)), 0.0);
    p += way * far;
    if (to.z <= far) {
      vec4 walls = way.z < 0.0 ? uWalls[1] : uWalls[0];
      to = (mix(vec3(walls.x, 0.0, walls.z), vec3(walls.y, uHigh.y, walls.w), step(0.0, way)) - p) / way;
      p += way * max(min(to.x, min(to.y, to.z)), 0.0);
      break;
    }
    if (to.y <= far && way.y < 0.0) break;
    // Another panel: black itself, and it mirrors in its turn.
    vec3 panel = to.y <= far ? vec3(0.0, -1.0, 0.0) : vec3(-sign(way.x), 0.0, 0.0);
    share *= fresnel(uFine[${id("lacquer")}].x, -dot(way, panel));
    way = reflect(way, panel);
  }
  vec4 rooms = textureLod(uPassage, p - middle, 0.0);
  return share * (rooms.rgb + (1.0 - rooms.a) * (uSunLit.g > 0.0 ? vec3(1.0) : uAfter / uUsual));
}
#endif
`;
