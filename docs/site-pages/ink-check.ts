// The checks every ink page's generator runs (site-map.md, *Part 2*): the editor's save, the page checker and the claims filter
// (`checkPage()`, parts.ts), the same page from the next build, the CSS kept small, every text in Norwegian and kept whole by the save.
import { expect, it } from "vitest";

import type { PageContent } from "../../src/lib/page-content";
import { findClaims } from "../../src/lib/claims";
import { cleanTranslations, translationProgress } from "../../src/lib/page-translation";
import { checkPage } from "./parts";

type Built = { slug: string; seo: { title: string; description: string }; css?: string };

/**
 * `sameInNb`: how many texts read the same in Norwegian (names such as *Kaizena Flow* or *Work*); `name` is the file the page is written
 * to in the temporary folder (`kaizena-site-pages`), and what the save script reads.
 */
export function inkChecks(name: string, make: () => Built, o: { sameInNb?: number; cssMax?: number } = {}) {
  it(`builds ${name} as the editor would save it`, () => {
    const page = make();
    const checked = checkPage(name, page);
    expect(checked.errors).toEqual([]);
    expect(checked.slugProblem).toBeNull();
    expect(checked.blocking).toBe(0);
    expect(checked.claims).toEqual([]);
    expect(checked.seo[0]).toBeLessThan(60);
    expect(checked.seo[1]).toBeLessThan(160);
    expect((checked.page as PageContent).css).toBe(page.css);
    expect(JSON.stringify(make())).toBe(JSON.stringify(page));
    expect(page.css ?? "").not.toContain("<");
    expect((page.css ?? "").length).toBeLessThan(o.cssMax ?? 8_000);
  });

  it(`has every text of ${name} in Norwegian, save the names that stay the same`, () => {
    const page = checkPage(name, make()).page as PageContent;
    const progress = translationProgress(page, "nb-NO");
    expect(progress.of - progress.done).toBe(o.sameInNb ?? 0);
    const nb = page.translations?.["nb-NO"] ?? {};
    expect(String(nb["seo.title"]).length).toBeLessThan(60);
    expect(String(nb["seo.description"]).length).toBeLessThan(160);
    const cleaned = cleanTranslations(page, [{ locale: "nb-NO", name: "Norwegian" }]);
    expect(cleaned.ok && cleaned.content.translations?.["nb-NO"]).toEqual(nb);
    expect(findClaims(JSON.stringify(nb))).toEqual([]);
  });
}
