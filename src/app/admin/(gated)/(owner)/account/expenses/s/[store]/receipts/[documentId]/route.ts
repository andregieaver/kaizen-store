import { inboxDocumentResponse, readInboxDocument } from "@/server/books-inbox";
import { requirePermission } from "@/server/permissions";

/**
 * A receipt in Expenses (D957): a document of the books' inbox, mailed or fetched from a vendor, for the store's owner only (as all of
 * Expenses), answered as Books' inbox answers it (`inboxDocumentResponse()`): another store's, one used or set aside, or one whose file
 * cannot be read, is a 404.
 */
export async function GET(_request: Request, { params }: RouteContext<"/admin/account/expenses/s/[store]/receipts/[documentId]">) {
  const { store: slug, documentId } = await params;
  const { store } = await requirePermission(slug, "owner");
  return inboxDocumentResponse(await readInboxDocument(store.id, documentId));
}
