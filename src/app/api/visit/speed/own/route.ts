import { after, connection } from "next/server";

import { answer } from "@/lib/beacon-answer";
import { readJson } from "@/lib/read-json";
import { sameSite } from "@/lib/same-site";
import { log } from "@/server/log";
import { noteFirstRequest } from "@/server/instance-start";
import { recordOwnSpeed } from "@/server/own-speed";

/**
 * One page load's speed of Kaizena Flow's own site or of the admin (wave 11 unit K, D390), sent by `SpeedBeacon`. As the stores' route:
 * POST only, from the same site, at most 1000 bytes, always an empty 204 that is never cached; no cookie set or read.
 */

const MAX_BYTES = 1000;

export async function POST(request: Request) {
  await connection();
  noteFirstRequest("beacon", after);
  try {
    if (!sameSite(request)) return answer(403);
    const read = await readJson(request, MAX_BYTES, "bytes");
    if (!read.ok) return answer(read.status);
    await recordOwnSpeed({ headers: request.headers, body: read.value });
  } catch (error) {
    log("warn", "own_speed.record_failed", {}, error);
  }
  return answer(204);
}
