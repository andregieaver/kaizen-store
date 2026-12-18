import "server-only";

import { parseKey } from "@/lib/secret-box";
import { envVar } from "@/lib/env";

/** The key that encrypts payment secrets, or null if the server lacks one. */
export function encryptionKey(): Buffer | null {
  return parseKey(envVar("SETTINGS_ENCRYPTION_KEY"));
}
