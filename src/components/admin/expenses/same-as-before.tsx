"use client";

/**
 * *Same as before* (D1009): the payees the owner has added by hand, each a button inside the form to add an expense. A tap fills in who was
 * paid, the category and the currency as last time, empties the amount and puts the cursor there: a bill that comes back with another
 * amount and day is one tap and an amount away. Nothing is sent until the form is.
 */

export type SameAsBeforeItem = { payee: string; category: string; currency: string; last: string };

export function SameAsBefore({ items, title, help }: { items: readonly SameAsBeforeItem[]; title: string; help: string }) {
  if (items.length === 0) return null;
  const fill = (button: HTMLButtonElement, item: SameAsBeforeItem) => {
    const form = button.form;
    if (!form) return;
    const set = (name: string, value: string) => {
      const el = form.elements.namedItem(name);
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.value = value;
    };
    set("payee", item.payee);
    set("category", item.category);
    set("currency", item.currency);
    set("amount", "");
    const amount = form.elements.namedItem("amount");
    if (amount instanceof HTMLInputElement) amount.focus();
  };
  return (
    <div className="flex flex-col gap-2 sm:col-span-2">
      <span className="text-sm font-medium">{title}</span>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <button
            key={item.payee}
            type="button"
            onClick={(e) => fill(e.currentTarget, item)}
            className="inline-flex min-h-10 flex-col items-start justify-center rounded-pill border border-edge bg-card px-4 py-1 text-left hover:bg-sunken focus-visible:outline-2"
          >
            <span className="text-sm font-medium text-ink">{item.payee}</span>
            <span className="text-caption text-muted">{item.last}</span>
          </button>
        ))}
      </div>
      <span className="text-xs text-muted">{help}</span>
    </div>
  );
}
