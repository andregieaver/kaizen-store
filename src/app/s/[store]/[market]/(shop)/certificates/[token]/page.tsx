import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { DocumentPrintButton } from "@/components/documents/document-print-button";
import { PayRouteGuard } from "@/components/pay-route-guard";
import { PolicyLink } from "@/components/policy-link";
import { CERTIFICATE_NAME_MAX, isCertificateToken } from "@/lib/course-certificates";
import { fill } from "@/lib/course-text";
import { dateIn } from "@/lib/dates";
import { marketPath } from "@/lib/paths";
import { certificateByToken } from "@/server/course-certificates";

import { CourseFormFields, courseShop } from "../../courses/course-parts";

type Props = PageProps<"/s/[store]/[market]/certificates/[token]">;

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Hidden when printing: the store's header, footer and navigation, so only the certificate is on the paper, across a landscape page. */
// The sheet's own rules sit here, not in the site's one stylesheet (its budget, `docs/rules/budgets.md`): only this page draws them.
const CERTIFICATE_SHEET = `
[data-certificate-sheet] { aspect-ratio: 297 / 210; border-style: double; }
@media (min-width: 40rem) { [data-certificate-sheet] { padding: 3.5rem; } }
@page { size: A4 landscape; margin: 12mm; }
@media print {
  body header:not(.wd header), body footer:not(.wd footer), body nav { display: none !important; }
  [data-certificate-sheet] { border-radius: 0; }
}
`;

/**
 * A learner's certificate of a course (D1019, `docs/courses.md` C5.4): the address is the certificate, so the learner shares it with whoever
 * should see it. The token is the whole access: long and random, the page is not indexed and its address is not passed on as a referrer. A
 * token of another store and a malformed one are the same not-found page; a withdrawn certificate says only that it was withdrawn. The learner
 * (signed in) corrects the name it carries; it prints, or saves as a PDF, on one landscape page.
 */
export default function CertificatePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<div className="mx-auto h-96 w-full max-w-4xl animate-pulse rounded-lg bg-surface" />}>
      <Certificate params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Certificate({ params, searchParams }: Pick<Props, "params" | "searchParams">) {
  const { store: storeSlug, market: marketSlug, token } = await params;
  const shop = await courseShop(storeSlug, marketSlug);
  if (!shop || !isCertificateToken(token)) notFound();
  const { store, market, w } = shop;
  const found = await certificateByToken(store.id, token);
  if (!found) notFound();
  const query = await searchParams;
  const here = marketPath(store.slug, market.slug, `/certificates/${token}`);
  if (found.withdrawn) {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 py-16 text-center" data-certificate="withdrawn">
        <PayRouteGuard store={store.slug} />
        <p className="text-lg">{fill(w.certificateWithdrawn, { store: store.name })}</p>
      </div>
    );
  }
  const name = found.name ?? w.certificateNoName;
  const issued = dateIn(store, found.issuedAt, "day", market.locale);
  const form = { store: store.slug, market: market.slug, course: found.courseSlug };
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 py-8" data-certificate="shown">
      {/* Entered by a full page load, so no tracking script or owner code from an earlier page is still here to read the token in the address. */}
      <PayRouteGuard store={store.slug} />
      <style>{CERTIFICATE_SHEET}</style>
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <PolicyLink policy="intent" href={marketPath(store.slug, market.slug, `/courses/${found.courseSlug}`)} className="text-sm underline">
          ← {found.courseTitle}
        </PolicyLink>
        <DocumentPrintButton label={w.certificatePrint} documentTitle={`${w.certificateTitle}: ${found.courseTitle}`} />
      </div>
      <article
        className="flex w-full flex-col items-center justify-center gap-4 rounded-lg border-8 border-border bg-background p-8 text-center text-foreground sm:gap-6"
        aria-label={w.certificateTitle}
        data-certificate-sheet
      >
        <p className="text-xs uppercase tracking-[0.3em] text-muted sm:text-sm">{store.name}</p>
        <h1 className="font-heading text-2xl tracking-tight sm:text-4xl">{w.certificateTitle}</h1>
        <p className="text-sm text-muted sm:text-base">{w.certificateGiven}</p>
        <p className={`font-heading text-3xl sm:text-5xl ${found.name ? "" : "text-muted"}`} data-certificate-name>
          {name}
        </p>
        <p className="text-sm text-muted sm:text-base">{w.certificateCompleted}</p>
        <p className="font-heading text-xl sm:text-2xl">{found.courseTitle}</p>
        <p className="text-sm sm:text-base">{fill(w.certificateOn, { date: issued })}</p>
        <p className="mt-2 border-t border-border pt-3 text-xs text-muted sm:text-sm">{fill(w.certificateBy, { store: store.name })}</p>
      </article>
      {found.mine && (
        <div className="flex flex-col gap-3 print:hidden">
          <p className="text-sm text-muted">{w.certificateShare}</p>
          <details className="rounded-lg border border-border p-4" open={!found.name || query.name === "0"}>
            <summary className="min-h-11 cursor-pointer content-center font-medium">{found.name ? w.certificateNameChange : w.certificateNameFirst}</summary>
            <form method="post" action="/api/courses/done" className="flex flex-col items-start gap-2 pt-3" data-certificate-rename>
              <CourseFormFields form={form} kind="name" to={here} />
              <input type="hidden" name="token" value={token} />
              <label className="flex w-full max-w-md flex-col gap-1 text-sm">
                {w.certificateName}
                <input name="name" required maxLength={CERTIFICATE_NAME_MAX} defaultValue={found.name ?? ""} autoComplete="name" className="min-h-11 rounded-md border border-border bg-background px-3" />
              </label>
              {query.name === "0" && (
                <p role="alert" className="text-sm text-red-700">
                  {w.certificateNameBad}
                </p>
              )}
              <button type="submit" className="button-primary rounded-button min-h-11 px-6">
                {w.certificateNameSave}
              </button>
            </form>
          </details>
        </div>
      )}
    </div>
  );
}
