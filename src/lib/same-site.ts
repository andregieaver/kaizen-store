/**
 * A request from another site is refused: the routes that act for a signed-in person, or for a visitor on the site's own pages, are for
 * the site's own pages. The request's `Origin` must be this host; without one (a plain request, not a page's) it must not say it comes
 * from another site (`Sec-Fetch-Site`).
 */
export function sameSite(request: Request): boolean {
  const origin = request.headers.get("origin");
  const fetchSite = request.headers.get("sec-fetch-site");
  if (!origin) return fetchSite !== "cross-site";
  // A page whose referrer policy is `no-referrer` (a course certificate's, D1019) posts its forms with `Origin: null`: then the browser must
  // say the request is this site's own (`Sec-Fetch-Site`, which no page can set). A sandboxed frame or another site's null is refused.
  if (origin === "null") return fetchSite === "same-origin";
  try {
    return new URL(origin).host === (request.headers.get("x-forwarded-host") ?? request.headers.get("host"));
  } catch {
    return false;
  }
}
