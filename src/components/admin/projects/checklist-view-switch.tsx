"use client";

import { Columns3, List } from "lucide-react";
import { useRouter } from "next/navigation";

import type { ProjectsMessages } from "@/lib/admin-messages/projects.en";
import type { ChecklistView } from "@/lib/projects-model";

import { useAct, type ProjectsAct } from "./use-act";

/**
 * List or Board (D1040), in a checklist's header: each person's own choice, so a teammate's page stays as they left it, and the page goes
 * to the view's own address (a board's is drawn the whole width). Offered only where the list uses statuses, to anyone who can open it.
 */
export function ChecklistViewSwitch({
  listId,
  view,
  hrefs,
  words,
  act,
}: {
  listId: string;
  view: ChecklistView;
  hrefs: Record<ChecklistView, string>;
  words: ProjectsMessages["checklistBoard"];
  act: ProjectsAct;
}) {
  const router = useRouter();
  const { run, pending, said } = useAct(act);
  const option = (value: ChecklistView, Icon: typeof List, label: string) => (
    <button
      type="button"
      aria-pressed={view === value}
      disabled={pending}
      onClick={() => view !== value && run({ op: "list.view", id: listId, view: value }, (answer) => answer.ok && router.push(hrefs[value]))}
      className="flex min-h-9 items-center gap-1.5 rounded-pill px-3 text-sm text-ink-2 hover:text-ink aria-pressed:bg-inverse aria-pressed:text-inverse-ink"
    >
      <Icon aria-hidden className="size-4 shrink-0" strokeWidth={1.75} />
      {label}
    </button>
  );
  return (
    <span className="flex flex-col items-end gap-1">
      <span role="group" aria-label={words.show} className="flex items-center gap-0.5 rounded-pill border border-edge p-0.5" data-checklist-view-switch>
        {option("list", List, words.list)}
        {option("board", Columns3, words.board)}
      </span>
      {said && (
        <span role="status" className="text-sm text-danger-text">
          {said}
        </span>
      )}
    </span>
  );
}
