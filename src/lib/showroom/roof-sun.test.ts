import { describe, expect, it } from "vitest";

import { planHanging } from "./hanging";
import { roofRooms, seatsFor } from "./room-build";
import { ROOF_PARS } from "./shaders";

/** The sun that comes by the roof in the ordinary look (D1080): it falls into both rooms, as it always has, but where the photoreal look is to take over, which has it in the first alone. */

const plan = planHanging(Array.from({ length: 12 }, () => ({ w: 0.6, h: 0.8 })), { rooms: 2 });

describe("the sun through the roof of the ordinary look", () => {
  it("comes into the second room as into the first where nobody chose Photoreal", () => {
    expect(plan.rooms).toHaveLength(2);
    expect(roofRooms(plan, seatsFor(false))).toEqual([-1e5, plan.rooms[1].cz, plan.rooms[0].z / 2, 0]);
  });

  it("is kept off the second room from the start where the photoreal look is to come", () => {
    expect(roofRooms(plan, seatsFor(true))).toEqual([-1e5, plan.rooms[1].cz, plan.rooms[0].z / 2, 1]);
  });

  it("is told of one room alone where there is no other", () => {
    const { rooms } = planHanging([{ w: 0.6, h: 0.8 }], { rooms: 1 });
    expect(roofRooms({ rooms }, seatsFor(false))).toEqual([-1e5, 0, rooms[0].z / 2, 0]);
  });

  it("is taken from the second room by that number and by nothing else", () => {
    const own = ROOF_PARS.slice(ROOF_PARS.indexOf("float roofSun("));
    expect(own).toContain("float middle = p.z > uRoofRooms.x ? 0.0 : uRoofRooms.y;");
    expect(own).toContain("vec3 at = vec3( p.x, p.y, p.z - middle );");
    expect(own.match(/uRoofRooms\.w|\bmiddle\b/g)).toEqual(["middle", "middle", "uRoofRooms.w", "middle"]);
    expect(own).toContain("if ( middle != 0.0 && uRoofRooms.w > 0.5 ) return 0.0;");
  });
});
