import { fontCssHref, fontSlug, FONT_SLUG } from "@/lib/fonts";
import { fontStylesheet } from "@/server/fonts";

/**
 * The self-hosted fonts (D59) a site's page uses, written into its head instead of linked: a linked stylesheet held the first paint
 * for a request of its own (two on kaizenaflow.com, 15 December 2026, from a function the CDN did not keep). Each family's rules are
 * a few hundred bytes compressed and kept for hours (`fontStylesheet()`). The files are not preloaded (D1007): every face swaps, so
 * none holds the first paint, and on slow 4G a preload took the site's stylesheet's bandwidth (first paint 0.57 s later in the lab).
 * Named in the head, a file is fetched as soon as text is laid out. A family it cannot read is linked as before (`FontLinks`). React puts each in the head once, by its address, however many blocks
 * ask; client components (the builder) keep `FontLinks`.
 */
export function FontStyles({ families }: { families: (string | undefined | null)[] }) {
  const unique = [...new Set(families.filter((family): family is string => typeof family === "string" && FONT_SLUG.test(fontSlug(family))))];
  // Most parts name no font of their own: nothing to wait for then, so the page's own markup stays synchronous where it can.
  return unique.length ? <FontSheets families={unique} /> : null;
}

async function FontSheets({ families: unique }: { families: string[] }) {
  const sheets = await Promise.all(
    unique.map(async (family) => {
      try {
        return { family, css: await fontStylesheet(fontSlug(family)) };
      } catch {
        return { family, css: null };
      }
    }),
  );
  return sheets.map(({ family, css }) =>
    css ? (
      <style key={family} href={fontCssHref(family)} precedence="fonts">
        {css}
      </style>
    ) : (
      <link key={family} rel="stylesheet" href={fontCssHref(family)} precedence="fonts" />
    ),
  );
}
