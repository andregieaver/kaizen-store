"use client";

import { Pencil } from "lucide-react";
import { useRef, useState, useTransition, type KeyboardEvent } from "react";

import { setDraftTitleAction } from "@/app/admin/(gated)/(owner)/account/income/s/[store]/invoice-actions";
import { useAdminText } from "@/components/admin/admin-text";
import { PageHeader } from "@/components/admin/ui/page-header";
import { INVOICE_TITLE_MAX } from "@/lib/work-input";

/**
 * A draft invoice's heading, which is its title and is changed where it stands (D947): pressing it makes it a field; Enter or
 * leaving the field saves, Escape puts it back. With no title the heading says it is a draft, and pressing it adds one. Only
 * the title is sent (`setDraftTitleAction`), so it never meets the editor's own saves. An issued invoice's heading is not this:
 * its title was frozen with the rest of it.
 */
export function InvoiceTitle({
  storeSlug,
  invoiceId,
  title,
  fallback,
}: {
  storeSlug: string;
  invoiceId: string;
  title: string | null;
  /** The heading while the draft has no title ("Draft invoice"). */
  fallback: string;
}) {
  const tw = useAdminText("work").invoiceTitle;
  const [saved, setSaved] = useState(title);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(title ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const [pending, start] = useTransition();
  // Enter saves and then the field goes, which blurs it: the blur must not save a second time.
  const done = useRef(false);

  const open = () => {
    done.current = false;
    setValue(saved ?? "");
    setProblem(null);
    setEditing(true);
  };

  const save = () => {
    if (done.current) return;
    done.current = true;
    const next = value.trim() || null;
    setEditing(false);
    if (next === saved) return;
    const before = saved;
    setSaved(next);
    setProblem(null);
    start(async () => {
      try {
        const result = await setDraftTitleAction(storeSlug, invoiceId, next);
        if (result.ok) setSaved(result.title);
        else {
          setSaved(before);
          setProblem(result.problems.join(" "));
        }
      } catch {
        setSaved(before);
        setProblem(tw.couldNotSave);
      }
    });
  };

  const onKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      save();
    } else if (event.key === "Escape") {
      event.preventDefault();
      done.current = true;
      setEditing(false);
    }
  };

  const heading = editing ? (
    <input
      // The heading's own words, in a field the size of the heading.
      autoFocus
      aria-label={tw.label}
      value={value}
      maxLength={INVOICE_TITLE_MAX}
      placeholder={tw.placeholder}
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={onKey}
      onBlur={save}
      onFocus={(event) => event.currentTarget.select()}
      className="w-full min-w-[min(20rem,80vw)] rounded-none border-b-2 border-brand bg-transparent text-display text-ink outline-none placeholder:text-muted"
    />
  ) : (
    <button
      type="button"
      onClick={open}
      aria-label={saved ? `${saved}. ${tw.change}` : `${fallback}. ${tw.add}`}
      className="group inline-flex items-baseline gap-3 rounded-pill text-left hover:text-ink-2"
    >
      <span>{saved ?? fallback}</span>
      <Pencil aria-hidden className="size-5 shrink-0 self-center text-muted opacity-60 group-hover:opacity-100" />
    </button>
  );

  return (
    <>
      <PageHeader title={heading} />
      {(pending || problem) && (
        <p role={problem ? "alert" : "status"} className={`basis-full text-sm ${problem ? "text-danger-text" : "text-muted"}`}>
          {problem ?? tw.saving}
        </p>
      )}
    </>
  );
}
