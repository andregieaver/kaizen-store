"use client";

import { unstable_isUnrecognizedActionError } from "next/navigation";
import { useEffect } from "react";

import { useAdminText } from "@/components/admin/admin-text";
import { fillWords } from "@/lib/admin-fill";

/**
 * Shown when an admin page fails to load, instead of a page that never
 * finishes. Retrying renders the page again.
 *
 * A page opened before a deploy calls server actions the new deployment no
 * longer has (Next answers 409, "Server Action … was not found"): retrying
 * renders the same stale page, so that case says Kaizena Flow was updated
 * and reloads the whole page instead.
 */
export default function AdminError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const w = useAdminText("shell").error;
  // Read before the type guard, which narrows `error` to nothing in its other branch (an Error is structurally that error).
  const digest = error.digest;
  const updated = unstable_isUnrecognizedActionError(error);
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-4 px-4 py-8">
      <h1 className="text-display text-ink">{updated ? w.updatedTitle : w.title}</h1>
      <p className="text-sm text-muted">
        {updated ? w.updatedBody : fillWords(w.body, { reference: digest ? fillWords(w.reference, { digest }) : "" })}
      </p>
      <div>
        <button
          type="button"
          onClick={updated ? () => window.location.reload() : reset}
          className="min-h-10 rounded-pill bg-brand px-4 text-sm font-medium text-brand-ink"
        >
          {updated ? w.reload : w.retry}
        </button>
      </div>
    </main>
  );
}
