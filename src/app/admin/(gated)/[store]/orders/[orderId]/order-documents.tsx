import { sendDocumentAgainAction } from "../../invoices/actions";
import { DocumentsCard } from "@/components/admin/invoices/documents-card";
import { getOrderDocuments } from "@/server/invoices";
import { einvoiceLines } from "@/server/einvoice-sending";
import { INVOICES_WORDS } from "@/lib/admin-words/invoices";
import { SCREENS_WORDS } from "@/lib/admin-words/screens";

import { type OrderCards } from "./order-cards";

/** Its invoice and credit notes, or why it has none (D159). */
export async function OrderDocuments({ facts }: { facts: OrderCards }) {
  const { store, order, lang, locale, canWrite } = facts;
  const documents = await getOrderDocuments(store.id, order.id);
  return (
    <DocumentsCard
      words={INVOICES_WORDS[lang]}
      reasons={SCREENS_WORDS[lang].invoiceReasons}
      einvoice={await einvoiceLines(
        store.id,
        [...(documents.invoice ? [{ type: "invoice" as const, id: documents.invoice.id }] : []), ...documents.creditNotes.map((n) => ({ type: "credit_note" as const, id: n.id }))],
        lang,
      )}
      base={`/admin/${store.slug}`}
      documents={documents}
      canWrite={canWrite}
      sendAgain={(type, id) => sendDocumentAgainAction.bind(null, store.slug, type, id)}
      locale={locale}
    />
  );
}
