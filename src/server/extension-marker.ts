import "server-only";

import { startTrialAction } from "@/app/admin/(gated)/[store]/extension-actions";
import type { ExtensionOffer } from "@/components/admin/page-context";
import { adminLangOf } from "@/lib/admin-lang";
import { EXTENSION_PITCH_WORDS } from "@/lib/admin-words/extension-pitch";
import type { ExtensionId } from "@/lib/extensions";
import type { PermissionKey } from "@/lib/permissions";
import { checkPermission, memberCan } from "@/server/permissions";

import { getPublicExtensions } from "./public-extensions";

/**
 * An extension's marker where a part of it would be (D748 section 5, D1063): null unless the catalogue offers the extension (Kaizena Flow's
 * cached list of what is on offer) and the person may read the store's website, as the builder's editors may. Its line in the member's admin language, whether they may start
 * the trial (the store's billing key, which `startTrialAction` asks, and `startExtensionTrial()` then holds to the account's owner), and the
 * press, bound to the store and the extension. The caller says the account lacks it. The Features page asks with `settings:read` (D1065).
 */
export async function extensionOffer(storeSlug: string, extension: ExtensionId, key: PermissionKey = "website:read"): Promise<ExtensionOffer | null> {
  const [offered, member] = await Promise.all([getPublicExtensions(), checkPermission(storeSlug, key)]);
  if (!member || !offered.extensions.some((e) => e.id === extension)) return null;
  return {
    pitch: EXTENSION_PITCH_WORDS[adminLangOf(member.account.adminLocale)][extension],
    owner: memberCan(member, "billing:write"),
    tryFree: startTrialAction.bind(null, storeSlug, extension),
  };
}
