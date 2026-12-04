"use client";

import { useEffect, useState } from "react";

import { planCodeText } from "@/lib/claim-link";

/**
 * Carries a plan code into the sign-up form (D934): the code of the link the visitor came by (`?code=`, a button's *Discount* on Kaizena
 * Flow's site). It travels in the form's hidden field, and the request keeps it only when it is a code Kaizena Flow offers; nothing is
 * stored in the browser. The line says only that the code comes along for the first plan, never what it gives: the form reveals nothing
 * about codes.
 */
export function PlanCodeKeeper({ words }: { words: string }) {
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setCode(planCodeText(new URLSearchParams(window.location.search).get("code"))));
    return () => cancelAnimationFrame(frame);
  }, []);
  if (!code) return null;
  return (
    <>
      <input type="hidden" name="code" value={code} />
      <p role="status" className="rounded-md border border-border p-3 text-sm">
        {words.replace("{code}", code)}
      </p>
    </>
  );
}
