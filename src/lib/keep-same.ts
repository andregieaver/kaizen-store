/**
 * What of `next` reads the same as `before` handed back as `before`'s own object, so a part drawn from it can tell by identity that
 * nothing in it changed (the builder's canvas, code review FB2). `next` is never changed; where everything is the same, it is `before`.
 */
export function keepSame<T>(before: unknown, next: T): T {
  if (Object.is(before, next)) return next;
  if (typeof before !== "object" || typeof next !== "object" || before === null || next === null) return next;
  if (Array.isArray(before) !== Array.isArray(next)) return next;
  if (Array.isArray(before) && Array.isArray(next)) {
    // Parts are found by their id where they have one, so a row put in above does not make every row under it new.
    const byId = new Map(before.flatMap((item) => (idOf(item) === undefined ? [] : [[idOf(item), item]])));
    const kept = next.map((item, i) => keepSame(byId.get(idOf(item)) ?? before[i], item));
    return kept.length === before.length && kept.every((item, i) => Object.is(item, before[i])) ? (before as T) : (kept as T);
  }
  const was = before as Record<string, unknown>;
  const now = next as Record<string, unknown>;
  const keys = Object.keys(now);
  let same = keys.length === Object.keys(was).length;
  const kept: Record<string, unknown> = {};
  for (const key of keys) {
    kept[key] = keepSame(was[key], now[key]);
    if (!(key in was) || !Object.is(kept[key], was[key])) same = false;
  }
  return same ? (before as T) : (kept as T);
}

const idOf = (item: unknown): unknown => (typeof item === "object" && item !== null ? (item as { id?: unknown }).id : undefined);

/** `keepSame()` against the last value it was given. */
export function sameKeeper<T>(): (next: T) => T {
  let last: T | undefined;
  return (next) => (last = keepSame(last, next));
}
