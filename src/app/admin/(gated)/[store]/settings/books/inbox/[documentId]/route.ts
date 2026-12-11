import { requirePermission } from "@/server/permissions";
import { inboxDocumentResponse, readInboxDocument } from "@/server/books-inbox";

/**
 * A document of the books' inbox (D504), as a receipt that came by email, for a member who may read the store's settings (as the Books
 * screen): shown in the browser, never cached, with its own type; another store's, one used or set aside, or one whose file cannot be read,
 * is a 404 (`inboxDocumentResponse()`).
 */
export async function GET(_request: Request, { params }: RouteContext<"/admin/[store]/settings/books/inbox/[documentId]">) {
  const { store: slug, documentId } = await params;
  const { store } = await requirePermission(slug, "books:read", "work");
  return inboxDocumentResponse(await readInboxDocument(store.id, documentId));
}
