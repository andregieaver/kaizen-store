import { QuietActionForm } from "@/components/admin/quiet-action-form";
import { fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import { INRIVER_WORDS } from "@/lib/admin-words/inriver";
import { targetIdWords } from "@/lib/inriver-words";
import { inriverProduct } from "@/server/inriver-copy";

import { keepInriverFieldAction } from "@/app/admin/(gated)/[store]/products/[productId]/inriver-actions";

/**
 * A product from inRiver, on its page (D925 step 5b, `docs/pim-inriver.md` 7): for Homer one line, what comes from inRiver and that changes
 * made here are replaced at the next sync; under Customise, each of those fields with *Keep my version* (or *Take from inRiver*), for anyone
 * who may change products. Draws nothing for a product not from inRiver. Loaded only on a product's page, after the editor.
 */
export async function InriverProductNote({ storeId, storeSlug, productId, lang, canChange }: { storeId: string; storeSlug: string; productId: string; lang: AdminLang; canChange: boolean }) {
  const info = await inriverProduct(storeId, productId);
  if (!info || info.owned.length === 0) return null;
  const w = INRIVER_WORDS[lang];
  const n = w.productNote;
  const taken = info.owned.filter((t) => !info.kept.includes(t));
  const list = (ids: readonly string[]) => ids.map((id) => targetIdWords(w, id)).join(", ");
  return (
    <section aria-labelledby="inriver-note" className="rounded-lg border border-line bg-card p-4 text-sm">
      <h2 id="inriver-note" className="mb-1 text-body-strong text-ink">
        {n.title}
      </h2>
      {taken.length > 0 && <p>{fillWords(n.lead, { fields: list(taken) })}</p>}
      {info.kept.length > 0 && <p className="text-muted">{fillWords(n.kept, { fields: list(info.kept) })}</p>}
      {info.gone && <p className="text-muted">{n.gone}</p>}
      {canChange && (
        <details className="mt-2">
          <summary className="cursor-pointer text-ink-2">{w.customise}</summary>
          <ul className="mt-2 flex flex-col gap-2">
            {info.owned.map((target) => {
              const kept = info.kept.includes(target);
              return (
                <li key={target} className="flex flex-wrap items-center justify-between gap-2">
                  <span>{targetIdWords(w, target)}</span>
                  <QuietActionForm action={keepInriverFieldAction.bind(null, storeSlug, productId, target, !kept)}>
                    <button type="submit" className="text-sm underline">
                      {kept ? n.giveBack : n.keep}
                    </button>
                  </QuietActionForm>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </section>
  );
}
