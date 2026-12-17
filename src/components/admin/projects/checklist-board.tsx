"use client";

import { DndContext, KeyboardSensor, PointerSensor, TouchSensor, useDraggable, useDroppable, useSensor, useSensors, type Announcements, type DragEndEvent } from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { useState, type ReactNode } from "react";

import { Button } from "@/components/admin/ui/button";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { Select, TextInput } from "@/components/admin/ui/field";
import { adminDate } from "@/lib/admin-date";
import { fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { ProjectsMessages } from "@/lib/admin-messages/projects.en";
import { boardColumns } from "@/lib/projects-board";
import type { ChecklistFeatures } from "@/lib/projects-features";

import { ColourDot } from "./parts";
import { taskFacts } from "./task-facts";

type Status = { id: string; name: string; colour: Parameters<typeof ColourDot>[0]["colour"]; bucket: "active" | "done" | "archived" };

/** A task as the board draws it: the list's own, with its status and tick as they are shown now. */
export type BoardTask = {
  id: string;
  title: string;
  done: boolean;
  statusId: string | null;
  statusNote: { body: string; at: string } | null;
  subtasks: { done: boolean }[];
  priority: Parameters<typeof taskFacts>[0]["task"]["priority"];
  dueAt: string | null;
  allDay: boolean | null;
  categoryId: string | null;
  tagIds: readonly string[];
  assignedTo: string | null;
};

type Words = Pick<ProjectsMessages, "checklistBoard" | "priorities" | "due" | "board">;

/**
 * A checklist as a board (D1040, as a project's board): a column per status of the list, its tasks in the list's order, a task without a
 * status in the first. A card is dragged to another column, or sent there with its own *Move to* (the way for a keyboard and a screen
 * reader), which sets its status as the editor's picker does: a done status ticks it. Its title opens the same editor as the list; each
 * column adds a task in its status. The columns scroll sideways when they do not fit.
 */
export function ChecklistBoard({
  tasks,
  statuses,
  features,
  team,
  labels,
  canChange,
  timeZone,
  lang,
  now,
  words,
  onOpen,
  onMove,
  onAdd,
}: {
  tasks: BoardTask[];
  statuses: Status[];
  features: ChecklistFeatures;
  team: { id: string; name: string }[];
  labels: Parameters<typeof taskFacts>[0]["labels"];
  canChange: boolean;
  timeZone: string;
  lang: AdminLang;
  now: Date;
  words: Words;
  onOpen: (id: string) => void;
  onMove: (task: BoardTask, statusId: string) => void;
  onAdd: (statusId: string, title: string, done: () => void) => void;
}) {
  const w = words.checklistBoard;
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor),
  );
  const columns = boardColumns(statuses, tasks);
  const statusName = (id: string | number) => statuses.find((s) => s.id === id)?.name ?? "";
  const taskOf = (id: string | number) => tasks.find((t) => t.id === id);
  const columnOf = (task: BoardTask) => columns.find((c) => c.tasks.some((t) => t.id === task.id))?.status.id;
  const onDragEnd = (event: DragEndEvent) => {
    const task = taskOf(event.active.id);
    if (task && event.over && columnOf(task) !== event.over.id) onMove(task, String(event.over.id));
  };
  const announcements: Announcements = {
    onDragStart: ({ active }) => fillWords(w.picked, { title: taskOf(active.id)?.title ?? "" }),
    onDragOver: ({ over }) => (over ? fillWords(w.over, { status: statusName(over.id) }) : undefined),
    onDragEnd: ({ active, over }) => (over ? fillWords(w.dropped, { title: taskOf(active.id)?.title ?? "", status: statusName(over.id) }) : w.cancelled),
    onDragCancel: () => w.cancelled,
  };

  return (
    <div className="flex flex-col gap-3" data-checklist-board>
      {canChange && <p className="text-sm text-muted">{w.dragHint}</p>}
      <DndContext sensors={sensors} onDragEnd={onDragEnd} accessibility={{ announcements }}>
        <div role="region" aria-label={w.label} tabIndex={0} className="-mx-4 flex snap-x gap-4 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
          {columns.map(({ status, tasks: inColumn }) => (
            <Column key={status.id} status={status} count={inColumn.length} canChange={canChange} words={w} onAdd={onAdd}>
              {inColumn.map((task) => (
                <Card key={task.id} task={task} column={status.id} statuses={columns.map((c) => c.status)} canChange={canChange} words={w} onOpen={onOpen} onMove={onMove}>
                  {features.statusUpdates && task.statusNote && (
                    <p className="line-clamp-2 text-muted" title={task.statusNote.body} data-task-status-note>
                      {task.statusNote.body} · <span className="tabular-nums">{adminDate(timeZone, task.statusNote.at, "short", lang)}</span>
                    </p>
                  )}
                  <Facts task={task} features={features} team={team} labels={labels} timeZone={timeZone} lang={lang} now={now} words={words} />
                </Card>
              ))}
            </Column>
          ))}
        </div>
      </DndContext>
    </div>
  );
}

/** What a card says besides its title: its subtasks' progress, then its fields but the status (its column). */
function Facts({
  task,
  features,
  team,
  labels,
  timeZone,
  lang,
  now,
  words,
}: {
  task: BoardTask;
  features: ChecklistFeatures;
  team: { id: string; name: string }[];
  labels: Parameters<typeof taskFacts>[0]["labels"];
  timeZone: string;
  lang: AdminLang;
  now: Date;
  words: Words;
}) {
  const facts = taskFacts({ task, features, status: null, person: team.find((p) => p.id === task.assignedTo)?.name, labels, timeZone, lang, now, words });
  if (features.subtasks && task.subtasks.length > 0) {
    facts.unshift(
      <span key="steps" className="text-chip text-ink-2 tabular-nums">
        {fillWords(words.board.subtasks, { done: task.subtasks.filter((s) => s.done).length, total: task.subtasks.length })}
      </span>,
    );
  }
  return facts.length > 0 ? <p className="flex flex-wrap items-center gap-x-3 gap-y-1">{facts}</p> : null;
}

function Column({
  status,
  count,
  canChange,
  words,
  onAdd,
  children,
}: {
  status: Status;
  count: number;
  canChange: boolean;
  words: ProjectsMessages["checklistBoard"];
  onAdd: (statusId: string, title: string, done: () => void) => void;
  children: ReactNode[];
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status.id, disabled: !canChange });
  const [draft, setDraft] = useState("");
  const headingId = `status-${status.id}`;
  return (
    <section
      ref={setNodeRef}
      aria-labelledby={headingId}
      className={`flex w-72 shrink-0 snap-start flex-col gap-3 self-start rounded-panel p-3 ${isOver ? "bg-brand-soft" : "bg-sunken"}`}
      data-board-column
    >
      <header className="flex items-center gap-2">
        <ColourDot colour={status.colour} />
        <h2 id={headingId} className="text-title text-ink">
          {status.name}
        </h2>
        <span className="text-sm text-muted tabular-nums">{count}</span>
      </header>
      {count === 0 ? <EmptyState compact title={words.emptyColumn} /> : <ul className="flex flex-col gap-2">{children}</ul>}
      {canChange && (
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (draft.trim()) onAdd(status.id, draft.trim(), () => setDraft(""));
          }}
        >
          <TextInput aria-label={fillWords(words.addLabel, { status: status.name })} value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={500} dense full />
          <Button type="submit" size="dense" disabled={!draft.trim()}>
            {words.add}
          </Button>
        </form>
      )}
    </section>
  );
}

function Card({
  task,
  column,
  statuses,
  canChange,
  words,
  onOpen,
  onMove,
  children,
}: {
  task: BoardTask;
  column: string;
  statuses: Status[];
  canChange: boolean;
  words: ProjectsMessages["checklistBoard"];
  onOpen: (id: string) => void;
  onMove: (task: BoardTask, statusId: string) => void;
  children: ReactNode;
}) {
  const { setNodeRef, listeners, attributes, transform, isDragging } = useDraggable({ id: task.id, disabled: !canChange });
  return (
    <li
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={`flex flex-col gap-2 rounded-md border border-line bg-card p-3 text-sm ${canChange ? "cursor-grab touch-manipulation" : ""} ${isDragging ? "relative z-10 shadow-lg" : ""}`}
      data-board-card
    >
      <button
        type="button"
        onClick={() => onOpen(task.id)}
        onKeyDown={(e) => e.stopPropagation()}
        className={`text-left font-medium underline-offset-2 hover:underline ${task.done ? "text-muted line-through" : "text-ink"}`}
      >
        {task.title}
      </button>
      {children}
      {canChange && (
        <Select
          aria-label={fillWords(words.moveLabel, { title: task.title })}
          value=""
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => e.stopPropagation()}
          onChange={(e) => e.target.value && onMove(task, e.target.value)}
          dense
        >
          <option value="">{words.moveTo}</option>
          {statuses
            .filter((s) => s.id !== column)
            .map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
        </Select>
      )}
    </li>
  );
}
