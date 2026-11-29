"use client";

import { useActionState, useId } from "react";

import type { ConnectAnswer } from "@/app/admin/(gated)/[store]/settings/api/own-app-actions";
import type { OwnAppMessages } from "@/lib/admin-messages/own-app.en";

import { SubmitButton } from "./action-form";
import { QuietActionForm } from "./quiet-action-form";

type Words = Pick<
  OwnAppMessages,
  "name" | "appUrl" | "appUrlHint" | "eventsUrl" | "eventsUrlHint" | "connect" | "customise" | "paths" | "pathsHint" | "shownOnce" | "secret" | "secretHint" | "token" | "tokenHint" | "appId" | "handoff" | "handoffHint" | "done"
>;

const input = "w-full rounded-md border border-line bg-card px-3 py-2 text-sm";

/**
 * *Connect your own app* under a plan (D922): three fields for Homer (name, address, events address), the app's paths on the store's
 * domain under *Customise* for Lisa. Once connected, the signing secret and the token are shown this once, with the app's ID and the link
 * the app sends its users to, to copy into the app; *Done* then draws the linked app.
 */
export function OwnAppConnect({
  action,
  done,
  words,
  handoffUrl,
}: {
  action: (form: FormData) => Promise<ConnectAnswer>;
  /** *Done*: the action that draws the page again, with the linked app. */
  done: (form: FormData) => Promise<unknown>;
  words: Words;
  handoffUrl: string;
}) {
  const [answer, run] = useActionState<ConnectAnswer | null, FormData>((_previous, form) => action(form), null);
  const id = useId();
  if (answer?.status === "ok") {
    const shown = [
      { label: words.secret, hint: words.secretHint, value: answer.secret },
      { label: words.token, hint: words.tokenHint, value: answer.token },
      { label: words.appId, hint: null, value: answer.appId },
      { label: words.handoff, hint: words.handoffHint, value: handoffUrl },
    ];
    return (
      <div role="status" className="flex flex-col gap-3">
        <p className="font-medium">{words.shownOnce}</p>
        <dl className="flex flex-col gap-3">
          {shown.map((row) => (
            <div key={row.label} className="flex flex-col gap-1">
              <dt className="text-sm font-medium">{row.label}</dt>
              <dd>
                <code className="block select-all break-all rounded-md border border-line bg-card px-3 py-2 text-sm">{row.value}</code>
                {row.hint && <span className="mt-1 block text-sm text-muted">{row.hint}</span>}
              </dd>
            </div>
          ))}
        </dl>
        <QuietActionForm action={done}>
          <SubmitButton>{words.done}</SubmitButton>
        </QuietActionForm>
      </div>
    );
  }
  const problem = (field: string) => (answer?.status === "error" ? answer.fields?.[field] : undefined);
  const field = (name: "name" | "appUrl" | "eventsUrl", label: string, hint: string | null, type: "text" | "url", placeholder?: string) => (
    <div className="flex flex-col gap-1">
      <label htmlFor={`${id}-${name}`} className="text-sm font-medium">
        {label}
      </label>
      <input
        id={`${id}-${name}`}
        name={name}
        type={type}
        required
        placeholder={placeholder}
        aria-invalid={problem(name) ? true : undefined}
        aria-describedby={[hint ? `${id}-${name}-hint` : "", problem(name) ? `${id}-${name}-problem` : ""].filter(Boolean).join(" ") || undefined}
        className={input}
      />
      {hint && (
        <span id={`${id}-${name}-hint`} className="text-sm text-muted">
          {hint}
        </span>
      )}
      {problem(name) && (
        <span id={`${id}-${name}-problem`} className="text-sm text-danger">
          {problem(name)}
        </span>
      )}
    </div>
  );
  return (
    <form action={run} className="flex flex-col gap-3">
      {field("name", words.name, null, "text")}
      {field("appUrl", words.appUrl, words.appUrlHint, "url", "https://app.example.com")}
      {field("eventsUrl", words.eventsUrl, words.eventsUrlHint, "url", "https://app.example.com/api/…")}
      <details>
        <summary className="cursor-pointer text-sm">{words.customise}</summary>
        <div className="mt-2 flex flex-col gap-1">
          <label htmlFor={`${id}-appPaths`} className="text-sm font-medium">
            {words.paths}
          </label>
          <textarea
            id={`${id}-appPaths`}
            name="appPaths"
            rows={3}
            aria-describedby={`${id}-appPaths-hint`}
            aria-invalid={problem("appPaths") ? true : undefined}
            className={input}
          />
          <span id={`${id}-appPaths-hint`} className="text-sm text-muted">
            {words.pathsHint}
          </span>
          {problem("appPaths") && <span className="text-sm text-danger">{problem("appPaths")}</span>}
        </div>
      </details>
      {answer?.status === "error" && !answer.fields && (
        <p role="alert" className="text-sm text-danger">
          {answer.messages.join(" ")}
        </p>
      )}
      <div>
        <SubmitButton>{words.connect}</SubmitButton>
      </div>
    </form>
  );
}
