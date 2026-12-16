"use client";

import { ImagePlus } from "lucide-react";
import { useState, type ReactNode } from "react";

import { countWords, fillWords } from "@/lib/admin-fill";
import type { ProductsMessages } from "@/lib/admin-messages/products.en";
import { QUICK_STOCK_MAX } from "@/lib/quick-product";

import { ActionForm, SubmitButton, type FormState } from "./action-form";
import { Field, TextInput } from "./ui/field";
import { uploadPicture, type Upload } from "./upload-picture";

/**
 * A first product in four fields (D941): a name, a photo, a price and how many there are. The full editor is six cards before its first
 * save; this is what a first-time owner needs to see their own product in their store, and everything else is one step away (*All the
 * settings*, the editor as it is). The photo is shrunk and uploaded as it is chosen, so saving sends its address; a price is asked for each
 * country the store sells in, the first one required; the tick takes the demo products out once this one is on sale. Its words come from
 * the page (`PRODUCTS_WORDS[lang].quick`), so the setup wizard and Products draw the same form.
 */
export function QuickProductForm({
  action,
  upload,
  markets,
  withVat,
  demoProducts,
  maker,
  countsStock,
  submitLabel,
  full,
  w,
}: {
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  /** Uploads the chosen photo; null where uploads are not set up, and the product is saved without one. */
  upload: Upload | null;
  markets: { code: string; name: string; currency: string }[];
  /** Whether prices are typed with VAT (a store that sells only to businesses types them without). */
  withVat: boolean;
  /** How many demo products the tick would take out; 0 shows no tick. */
  demoProducts: number;
  /** The store's own business, listed as the product's maker; null when its details are not filled in yet. */
  maker: string | null;
  /** Whether it asks how many there are: a store that sends nothing (Ship goods off, D1025) sells downloads, which keep no stock. */
  countsStock: boolean;
  submitLabel: string;
  /** The link to the full editor. */
  full: ReactNode;
  w: ProductsMessages["quick"];
}) {
  const [picture, setPicture] = useState<{ url: string; thumbnailUrl: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const choose = async (file: File | undefined) => {
    if (!file || !upload) return;
    setBusy(true);
    setProblem(null);
    try {
      const outcome = await uploadPicture(upload, file);
      if (outcome.ok) setPicture({ url: outcome.image.url, thumbnailUrl: outcome.image.thumbnailUrl ?? "" });
      else setProblem(outcome.problem);
    } catch {
      setProblem(w.photoFailed);
    } finally {
      setBusy(false);
    }
  };
  return (
    <ActionForm action={action} className="flex flex-col gap-5">
      <Field label={w.name} required>
        {(control) => <TextInput name="title" maxLength={200} autoComplete="off" full {...control} />}
      </Field>
      {upload && (
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium">{w.photo}</span>
          <label className="flex w-fit cursor-pointer items-center gap-3 rounded-panel border border-dashed border-line p-2 pr-4 text-sm focus-within:outline-2 hover:bg-sunken">
            {picture ? (
              // eslint-disable-next-line @next/next/no-img-element -- the photo just uploaded, as stored.
              <img src={picture.thumbnailUrl || picture.url} alt="" className="size-16 rounded-md object-cover" />
            ) : (
              <span aria-hidden className="flex size-16 items-center justify-center rounded-md bg-sunken text-ink-2">
                <ImagePlus className="size-6" />
              </span>
            )}
            <span>{busy ? w.uploading : picture ? w.changePhoto : w.choosePhoto}</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif"
              className="sr-only"
              disabled={busy}
              onChange={(event) => {
                void choose(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
          {problem && (
            <p role="alert" className="text-sm text-danger-text">
              {problem}
            </p>
          )}
          <input type="hidden" name="picture" value={picture?.url ?? ""} />
          <input type="hidden" name="thumbnail" value={picture?.thumbnailUrl ?? ""} />
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {markets.map((market, index) => (
          <Field key={market.code} label={markets.length > 1 ? fillWords(w.priceIn, { market: market.name }) : w.price} hint={fillWords(withVat ? w.withVat : w.withoutVat, { currency: market.currency })} required={index === 0}>
            {(control) => <TextInput name={`price-${market.code}`} inputMode="decimal" maxLength={20} autoComplete="off" full {...control} />}
          </Field>
        ))}
        {countsStock && (
          <Field label={w.stock} required>
            {(control) => <TextInput name="stock" type="number" min={0} max={QUICK_STOCK_MAX} step={1} inputMode="numeric" full {...control} />}
          </Field>
        )}
      </div>
      {demoProducts > 0 && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="removeDemo" defaultChecked className="mt-0.5 size-4" />
          <span>{countWords(demoProducts, w.removeDemo)}</span>
        </label>
      )}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <SubmitButton disabled={busy}>{submitLabel}</SubmitButton>
        <span className="text-sm text-muted">
          {full} {w.fullAfter}
        </span>
      </div>
      {maker && <p className="text-xs text-muted">{fillWords(w.maker, { name: maker })}</p>}
    </ActionForm>
  );
}
