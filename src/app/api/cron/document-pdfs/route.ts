import { connection } from "next/server";

import { cronAuthorised } from "@/server/cron-auth";

/** Up to ten PDFs are made in one run, each in a Chromium that takes a while to start on a cold function. */
export const maxDuration = 120;

/**
 * Makes the PDFs of invoices and credit notes that have none yet (D159, `docs/wave-1b-invoices.md` 4.9, 5.2), oldest first, up to ten a run,
 * leaving out a document that failed five times (its Waiting tab has a *Try again* button) and one that failed in the last five minutes.
 * Asked by the five-minute dispatcher's `documentPdfs` job while a document waits (`runDocumentPdfAsk()`, D807); a PDF is also made on
 * the first download. Its own route so that Chromium stays out of the others (`outputFileTracingIncludes` in `next.config.ts`). The jobs are loaded when the run is authorised (import()), so the
 * route lists none of their code at start (the api chunk budget, incident a55fd618).
 */
async function run(request: Request) {
  await connection();
  if (!(await cronAuthorised(request))) return new Response("Unauthorized", { status: 401 });
  const { pdfJob, renderPdf } = await import("@/server/invoice-pdf");
  const { signedPdfJob } = await import("@/server/contract-jobs");
  const pdfs = await pdfJob();
  // Contracts (D695 step 3): their sealed PDFs with this route's Chromium. The dispatcher asks for this when one waits (D795).
  const contracts = await signedPdfJob({ render: renderPdf });
  return Response.json({ pdfs, contracts }, { headers: { "Cache-Control": "no-store" } });
}

export const GET = run;
export const POST = run;
