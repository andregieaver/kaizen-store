"use client";

import { useEffect, useState, type MouseEvent } from "react";

import { SpotsView } from "@/components/spots-view";
import { fillWords } from "@/lib/admin-fill";
import { SPOT_TEXT_MAX, SPOT_TITLE_MAX, SPOTS_MAX, type Spot, type SpotsBlock } from "@/lib/page-content";
import type { SpotCard } from "@/lib/spots";
import type { AdventChoice } from "@/server/advent-admin";

import { Choices, NumberField, smallButton, TextField, type BlockEditorProps } from "./block-fields";
import { useBlocksPanelText } from "./builder-panel-text";
import { ImageUploadButton } from "./image-upload";
import type { AdventActions } from "./page-context";
import { Field, Select } from "./ui/field";

/** The store's products, asked once a session however many shoppable pictures and panels ask (the Christmas calendar's list, D928). */
const asked = new WeakMap<AdventActions["choices"], Promise<AdventChoice[]>>();

/** The store's products for a spot to name; none where the site sells nothing (no `choices`), and none while they load. */
export function useSpotProducts(choices: AdventActions["choices"] | undefined): AdventChoice[] | null {
  const [products, setProducts] = useState<AdventChoice[] | null>(null);
  useEffect(() => {
    if (!choices) return;
    let live = true;
    let ask = asked.get(choices);
    if (!ask) {
      ask = choices([]).then((answer) => answer.products, () => []);
      asked.set(choices, ask);
    }
    void ask.then((list) => live && setProducts(list));
    return () => {
      live = false;
    };
  }, [choices]);
  return choices ? products : [];
}

/** The products' cards as the builder's canvas shows them: the store's first market's prices, each link going nowhere. */
export function canvasCards(block: SpotsBlock, products: AdventChoice[] | null): Record<string, SpotCard> {
  const byId = new Map((products ?? []).map((product) => [product.id, product]));
  const cards: Record<string, SpotCard> = {};
  for (const spot of block.spots) {
    const product = spot.productId ? byId.get(spot.productId) : undefined;
    if (product) cards[spot.id] = { name: product.title, price: product.price, href: "#", picture: product.picture ? { url: product.picture, alt: "" } : null };
  }
  return cards;
}

/** A shoppable picture on the builder's canvas (D964): its spots' products named and priced as on the site. */
export function SpotsCanvas({ block, choices }: { block: SpotsBlock; choices: AdventActions["choices"] | undefined }) {
  const products = useSpotProducts(choices);
  return <SpotsView block={block} cards={canvasCards(block, products)} />;
}

const newSpot = (): Spot => ({ id: crypto.randomUUID().slice(0, 8), x: 50, y: 50, productId: null, title: "", text: "" });

/**
 * A shoppable picture's settings (D964): the picture, then its spots. A spot is placed by a click on the picture (or by its two figures,
 * in percent), and opens a product of the store (chosen from the Christmas calendar's list of the store's products, `context.products`)
 * or a note: a title, words and a link. A site that sells nothing has notes only.
 */
export function SpotsFields({ block, onChange, context }: BlockEditorProps<SpotsBlock>) {
  const w = useBlocksPanelText().spots;
  const products = useSpotProducts(context.products);
  const sells = context.products !== undefined;
  const [active, setActive] = useState<string | null>(block.spots[0]?.id ?? null);
  // A spot's kind while its product is not yet chosen: on a site that sells, a new spot opens a product.
  const [notes, setNotes] = useState<Record<string, boolean>>({});
  const isNote = (spot: Spot) => !sells || (spot.productId === null && (notes[spot.id] ?? Boolean(spot.title || spot.text)));
  const change = (id: string, patch: Partial<Spot>) => onChange({ spots: block.spots.map((spot) => (spot.id === id ? { ...spot, ...patch } : spot)) });
  const place = (event: MouseEvent<HTMLDivElement>) => {
    if (!active) return;
    const box = event.currentTarget.getBoundingClientRect();
    const at = (value: number, size: number) => Math.round(Math.min(100, Math.max(0, (value / size) * 100)) * 10) / 10;
    change(active, { x: at(event.clientX - box.left, box.width), y: at(event.clientY - box.top, box.height) });
  };
  const image = block.image;
  return (
    <>
      <p className="text-sm text-muted">{w.intro}</p>
      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">{w.picture}</p>
        {image && (
          <div className="relative cursor-crosshair overflow-hidden rounded-md" onClick={place}>
            {/* eslint-disable-next-line @next/next/no-img-element -- the site's own picture, to place the spots on */}
            <img src={image.url} alt="" className="block w-full" />
            {block.spots.map((spot, index) => (
              <span
                key={spot.id}
                aria-hidden
                className={`absolute flex size-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-xs font-medium shadow-sm ${spot.id === active ? "bg-accent text-white" : "bg-black/60 text-white"}`}
                style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
              >
                {index + 1}
              </span>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <ImageUploadButton
            upload={context.upload}
            label={image ? w.chooseAnother : w.upload}
            current={image}
            onUploaded={(picture, made) => onChange({ image: { ...picture, alt: made?.alt ?? image?.alt ?? "" } })}
          />
        </div>
        {image && <TextField label={w.describe} value={image.alt} max={300} onChange={(alt) => onChange({ image: { ...image, alt } })} />}
      </div>
      {image && (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-medium">{w.spots}</p>
          <ol className="flex flex-col gap-3">
            {block.spots.map((spot, index) => {
              const open = spot.id === active;
              const product = products?.find((one) => one.id === spot.productId);
              const name = product?.title ?? (spot.title.trim() || fillWords(w.unnamed, { n: index + 1 }));
              return (
                <li key={spot.id} className={`flex flex-col gap-3 rounded-md border p-3 ${open ? "border-accent" : "border-line"}`}>
                  <div className="flex items-center gap-2">
                    <button type="button" aria-expanded={open} onClick={() => setActive(open ? null : spot.id)} className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-left text-sm font-medium">
                      <span aria-hidden className="flex size-6 shrink-0 items-center justify-center rounded-full bg-black/60 text-xs text-white">
                        {index + 1}
                      </span>
                      <span className="truncate">{name}</span>
                    </button>
                    <button type="button" onClick={() => onChange({ spots: block.spots.filter((one) => one.id !== spot.id) })} className={smallButton}>
                      ×<span className="sr-only"> {name}</span>
                    </button>
                  </div>
                  {open && (
                    <>
                      <p className="text-xs text-muted">{w.place}</p>
                      <div className="grid grid-cols-2 gap-3">
                        <NumberField label={w.across} value={spot.x} min={0} max={100} unit="%" onChange={(x) => change(spot.id, { x })} />
                        <NumberField label={w.down} value={spot.y} min={0} max={100} unit="%" onChange={(y) => change(spot.id, { y })} />
                      </div>
                      {sells && (
                        <Choices
                          legend={w.opens}
                          options={[
                            { value: "product", label: w.kinds.product },
                            { value: "note", label: w.kinds.note },
                          ]}
                          value={isNote(spot) ? "note" : "product"}
                          onChange={(kind) => {
                            setNotes((all) => ({ ...all, [spot.id]: kind === "note" }));
                            if (kind === "note") change(spot.id, { productId: null });
                          }}
                        />
                      )}
                      {isNote(spot) ? (
                        <>
                          <TextField label={w.title} value={spot.title} max={SPOT_TITLE_MAX} onChange={(title) => change(spot.id, { title })} />
                          <TextField label={w.text} value={spot.text} max={SPOT_TEXT_MAX} multiline onChange={(text) => change(spot.id, { text })} />
                          <TextField label={w.link} hint={w.linkHint} value={spot.href ?? ""} max={1000} onChange={(href) => change(spot.id, { href: href || undefined })} />
                        </>
                      ) : (
                        <Field label={w.product} hint={products === null ? w.loading : undefined}>
                          {(control) => (
                            <Select {...control} full value={spot.productId ?? ""} onChange={(event) => change(spot.id, { productId: event.target.value || null })}>
                              <option value="">{w.choose}</option>
                              {spot.productId && !product && <option value={spot.productId}>{spot.productId.slice(0, 8)}</option>}
                              {(products ?? []).map((one) => (
                                <option key={one.id} value={one.id}>
                                  {one.title} · {one.price}
                                </option>
                              ))}
                            </Select>
                          )}
                        </Field>
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ol>
          {block.spots.length < SPOTS_MAX && (
            <button
              type="button"
              onClick={() => {
                const spot = newSpot();
                onChange({ spots: [...block.spots, spot] });
                setActive(spot.id);
              }}
              className="inline-flex min-h-10 w-fit items-center rounded-pill border border-edge px-4 text-sm font-medium hover:bg-sunken"
            >
              {w.add}
            </button>
          )}
        </div>
      )}
    </>
  );
}
