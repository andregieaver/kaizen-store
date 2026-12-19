"use client";

import { fillWords } from "@/lib/admin-fill";
import { EXTENSION_TRIAL_DAYS, type ExtensionId } from "@/lib/extensions";

import { ActionForm, SubmitButton } from "./action-form";
import { AdminLink } from "./ui/link";
import { useAdminText } from "./admin-text";
import type { ExtensionOffer } from "./page-context";

/**
 * An extension's marker where a part of it would be (D748 section 5, D1063): its name, its line in words for what the owner gets, and one
 * press to try it free; a member who cannot buy reads "Ask your account owner". Never a greyed-out copy of the part. Once the trial starts
 * the page's context offers the part itself and the marker is gone. The first is the Showroom in the page builder's palette; a list of
 * them (the Features page, D1065) names the way to every extension once, not on each card (`link={false}`).
 */
export function ExtensionMarker({ extension, offer, link = true }: { extension: ExtensionId; offer: ExtensionOffer; link?: boolean }) {
  const w = useAdminText("common").extensions;
  return (
    <aside data-extension-marker={extension} aria-label={w.names[extension]} className="flex flex-col gap-2 rounded-panel border border-dashed border-line p-3 text-sm">
      <p className="font-medium">{w.names[extension]}</p>
      <p className="text-xs text-muted">{offer.pitch}</p>
      {offer.owner ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <ActionForm action={offer.tryFree}>
            <SubmitButton>{fillWords(w.tryFree, { days: EXTENSION_TRIAL_DAYS })}</SubmitButton>
          </ActionForm>
          {link && (
            <AdminLink href="/admin/account/extensions" className="text-xs underline underline-offset-2">
              {w.allExtensions}
            </AdminLink>
          )}
        </div>
      ) : (
        <p className="text-xs text-muted">{w.askOwner}</p>
      )}
    </aside>
  );
}
