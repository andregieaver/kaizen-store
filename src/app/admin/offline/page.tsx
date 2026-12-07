import type { Metadata } from "next";

import { ButtonLink } from "@/components/admin/ui/button";
import { FocusFrame } from "@/components/admin/ui/focus-frame";
import { SavedPages } from "@/components/admin/saved-pages";
import { SHELL_WORDS } from "@/lib/admin-words/shell";

export const metadata: Metadata = { title: "Offline" };

/**
 * What the admin's service worker shows when a page cannot be fetched (D361): the same for everyone, so it is kept in the browser and never
 * holds an account's data; in English and Norwegian, as no account is known offline. Under it, the pages this device saved (D946), read in the
 * browser from the worker's copies.
 */
export default function AdminOfflinePage() {
  const en = SHELL_WORDS.en.push;
  const nb = SHELL_WORDS.nb.push;
  const enSaved = SHELL_WORDS.en.offline;
  const nbSaved = SHELL_WORDS.nb.offline;
  return (
    <FocusFrame title={en.offlineTitle} description={en.offlineBody}>
      <div className="flex flex-col gap-4">
        <p lang="nb" className="text-body text-ink-2">
          <span className="text-body-strong text-ink">{nb.offlineTitle}.</span> {nb.offlineBody}
        </p>
        <div>
          <ButtonLink kind="main" href="/admin">
            {en.reload} · <span lang="nb">{nb.reload}</span>
          </ButtonLink>
        </div>
        <SavedPages
          en={{ savedTitle: enSaved.savedTitle, savedText: enSaved.savedText, savedNone: enSaved.savedNone }}
          nb={{ savedTitle: nbSaved.savedTitle, savedText: nbSaved.savedText, savedNone: nbSaved.savedNone }}
        />
      </div>
    </FocusFrame>
  );
}
