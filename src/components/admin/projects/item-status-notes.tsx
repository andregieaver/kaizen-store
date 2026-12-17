"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/admin/ui/button";
import { ConfirmButton } from "@/components/admin/ui/confirm-button";
import { Field, TextInput } from "@/components/admin/ui/field";
import { adminDate } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { ProjectsMessages } from "@/lib/admin-messages/projects.en";
import { PROJECT_LIMITS } from "@/lib/projects-model";

import type { useAct } from "./use-act";

export type EditorStatusNote = { id: string; body: string; writtenBy: string | null; author: string | null; createdAt: string };

type Words = ProjectsMessages["item"];
type Run = ReturnType<typeof useAct>["run"];

/**
 * A task's new status update (D1037): one sentence on where it stands, added on its own rather than with Save, since it is a line in the
 * task's history and not a field of the task. Enter adds it; the field empties and says so, and the page draws the new line under the title.
 */
export function StatusNoteAdd({ itemId, words: w, run, pending }: { itemId: string; words: Words; run: Run; pending: boolean }) {
  const [draft, setDraft] = useState("");
  const [added, setAdded] = useState(false);
  const add = () => {
    if (!draft.trim()) return;
    run({ op: "statusNote.add", itemId, body: draft }, (answer) => {
      if (!answer.ok) return;
      setDraft("");
      setAdded(true);
    });
  };
  return (
    <div className="flex flex-col gap-1">
      <Field label={w.statusNote}>
        {(control) => (
          <span className="flex gap-2">
            <TextInput
              {...control}
              value={draft}
              placeholder={w.statusNotePlaceholder}
              maxLength={PROJECT_LIMITS.statusNote}
              enterKeyHint="send"
              onChange={(e) => {
                setDraft(e.target.value);
                setAdded(false);
              }}
              onKeyDown={(e) => {
                // Not a form of its own: the editor's fields around it are one form in spirit, and Enter here means this line only.
                if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  add();
                }
              }}
              full
            />
            <Button onClick={add} disabled={pending || !draft.trim()}>
              {w.statusNoteAdd}
            </Button>
          </span>
        )}
      </Field>
      {/* Always there, so a screen reader hears the line when it fills. */}
      <p role="status" aria-live="polite" className="min-h-4 text-xs text-positive-text">
        {added ? w.statusNoteAdded : ""}
      </p>
    </div>
  );
}

/**
 * Every status update on a task (D1037), newest first: the sentence, when it was written and by whom. Nobody edits one; who wrote it may
 * delete it, and the task then shows the newest left. Shown as text, never as markup.
 */
export function StatusNoteHistory({
  notes,
  me,
  canChange,
  timeZone,
  lang,
  words: w,
  deleteWord,
  run,
}: {
  notes: EditorStatusNote[];
  me: string;
  canChange: boolean;
  timeZone: string;
  lang: AdminLang;
  words: Words;
  deleteWord: string;
  run: Run;
}) {
  if (notes.length === 0) return <p className="text-body text-muted">{w.statusNotesEmpty}</p>;
  return (
    <ol className="flex flex-col divide-y divide-line rounded-md border border-line">
      {notes.map((n) => {
        const mine = canChange && n.writtenBy === me;
        return (
          <li key={n.id} className="flex items-start justify-between gap-3 px-3 py-2" data-status-note>
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="break-words text-body text-ink">{n.body}</span>
              <span className="text-sm text-muted">
                {fillWords(w.commentBy, { name: n.author ?? w.someone, date: adminDate(timeZone, n.createdAt, "dayTime", lang) })}
              </span>
            </span>
            {mine && (
              <ConfirmButton
                kind="icon"
                size="dense"
                aria-label={w.statusNoteDelete}
                question={w.statusNoteDeleteConfirm}
                confirm={deleteWord}
                action={() => run({ op: "statusNote.delete", id: n.id })}
                icon={<Trash2 />}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}
