// The files a photoreal room is drawn with (D1080), each fetched once: at the door already where `early.ts` has asked for it, or else when the room wants it. No three.js, and nothing of the room.

/**
 * What lies in these two folders of `public/showroom`, as a mark in each file's address. Browsers keep the files for a day and longer (`PUBLIC_FILE_HEADERS` in `csp.ts`) while their names stay the same,
 * and a garden's photograph laid on the shape of the one before it would be nonsense: so whatever changes in a folder gives all of it new addresses. `files.test.ts` says which mark is due.
 */
export const MARKS = { photo: "764c693f", photographed: "a0802838" };

/** The address with its folder's mark. */
export function marked(url: string): string {
  const folder = /\/showroom\/(photo|photographed)\//.exec(url)?.[1] as keyof typeof MARKS | undefined;
  return folder && !url.includes("?") ? `${url}?v=${MARKS[folder]}` : url;
}

/** What was asked for at the door and nobody has taken yet; and what the room has asked for, which the door need not. */
const held = new Map<string, Promise<Response | null>>(), asked = new Set<string>();

/** Fetches a file before anybody needs it, and behind all that somebody does. Done once it is here (true), or is known not to come. */
export function ahead(url: string): Promise<boolean> {
  const at = marked(url);
  if (!asked.has(at) && !held.has(at)) {
    // Read to its end at once: an answer nobody reads is not sent on.
    const coming = fetch(at, { priority: "low" })
      .then(async (answer) => (answer.ok ? new Response(await answer.blob()) : null))
      .catch(() => null);
    held.set(at, coming);
    // What did not come is asked for again by the room, which says what is wrong.
    void coming.then((answer) => answer ?? held.delete(at));
  }
  return (held.get(at) ?? Promise.resolve(null)).then((answer) => answer !== null);
}
/** Whether it was asked for at the door: it is here, or will be before anything asked for now. */
export const isAhead = (url: string): boolean => held.has(marked(url));

/** The file, as `fetch` answers. Whoever asks a second time gets it from the browser. */
export async function fileOf(url: string): Promise<Response> {
  const at = marked(url), early = held.get(at);
  held.delete(at);
  asked.add(at);
  return (await early) ?? fetch(at);
}
