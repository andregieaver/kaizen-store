import "server-only";

import { createHash } from "node:crypto";

/**
 * The opaque mark of an account the signed-in layout writes on every admin page (D946, `OFFLINE_MARK_ATTR`): the device's service worker
 * keeps a page's copy only under the mark it carries and forgets every copy when the mark changes. A hash, so the page shows no id.
 */
export function offlineMark(accountId: string): string {
  return createHash("sha256").update(`kaizen-admin-offline:${accountId}`).digest("hex").slice(0, 32);
}
