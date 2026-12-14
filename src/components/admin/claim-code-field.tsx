"use client";

import { useEffect, useId, useState } from "react";

import { fillWords } from "@/lib/admin-fill";
import { claimCodeOf, claimHref, claimToOf, planClaimHref, planCodeOf } from "@/lib/claim-link";
import type { ClaimChoices } from "@/server/claim-codes";
import { useAdminText } from "./admin-text";
import { EmptyState } from "./ui/empty-state";
import { Select } from "./ui/field";

/**
 * The code a button claims (D932, `src/lib/claim-link.ts`): one of the store's codes, written as `/cart/code/{CODE}`, which puts it in the
 * shopper's cart and opens the cart. A store path to open instead (`?to=`, typed under Address) is kept when the code changes. On Kaizena
 * Flow's own site, one of its plans' codes, written as `/sign-up?code={CODE}` (D934).
 */
export function ClaimCodeField({ href, ask, onChange }: { href: string; ask: () => Promise<ClaimChoices>; onChange: (href: string) => void }) {
  const id = useId();
  const loading = useAdminText("builder").dual.loading;
  const [choices, setChoices] = useState<ClaimChoices | null>(null);
  // Asked once the field has opened: the codes and the field's words (`claimChoicesAction()`), never with the editor's first load, and never
  // while rendering (an action called then would update the router mid-render).
  useEffect(() => {
    let live = true;
    void ask().then((answer) => {
      if (live) setChoices(answer);
    });
    return () => {
      live = false;
    };
  }, [ask]);
  if (!choices?.words) return <p className="text-sm text-muted">{choices?.problem ?? loading}</p>;
  const { codes, words, plan } = choices;
  // Kaizena Flow's own site (D934): a plan's code, claimed at sign-up; a store's, on the shopper's cart.
  const chosen = (plan ? planCodeOf(href) : claimCodeOf(href)) ?? "";
  const to = claimToOf(href) ?? undefined;
  const write = (code: string) => (code ? (plan ? planClaimHref(code) : claimHref(code, to)) : "");
  if (codes.length === 0 && !chosen) {
    return (
      <EmptyState compact title={words.label}>
        {words.none}
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium">
        {words.label}
      </label>
      <Select id={id} full value={chosen} aria-describedby={`${id}-hint`} onChange={(event) => onChange(write(event.target.value))}>
        <option value="">{words.choose}</option>
        {chosen && !codes.some((c) => c.code === chosen) && <option value={chosen}>{chosen}</option>}
        {codes.map((c) => (
          <option key={c.code} value={c.code}>
            {c.active ? c.code : fillWords(words.off, { code: c.code })}
          </option>
        ))}
      </Select>
      <span id={`${id}-hint`} className="text-xs text-muted">
        {words.hint}
      </span>
    </div>
  );
}
