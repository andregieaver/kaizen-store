"use client";

import { useId, type ReactNode } from "react";

import { useAdminText } from "./admin-text";

/**
 * In place of the sidebar on a page whose layout is locked (D986): what can be changed here, and, for who may change the layout, the
 * way to every tool for this visit. Its words are the settings panel's (`layoutLock`), drawn when they come.
 */
export function LayoutLockNote({
  id,
  hidden,
  header,
  className,
  onLayout,
}: {
  id: string;
  hidden: boolean;
  header: ReactNode;
  className: string;
  /** Opens every tool for this visit; null for someone who may not change the layout. */
  onLayout: (() => void) | null;
}) {
  const lw = useAdminText("builderPanel").layoutLock;
  return (
    <section
      id={id}
      hidden={hidden}
      aria-labelledby={`${id}-lock`}
      data-layout-lock=""
      className={`flex flex-col gap-3 rounded-lg border border-line bg-card p-5 text-sm ${className}`}
    >
      <div className="flex items-start justify-between gap-2">
        <h2 id={`${id}-lock`} className="text-body-strong text-ink">
          {lw.note}
        </h2>
        {header}
      </div>
      <p>{lw.how}</p>
      {onLayout ? (
        <>
          <button type="button" onClick={onLayout} className="min-h-10 self-start rounded-pill border border-edge bg-card px-4 text-sm font-medium hover:bg-sunken">
            {lw.change}
          </button>
          <p className="text-muted">{lw.changeHint}</p>
        </>
      ) : (
        <p className="text-muted">{lw.whoChanges}</p>
      )}
    </section>
  );
}

/**
 * Above the canvas while someone who may change a locked page's layout has every tool (D986): the page stays locked for the others, and
 * one press goes back to what they see.
 */
export function LayoutOpenBar({ onBack }: { onBack: () => void }) {
  const lw = useAdminText("builderPanel").layoutLock;
  return (
    <p role="status" data-layout-open="" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md bg-insight-soft px-3 py-2 text-sm text-insight-text">
      {lw.open}
      <button type="button" onClick={onBack} className="font-medium underline underline-offset-2">
        {lw.back}
      </button>
    </p>
  );
}

/** The page settings' *Lock the layout* (D986), for who may lock it: on, others change only its words, pictures and links. */
export function LayoutLockField({ locked, onChange }: { locked: boolean; onChange: (locked: boolean) => void }) {
  const lw = useAdminText("builderPanel").layoutLock;
  const id = useId();
  return (
    <div className="flex items-start gap-3" data-layout-lock-field="">
      <input
        id={id}
        type="checkbox"
        role="switch"
        checked={locked}
        onChange={(event) => onChange(event.target.checked)}
        aria-describedby={`${id}-help`}
        className="mt-0.5 size-5 shrink-0 accent-brand"
      />
      <div className="flex flex-col gap-0.5">
        <label htmlFor={id} className="text-sm font-medium">
          {lw.title}
        </label>
        <span id={`${id}-help`} className="text-xs text-muted">
          {lw.hint}
        </span>
      </div>
    </div>
  );
}
