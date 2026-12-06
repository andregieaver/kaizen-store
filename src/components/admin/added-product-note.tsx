import { fillWords } from "@/lib/admin-fill";
import type { ProductsMessages } from "@/lib/admin-messages/products.en";
import type { AddedProduct } from "@/server/quick-product";

import { AdminLink } from "./ui/link";

/**
 * What became of the product the quick form just saved (D941), where the form led: on sale, with the way to see it in the store, or a
 * draft, with what it waits for in the editor's own sentences and the way to finish it. Business details missing are said as that, with
 * their own link, since the product's maker is read from them. No state: the setup wizard and Products both draw it.
 */
export function AddedProductNote({
  added,
  slug,
  storefront,
  w,
}: {
  added: AddedProduct;
  slug: string;
  /** The product's page in the store, or null when the store sells in no country yet. */
  storefront: string | null;
  w: ProductsMessages["quick"];
}) {
  const link = "text-brand-text underline-offset-2 hover:underline";
  return (
    <div role="status" className="flex flex-col gap-2 rounded-panel border border-line bg-card p-4 text-sm">
      <p className="text-body-strong text-ink">{fillWords(added.live ? w.liveNote : w.draftNote, { title: added.title })}</p>
      {!added.live && (added.needsDetails || added.waiting.length > 0) && (
        <>
          <p>{w.waiting}</p>
          <ul className="flex list-disc flex-col gap-1 pl-5">
            {added.needsDetails && (
              <li>
                {w.needsDetails}{" "}
                <AdminLink href={`/admin/${slug}/setup/details`} className={link}>
                  {w.addDetails}
                </AdminLink>
              </li>
            )}
            {added.waiting.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </>
      )}
      {/* A draft nothing here can name a reason for: the editor's own save says it. */}
      {!added.live && !added.needsDetails && added.waiting.length === 0 && <p>{w.draftOpen}</p>}
      <p className="flex flex-wrap gap-x-5 gap-y-1">
        {added.live && storefront && (
          <a href={storefront} target="_blank" rel="noreferrer" className={link}>
            {w.seeIt} ↗
          </a>
        )}
        <AdminLink href={`/admin/${slug}/products/${added.id}`} className={link}>
          {added.live ? w.more : w.finish} →
        </AdminLink>
      </p>
    </div>
  );
}
