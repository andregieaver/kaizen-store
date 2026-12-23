// The rooms the tracer is tried on (D1080), as the store itself would send them: from a list of works' sizes and a showroom's choices
// (`rooms.json`, or a list of one's own) to the jobs `app.py` takes. Run by `.github/workflows/light.yml` after an install:
//   node jobs.cjs <rooms.json> <jobs.json>

import { readFileSync, writeFileSync } from "node:fs";

import { jobOf } from "../../src/lib/showroom/light-job";
import type { RoomChoices } from "../../src/lib/showroom/options";

/** A room to try: its works as [width, height] in metres, and what an owner chose for it. */
interface Tried { works: [number, number][]; choices: RoomChoices }

const [from, to] = process.argv.slice(2);
const rooms = JSON.parse(readFileSync(from, "utf8")) as Record<string, Tried>;
writeFileSync(to, JSON.stringify(Object.fromEntries(Object.entries(rooms).map(([name, { works, choices }]) => [name, jobOf(works.map(([width, height]) => ({ width, height })), choices)]))));
