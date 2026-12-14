"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { EarlyPresses } from "@/components/early-presses";

/** The email box's words, in the page's language: the owner's own where they wrote them, else the storefront's (`t(lang).lock`). */
type UnlockWords = {
  /** A members lock's line above the box (D979): *Already a member? Sign in with your email.*; null for the email key. */
  lead: string | null;
  email: string;
  button: string;
  note: string;
  code: string;
  open: string;
  otherEmail: string;
  failed: string;
  /** The newsletter box's sentence, or null where the box is not offered. */
  news: string | null;
};

/** Where the box sends (`/api/unlock`): the page's owner (null for Kaizena Flow's own), its market or language, and the page, or a course (D995). */
type UnlockTarget = { store: string | null; market: string | null; lang?: string } & ({ page: string } | { course: string });

type Answer = { step: "code" | "member"; message: string } | { step: "open" } | { step: "email" | "code"; error: string };

const input = "kf-ctl min-h-11 w-full rounded-md border border-border bg-background px-3 text-base";

/**
 * A lock's email box on the site (D974, `docs/locked-content.md`): the reader's email, then the code the store emails them. A right code
 * signs them in and the page is drawn again, the locked rows in place of the gate. The newsletter box is unticked, and its own consent.
 * A members lock's box (D979) signs members in: a reader without a plan that opens the page is told so and stays signed in, to choose one.
 * In the admin's preview it sends nothing.
 */
export function UnlockForm({
  words,
  target,
  button,
  preview = false,
}: {
  words: UnlockWords;
  target: UnlockTarget;
  /** The button's classes and colours, as `buttonLook()` made them on the server. */
  button: { className: string; style: CSSProperties };
  preview?: boolean;
}) {
  const router = useRouter();
  const id = useId();
  const [step, setStep] = useState<"email" | "code" | "member">("email");
  const [email, setEmail] = useState("");
  const [news, setNews] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const code = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (step === "code") code.current?.focus();
  }, [step]);

  async function send(body: Record<string, unknown>): Promise<Answer | null> {
    try {
      const response = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...target, ...(words.news ? { news } : {}), ...body }),
      });
      return (await response.json()) as Answer;
    } catch {
      return null;
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (preview || busy) return;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    // The address is read from the box itself, so what was typed before the page's scripts ran is kept.
    const address = step === "email" ? String(form.get("email") ?? "").trim() : email;
    if (step === "email") setEmail(address);
    const answer = await send(step === "email" ? { step, email: address } : { step, email: address, code: String(form.get("code") ?? "") });
    setBusy(false);
    if (!answer || ("error" in answer && !answer.error)) {
      setError(words.failed);
    } else if ("error" in answer) {
      setError(answer.error);
    } else if (answer.step === "code" || answer.step === "member") {
      setStep(answer.step);
      setMessage(answer.message);
    } else {
      // Signed in: the page is drawn again, and the locked rows with it.
      router.refresh();
    }
  }

  return (
    <form method="post" action="/api/unlock" noValidate onSubmit={submit} className="mx-auto flex w-full max-w-md flex-col gap-3" data-kz-private="">
      <EarlyPresses />
      {step === "email" && words.lead && <p className="text-sm">{words.lead}</p>}
      {step === "member" ? (
        <>
          <p role="status" className="text-sm">
            {message}
          </p>
          <button type="button" className="self-start text-sm underline underline-offset-4" onClick={() => setStep("email")}>
            {words.otherEmail}
          </button>
        </>
      ) : step === "email" ? (
        <div className="flex flex-wrap items-end gap-2">
          <label htmlFor={`${id}-email`} className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-medium">
            {words.email}
            <input
              id={`${id}-email`}
              name="email"
              type="email"
              required
              autoComplete="email"
              inputMode="email"
              maxLength={254}
              defaultValue={email}
              className={input}
            />
          </label>
          <button type="submit" disabled={busy} aria-disabled={preview || undefined} className={`${button.className} disabled:opacity-60`} style={button.style}>
            {words.button}
          </button>
        </div>
      ) : (
        <>
          {message && (
            <p role="status" className="text-sm">
              {message}
            </p>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <label htmlFor={`${id}-code`} className="flex min-w-36 flex-1 flex-col gap-1 text-sm font-medium">
              {words.code}
              <input
                ref={code}
                id={`${id}-code`}
                name="code"
                type="text"
                required
                autoComplete="one-time-code"
                inputMode="numeric"
                pattern="[0-9 ]*"
                maxLength={9}
                className={`${input} tracking-widest`}
              />
            </label>
            <button type="submit" disabled={busy} className={`${button.className} disabled:opacity-60`} style={button.style}>
              {words.open}
            </button>
          </div>
          <button
            type="button"
            className="self-start text-sm underline underline-offset-4"
            onClick={() => {
              setStep("email");
              setMessage(null);
              setError(null);
            }}
          >
            {words.otherEmail}
          </button>
        </>
      )}
      {step === "email" && words.news !== null && (
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" name="news" checked={news} onChange={(event) => setNews(event.target.checked)} className="mt-0.5 size-4 shrink-0 accent-accent" />
          <span>{words.news}</span>
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          {error}
        </p>
      )}
      {step === "email" && words.note && <p className="text-sm text-muted">{words.note}</p>}
    </form>
  );
}
