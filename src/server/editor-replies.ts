import "server-only";

/**
 * What the routes behind the staff tools on the live site answer with (`/api/platform/editor/{text,css,showroom}`, D191, D306, D1067):
 * JSON that is the person's own and never cached, and the one answer for a request that cannot be read.
 */
export const reply = (body: Record<string, unknown>, status: number) => Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

export const invalid = (message = "That could not be read. Reload the page and try again.") => reply({ ok: false, code: "invalid", message }, 400);
