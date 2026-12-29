export type JsonBody = { ok: true; value: unknown } | { ok: false; status: 400 | 413 };

/**
 * A request's JSON, read no further than `max` characters (code review step 3.16): a longer body answers 413 without the rest of it being
 * read, and one that is not JSON, or breaks off, 400. The route words its own refusal and checks the value's shape.
 */
export async function readJson(request: Request, max: number): Promise<JsonBody> {
  const reader = request.body?.getReader();
  if (!reader) return { ok: false, status: 400 };
  const decoder = new TextDecoder();
  let text = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      text += done ? decoder.decode() : decoder.decode(value, { stream: true });
      if (text.length > max) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, status: 413 };
      }
      if (done) return { ok: true, value: JSON.parse(text) };
    }
  } catch {
    return { ok: false, status: 400 };
  }
}
