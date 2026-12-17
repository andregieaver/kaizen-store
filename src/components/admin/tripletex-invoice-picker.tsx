"use client";

import { useMemo, useState } from "react";

import { ActionForm, SubmitButton, type FormState } from "@/components/admin/action-form";
import { Chip } from "@/components/admin/ui/chip";
import { countWords, fillWords } from "@/lib/admin-fill";

/** One invoice the owner may bring in, its words written on the server. */
export type PickRow = { id: number; title: string; day: string; customer: string; amount: string; state: "new" | "adds"; tags: string[] };

export type PickWords = {
  preview: string;
  chosen: string;
  all: string;
  none: string;
  search: string;
  stateNew: string;
  stateAdds: string;
  bring: { one: string; many: string };
  chooseOne: string;
};

/**
 * Choose what comes in from Tripletex (D1044): every invoice of the period that would bring something, each ticked to begin with, so Homer
 * only presses the button; Lisa unticks, or finds one by number or customer and chooses all or none of what she found. A row hidden by the
 * search keeps its tick and is sent. The button says how many come in.
 */
export function TripletexInvoicePicker({
  action,
  from,
  to,
  rows,
  words,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  from: string;
  to: string;
  rows: PickRow[];
  words: PickWords;
}) {
  const [chosen, setChosen] = useState<Set<number>>(() => new Set(rows.map((r) => r.id)));
  const [query, setQuery] = useState("");
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return new Set((q ? rows.filter((r) => `${r.title} ${r.customer}`.toLowerCase().includes(q)) : rows).map((r) => r.id));
  }, [rows, query]);
  const choose = (on: boolean) =>
    setChosen((before) => {
      const next = new Set(before);
      for (const id of shown) {
        if (on) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  const toggle = (id: number, on: boolean) =>
    setChosen((before) => {
      const next = new Set(before);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });

  return (
    <ActionForm action={action} className="flex flex-col gap-3">
      <input type="hidden" name="from" value={from} />
      <input type="hidden" name="to" value={to} />
      <p className="text-muted">{words.preview}</p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="font-medium text-ink" aria-live="polite">
          {fillWords(words.chosen, { n: chosen.size, total: rows.length })}
        </p>
        <button type="button" onClick={() => choose(true)} className="text-sm underline underline-offset-2">
          {words.all}
        </button>
        <button type="button" onClick={() => choose(false)} className="text-sm underline underline-offset-2">
          {words.none}
        </button>
        {rows.length > 8 && (
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={words.search}
            placeholder={words.search}
            className="min-h-10 min-w-0 flex-1 basis-48 rounded-md border border-line bg-card px-3 text-sm"
          />
        )}
      </div>
      <ul role="list" className="max-h-[32rem] divide-y divide-line overflow-y-auto rounded-md border border-line px-3">
        {rows.map((r) => (
          <li key={r.id} hidden={!shown.has(r.id)}>
            <label className="flex min-h-14 cursor-pointer flex-wrap items-center gap-x-3 gap-y-1 py-2">
              <input type="checkbox" name="invoice" value={r.id} checked={chosen.has(r.id)} onChange={(e) => toggle(r.id, e.target.checked)} className="size-4 shrink-0" />
              <span className="min-w-0 flex-1 basis-48">
                <span className="block font-medium text-ink">
                  {r.title} <span className="font-normal text-muted">· {r.day}</span>
                </span>
                <span className="block truncate text-muted">{r.customer}</span>
              </span>
              <span className="flex flex-wrap gap-1.5">
                <Chip signal={r.state === "new" ? "insight" : "neutral"}>{r.state === "new" ? words.stateNew : words.stateAdds}</Chip>
                {r.tags.map((t) => (
                  <Chip key={t}>{t}</Chip>
                ))}
              </span>
              <span className="ml-auto tabular-nums text-ink">{r.amount}</span>
            </label>
          </li>
        ))}
      </ul>
      <div>
        <SubmitButton disabled={chosen.size === 0}>{chosen.size === 0 ? words.chooseOne : countWords(chosen.size, words.bring)}</SubmitButton>
      </div>
    </ActionForm>
  );
}
