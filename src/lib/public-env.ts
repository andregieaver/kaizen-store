export type PublicEnv = { NEXT_PUBLIC_SUPABASE_URL: string; NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: string };

function isUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Reads the public Supabase settings. Parsed on use rather than at import, so a
 * build or test run without secrets fails only on the code path that needs them.
 * Its own file, without zod, because the browser's Supabase client reads it (bloat review step 0.9).
 */
export function publicEnv(
  source: Record<string, string | undefined> = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  },
): PublicEnv {
  const url = source.NEXT_PUBLIC_SUPABASE_URL;
  const key = source.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const missing: string[] = [];
  if (!isUrl(url)) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (typeof key !== "string" || key.length === 0) missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  if (missing.length > 0 || !isUrl(url) || typeof key !== "string") {
    throw new Error(`Invalid or missing environment: ${missing.join(", ")}`);
  }
  return { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: key };
}

/**
 * The public variables as they are written, for the code that reads one by itself (code review step 4.2, FD12). Each read is the literal
 * words (`process.env`, a dot, the name): Next replaces exactly that text when it builds the browser's code (and `NEXT_PUBLIC_STORE_HOSTS` is written
 * by `next.config.ts` only that way), so a public variable is never read by a computed name.
 */
export const publicVar = {
  supabaseUrl: () => process.env.NEXT_PUBLIC_SUPABASE_URL,
  supabaseKey: () => process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  themesHost: () => process.env.NEXT_PUBLIC_THEMES_HOST,
  docsHost: () => process.env.NEXT_PUBLIC_DOCS_HOST,
  storeDomain: () => process.env.NEXT_PUBLIC_STORE_DOMAIN,
  storeHosts: () => process.env.NEXT_PUBLIC_STORE_HOSTS,
};

/**
 * The site's own address as it is written: two names of the server's that `site.ts` reads, here because modules the browser loads
 * import `site.ts` and must not load `env.ts` with it. In the browser both are undefined.
 */
export const siteVar = {
  siteUrl: () => process.env.SITE_URL,
  productionHost: () => process.env.VERCEL_PROJECT_PRODUCTION_URL,
};
