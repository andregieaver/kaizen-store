import { connection } from "next/server";

import { tvManifest } from "@/lib/tv-board";
import { getPlatformFavicon } from "@/server/platform-navigation";

/** The TV board's web app manifest (D1028): `/tv` on a phone's home screen opens full screen, with Kaizena Flow's own icon. */
export async function GET() {
  await connection();
  return Response.json(tvManifest(await getPlatformFavicon()), {
    headers: { "Content-Type": "application/manifest+json", "Cache-Control": "public, max-age=3600" },
  });
}
