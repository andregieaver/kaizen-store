import { cookies } from "next/headers";
import { connection, NextResponse } from "next/server";

import { sameSite } from "@/lib/same-site";
import { budgetVisitor, takeBudget } from "@/server/request-budget";
import { startScreen, TV_COOKIE, tvCookie } from "@/server/tv-screens";

/**
 * A TV asks for a pairing code (D1014): a new TV gets its secret in an httpOnly cookie, a waiting one a new code for the secret it has; a TV
 * already connected gets no code. Counted per address and for the whole site (`tv_start`), as each makes a row.
 */

const HEADERS = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };

export async function POST(request: Request) {
  await connection();
  if (!sameSite(request)) return NextResponse.json({ error: "Not allowed." }, { status: 403, headers: HEADERS });
  if (!(await takeBudget(null, "tv_start", budgetVisitor(request.headers)))) {
    return NextResponse.json({ error: "Too many codes. Wait a little." }, { status: 429, headers: { ...HEADERS, "Retry-After": "300" } });
  }
  const started = await startScreen((await cookies()).get(TV_COOKIE)?.value);
  if (!started) return NextResponse.json({ state: "connected" }, { headers: HEADERS });
  const response = NextResponse.json({ state: "waiting", code: started.code, expiresAt: started.expiresAt }, { headers: HEADERS });
  response.cookies.set(tvCookie(started.secret, new URL(request.url).protocol === "https:"));
  return response;
}
