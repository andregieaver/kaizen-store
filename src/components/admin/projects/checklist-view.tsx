"use client";

import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, TouchSensor, useSensor, useSensors, type DragEndEvent, type DragOverEvent, type DragStartEvent } from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Bell, ChevronDown, ChevronRight, Clock, GripVertical, Handshake, Pencil, Repeat, Trash2, UserRound, type LucideIcon } from "lucide-react";
import { useEffect, useOptimistic, useState, type ReactNode } from "react";

import { Button } from "@/components/admin/ui/button";
import { AdminLink } from "@/components/admin/ui/link";
import { ConfirmButton } from "@/components/admin/ui/confirm-button";
import { EmptyState } from "@/components/admin/ui/empty-state";
import { Select, TextInput } from "@/components/admin/ui/field";
import { adminDate } from "@/lib/admin-date";
import { countWords, fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { ProjectsMessages } from "@/lib/admin-messages/projects.en";
import { formatMoney } from "@/lib/money";
import type { ItemMoment } from "@/lib/projects-ops";
import type { ChecklistFeatures } from "@/lib/projects-features";
import { isFiltering, matches, NO_FILTER, type TaskFilter } from "@/lib/projects-filter";
import { formatDuration } from "@/lib/work-time";
import type { ProjectColour, StatusBucket } from "@/lib/projects-model";

import { ChecklistBoard } from "./checklist-board";
import { DragHandle } from "./drag-handle";
import { ItemEditor, type EditorItem, type TimeWords } from "./item-editor";
import type { TaskCustomerChoice } from "./task-customer";
import type { ReminderView } from "./task-reminders";
import { repeatSummary } from "./repeat-field";
import { isItemDrag, isSubtaskDrag, listCollisions, ownSorting, SUBTASK_DRAG, subtaskDragId, subtaskDrop } from "./subtask-drag";
import { taskFacts } from "./task-facts";
import { TaskFilterPanel } from "./task-filter";
import { useAct, type ProjectsAct } from "./use-act";

export type ViewItem = EditorItem &
  ItemMoment & { subtasks: ViewStep[] };
type ViewStep = EditorItem["subtasks"][number] & { sortOrder?: number };
/** Subtasks as shown, by task, where a move or a tick has not reached the page yet. */
type StepsShown = Record<string, ViewStep[]>;
export type ViewEntry = { kind: "section"; section: { id: string; title: string } } | { kind: "item"; item: ViewItem };
export type ViewStatus = { id: string; name: string; colour: ProjectColour; bucket: StatusBucket };
/** One of the store's categories or tags (P4.6). */
export type ViewLabel = { id: string; kind: "category" | "tag"; name: string; colour: ProjectColour };

export type ChecklistWords = Pick<ProjectsMessages, "checklist" | "checklistBoard" | "board" | "item" | "repeat" | "filter" | "priorities" | "cancel" | "save" | "delete" | "none" | "nobody" | "due"> &
  TimeWords;

type Props = {
  list: { id: string; title: string; isRoutine: boolean; features: ChecklistFeatures };
  /** A board of the list's statuses instead of its list (D1040), where the list chose one and uses statuses. */
  board?: boolean;
  entries: ViewEntry[];
  done: ViewItem[];
  statuses: ViewStatus[];
  labels: ViewLabel[];
  team: { id: string; name: string }[];
  /** Who is looking: the comments they wrote are theirs to change. */
  me: string;
  /** The store's other lists, where tasks can be moved. */
  otherLists: { id: string; title: string }[];
  folds: string[];
  canChange: boolean;
  timeZone: string;
  lang: AdminLang;
  locale: string;
  currency: string;
  now: string;
  words: ChecklistWords;
  act: ProjectsAct;
  /** Where tasks came from (D904 P8.3a), by task: a link back to the order, return, review or conversation, while its own arm is there. */
  sources?: Record<string, { text: string; href: string }>;
  /** A list whose time goes to a Work assignment (D904 P8.3d): the minutes on each task, whether the person may log time, and today. */
  time?: { minutes: Record<string, number>; canLog: boolean; today: string };
  /** Each task's reminders (P4.3), by task. */
  reminders?: Record<string, ReminderView[]>;
  /**
   * The customers tasks are about (P4.7), by task, and how the editor finds one: given only to a person who may read customers. A task's
   * customer is a link to their page.
   */
  customers?: { links: Record<string, { id: string; text: string; href: string }>; find: (query: string) => Promise<TaskCustomerChoice[]> };
  /** The deals tasks are next steps of (D910), by task: a link to the deal's page, given only while the store has Deals. */
  deals?: Record<string, { text: string; href: string }>;
};

/** How long a repeating task's Undo is offered after its tick or its skip. */
const UNDO_MS = 15_000;

const momentOf = (item: ViewItem): ItemMoment => ({
  doneAt: item.doneAt,
  skippedAt: item.skippedAt,
  lastCompletedAt: item.lastCompletedAt,
  nextDueAt: item.nextDueAt,
  streak: item.streak,
  sortOrder: item.sortOrder,
  statusId: item.statusId,
});

const keyOf = (e: ViewEntry) => (e.kind === "section" ? `section:${e.section.id}` : `item:${e.item.id}`);

/**
 * A checklist (D903, Life's `checklist-detail-body.tsx` and `checklist-items-sortable-list.tsx`): Homer types a task and presses Enter
 * (several pasted lines are a task each) and ticks it off; a ticked task sinks below the Done line. Lisa drags tasks and sections into one
 * order (a handle, or the keyboard), folds a section or the Done line for herself, opens a task for its fields and subtasks, and with Select
 * gives many tasks a status, moves, archives or deletes them, and filters them by status, person, priority and due (P4.11). A repeating task (P4.1) says how often, its run and when it is back; it can
 * be skipped this time, and its tick or skip undone for a moment after. Every change shows at once and the page's next drawing confirms it;
 * a refusal is said in the line at the foot.
 */
export function ChecklistView(props: Props) {
  const { list, statuses, team, canChange, words } = props;
  const w = words.checklist;
  const { run, said } = useAct(props.act);
  const [entries, reorder] = useOptimistic(props.entries, (_state, next: ViewEntry[]) => next);
  const [ticked, tick] = useOptimistic(new Map<string, boolean>(), (state, change: { id: string; done: boolean }) => new Map(state).set(change.id, change.done));
  // A card moved to another column of the board (D1040): its status, and its tick as its status's bucket says, show at once.
  const [moved_, setStatusShown] = useOptimistic(new Map<string, string>(), (state, change: { id: string; statusId: string }) => new Map(state).set(change.id, change.statusId));
  const [folds, fold] = useOptimistic(new Set(props.folds), (state, change: { key: string; folded: boolean }) => {
    const next = new Set(state);
    if (change.folded) next.add(change.key);
    else next.delete(change.key);
    return next;
  });
  const [editing, setEditing] = useState<string | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [draft, setDraft] = useState("");
  const [sectionDraft, setSectionDraft] = useState<string | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filter, setFilter] = useState<TaskFilter>(NO_FILTER);
  const [undo, setUndo] = useState<{ item: ViewItem; said: string; moment: ItemMoment } | null>(null);
  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo]);
  // An opened task shows its subtasks, which can be dragged onto another task (D1039); what moved shows at once.
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const [steps, setSteps] = useOptimistic<StepsShown, StepsShown>({}, (state, next) => ({ ...state, ...next }));
  const [dragStep, setDragStep] = useState<{ id: string; title: string; from: string } | null>(null);
  const [overItem, setOverItem] = useState<string | null>(null);
  const [moved, setMoved] = useState<string | null>(null);
  useEffect(() => {
    if (!moved) return;
    const timer = setTimeout(() => setMoved(null), 5000);
    return () => clearTimeout(timer);
  }, [moved]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const allItems = [...props.entries.flatMap((e) => (e.kind === "item" ? [e.item] : [])), ...props.done];
  const statusShown = (item: ViewItem) => moved_.get(item.id) ?? item.statusId;
  const isDone = (item: ViewItem) => {
    const status = moved_.get(item.id);
    if (status) return statuses.find((s) => s.id === status)?.bucket === "done";
    return ticked.get(item.id) ?? item.done;
  };
  const editingItem = allItems.find((i) => i.id === editing) ?? null;
  const statusOf = (id: string | null) => statuses.find((s) => s.id === id) ?? null;
  const personOf = (id: string | null) => team.find((p) => p.id === id)?.name ?? null;
  const now = new Date(props.now);
  const filtering = isFiltering(filter);
  const visible = (item: ViewItem) => !filtering || matches(item, filter, now, props.timeZone);
  const filterable = list.features.status || list.features.assignment || list.features.priority || list.features.dueDate;

  const add = () => {
    const titles = draft
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (titles.length === 0) return;
    run({ op: "item.add", checklistId: list.id, titles }, (answer) => answer.ok && setDraft(""));
  };
  const repeating = (item: ViewItem) => list.features.recurrence && item.recurrence !== null;
  // A repeating task's tick and skip change its run and its next time, which unticking cannot give back: its Undo can.
  const offerUndo = (item: ViewItem, said: string) => (answer: { ok: boolean }) => {
    if (answer.ok && repeating(item)) setUndo({ item, said: fillWords(said, { title: item.title }), moment: momentOf(item) });
  };
  const setDone = (item: ViewItem, done: boolean) =>
    run({ op: "item.done", id: item.id, done }, done ? offerUndo(item, words.repeat.doneSaid) : undefined, () => tick({ id: item.id, done }));
  const skip = (item: ViewItem) => run({ op: "item.skip", id: item.id }, offerUndo(item, words.repeat.skippedSaid));
  const stepsOf = (item: ViewItem) => steps[item.id] ?? item.subtasks;
  const stepsByItem = () => Object.fromEntries(entries.flatMap((e) => (e.kind === "item" ? [[e.item.id, stepsOf(e.item)] as const] : [])));
  const toggleOpened = (id: string) =>
    setOpened((state) => {
      const next = new Set(state);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const tickStep = (item: ViewItem, stepId: string, done: boolean) =>
    run({ op: "subtask.update", id: stepId, patch: { done } }, undefined, () => setSteps({ [item.id]: stepsOf(item).map((s) => (s.id === stepId ? { ...s, done } : s)) }));
  const ownerOf = (stepId: string) => Object.entries(stepsByItem()).find(([, list]) => list.some((s) => s.id === stepId))?.[0] ?? null;
  const onDragStart = (event: DragStartEvent) => {
    const active = String(event.active.id);
    if (!isSubtaskDrag(active)) return;
    const id = active.slice(SUBTASK_DRAG.length);
    const from = ownerOf(id);
    if (from) setDragStep({ id, from, title: stepsByItem()[from].find((s) => s.id === id)?.title ?? "" });
  };
  const onDragOver = (event: DragOverEvent) => {
    if (!dragStep) return;
    const over = event.over ? String(event.over.id) : null;
    const target = !over ? null : isSubtaskDrag(over) ? ownerOf(over.slice(SUBTASK_DRAG.length)) : isItemDrag(over) ? over.slice("item:".length) : null;
    setOverItem(target && target !== dragStep.from ? target : null);
  };
  const endStepDrag = () => {
    setDragStep(null);
    setOverItem(null);
  };
  // A subtask dropped on a subtask takes its place; dropped on a task, open or folded, it goes to its end (D1039).
  const dropStep = (event: DragEndEvent) => {
    endStepDrag();
    if (!event.over) return;
    const id = String(event.active.id).slice(SUBTASK_DRAG.length);
    const drop = subtaskDrop(stepsByItem(), id, String(event.over.id));
    if (!drop) return;
    if (drop.to === drop.from) {
      run({ op: "subtask.reorder", itemId: drop.to, ids: drop.ids }, undefined, () => setSteps(drop.next));
      return;
    }
    const title = allItems.find((i) => i.id === drop.to)?.title ?? "";
    run(
      { op: "subtask.move", id, toItemId: drop.to, ids: drop.ids },
      (answer) => answer.ok && setMoved(fillWords(w.subtaskMoved, { title })),
      () => setSteps(drop.next),
    );
  };
  const toggleFold = (key: string, sectionId: string | null) => {
    const folded = !folds.has(key);
    run({ op: "list.fold", id: list.id, sectionId, folded }, undefined, () => fold({ key, folded }));
  };
  const onDragEnd = (event: DragEndEvent) => {
    if (isSubtaskDrag(String(event.active.id))) return dropStep(event);
    if (!event.over || event.active.id === event.over.id) return;
    const from = entries.findIndex((e) => keyOf(e) === event.active.id);
    const to = entries.findIndex((e) => keyOf(e) === event.over?.id);
    if (from < 0 || to < 0) return;
    const next = arrayMove(entries, from, to);
    run(
      { op: "entries.reorder", checklistId: list.id, entries: next.map((e) => (e.kind === "section" ? { kind: "section" as const, id: e.section.id } : { kind: "item" as const, id: e.item.id })) },
      undefined,
      () => reorder(next),
    );
  };
  const toggleSelected = (id: string) =>
    setSelected((state) => {
      const next = new Set(state);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const bulk = (op: "status" | "move" | "archive" | "delete", value?: string) => {
    const ids = [...selected];
    if (ids.length === 0) return;
    const done = (answer: { ok: boolean }) => {
      if (answer.ok) setSelected(new Set());
    };
    if (op === "status") run({ op: "item.status", ids, statusId: value || null }, done);
    if (op === "move" && value) run({ op: "item.move", ids, checklistId: value }, done);
    if (op === "archive") run({ op: "item.archive", ids, archived: true }, done);
    if (op === "delete") run({ op: "item.delete", ids }, done);
  };

  // A folded section hides the tasks after it, up to the next section.
  const sectionAbove = (index: number) => entries.slice(0, index).findLast((e) => e.kind === "section");
  // While filtering, a section shows only when a task under it matches.
  const matchUnder = (index: number) => {
    for (const e of entries.slice(index + 1)) {
      if (e.kind === "section") return false;
      if (!isDone(e.item) && visible(e.item)) return true;
    }
    return false;
  };
  const shown = entries.filter((entry, index) => {
    if (entry.kind === "section") return !filtering || matchUnder(index);
    const above = sectionAbove(index);
    return !(above?.kind === "section" && folds.has(above.section.id)) && !isDone(entry.item) && visible(entry.item);
  });
  const countUnder = (sectionId: string) => {
    const at = entries.findIndex((e) => e.kind === "section" && e.section.id === sectionId);
    let n = 0;
    for (const e of entries.slice(at + 1)) {
      if (e.kind === "section") break;
      if (!isDone(e.item)) n += 1;
    }
    return n;
  };
  const doneItems = [...props.done.filter((i) => isDone(i)), ...props.entries.flatMap((e) => (e.kind === "item" && isDone(e.item) && !e.item.done ? [e.item] : []))].filter(visible);
  const matching = allItems.filter(visible).length;
  const openCount = allItems.filter((i) => !isDone(i)).length;

  const row = (item: ViewItem, sortable: boolean) => {
    const movable = sortable && canChange && !selecting && !filtering;
    const shownSteps = stepsOf(item);
    const open = list.features.subtasks && shownSteps.length > 0 && opened.has(item.id);
    return (
      <ItemRow
        key={item.id}
        item={item}
        done={isDone(item)}
        sortable={movable}
        target={overItem === item.id}
        selecting={selecting}
        selected={selected.has(item.id)}
        onSelect={() => toggleSelected(item.id)}
        onDone={(done) => setDone(item, done)}
        onSkip={canChange && repeating(item) && !isDone(item) && !selecting ? () => skip(item) : undefined}
        onOpen={() => setEditing(item.id)}
        canChange={canChange}
        words={w}
        skipWords={words.repeat}
      >
        {/* Its newest status update (D1037): one line, the rest on hover and in the editor's history. */}
        {list.features.statusUpdates && item.statusNote && (
          <span className="block truncate text-sm text-muted" title={item.statusNote.body} data-task-status-note>
            {item.statusNote.body} · <span className="tabular-nums">{adminDate(props.timeZone, item.statusNote.at, "short", props.lang)}</span>
          </span>
        )}
        <ItemFacts
          item={{ ...item, subtasks: shownSteps }}
          features={list.features}
          status={statusOf(item.statusId)}
          person={personOf(item.assignedTo)}
          props={props}
          now={now}
          steps={{ open, toggle: () => toggleOpened(item.id) }}
        />
        {open &&
          (movable ? (
            <SortableContext items={shownSteps.map((s) => subtaskDragId(s.id))} strategy={ownSorting}>
              <ul className="flex flex-col gap-0.5" data-task-steps>
                {shownSteps.map((step) => (
                  <SortableStep key={step.id} step={step} canChange={canChange} onTick={(done) => tickStep(item, step.id, done)} words={words} />
                ))}
              </ul>
            </SortableContext>
          ) : (
            <ul className="flex flex-col gap-0.5" data-task-steps>
              {shownSteps.map((step) => (
                <li key={step.id} className="flex items-center gap-2">
                  <StepBody step={step} canChange={canChange && !selecting} onTick={(done) => tickStep(item, step.id, done)} words={words} />
                </li>
              ))}
            </ul>
          ))}
      </ItemRow>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      {canChange && (
        <form
          className="flex flex-col gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <label htmlFor={`add-${list.id}`} className="text-sm font-medium">
            {w.addLabel}
          </label>
          <div className="flex gap-2">
            <TextInput
              id={`add-${list.id}`}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onPaste={(e) => {
                const text = e.clipboardData.getData("text");
                if (!text.includes("\n")) return;
                e.preventDefault();
                setDraft(text);
              }}
              aria-describedby={`add-${list.id}-hint`}
              maxLength={20000}
              full
            />
            <Button type="submit" kind="main" disabled={!draft.trim()}>
              {w.add}
            </Button>
          </div>
          <p id={`add-${list.id}-hint`} className="text-xs text-muted">
            {draft.includes("\n") ? countWords(draft.split(/\r?\n/).filter((t) => t.trim()).length, w.pasted) : w.addHint}
          </p>
        </form>
      )}

      {allItems.length > 0 && (canChange || filterable) && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">
            {selecting ? countWords(selected.size, w.selected) : filtering ? fillWords(words.filter.showing, { shown: matching, total: allItems.length }) : canChange && !props.board ? w.dragHint : ""}
          </p>
          <span className="flex flex-wrap items-center gap-1">
            {filterable && (
              <Button kind="quiet" size="dense" aria-expanded={filterOpen} onClick={() => setFilterOpen((o) => !o)}>
                {filtering ? countWords(Object.values(filter).flat().length, words.filter.active) : words.filter.open}
              </Button>
            )}
            {canChange && !props.board && (
              <Button
                kind="quiet"
                size="dense"
                aria-pressed={selecting}
                onClick={() => {
                  setSelecting((s) => !s);
                  setSelected(new Set());
                }}
              >
                {selecting ? w.selectDone : w.selectMode}
              </Button>
            )}
          </span>
        </div>
      )}

      {filterOpen && filterable && (
        <TaskFilterPanel
          tasks={allItems}
          filter={filter}
          onChange={setFilter}
          features={list.features}
          statuses={statuses}
          team={team}
          now={now}
          timeZone={props.timeZone}
          words={words.filter}
          priorityNames={words.priorities}
          labels={props.labels}
        />
      )}

      {selecting && selected.size > 0 && (
        <div role="toolbar" aria-label={w.bulkLabel} className="flex flex-wrap items-center gap-2 rounded-panel bg-sunken p-3">
          {list.features.status && (
            <Select aria-label={w.bulkStatus} value="" onChange={(e) => bulk("status", e.target.value)} dense>
              <option value="">{w.bulkStatus}</option>
              {statuses.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
          {props.otherLists.length > 0 && (
            <Select aria-label={w.bulkMove} value="" onChange={(e) => bulk("move", e.target.value)} dense>
              <option value="">{w.bulkMove}</option>
              {props.otherLists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </Select>
          )}
          <Button size="dense" onClick={() => bulk("archive")}>
            {w.bulkArchive}
          </Button>
          <ConfirmButton size="dense" kind="danger" question={countWords(selected.size, w.bulkDeleteConfirm)} confirm={words.delete} action={() => bulk("delete")}>
            {w.bulkDelete}
          </ConfirmButton>
        </div>
      )}

      {props.board ? (
        <ChecklistBoard
          tasks={[...props.entries.flatMap((e) => (e.kind === "item" ? [e.item] : [])), ...props.done].filter(visible).map((item) => ({
            ...item,
            statusId: statusShown(item),
            done: isDone(item),
          }))}
          statuses={statuses}
          features={list.features}
          team={team}
          labels={props.labels}
          canChange={canChange}
          timeZone={props.timeZone}
          lang={props.lang}
          now={now}
          words={words}
          onOpen={setEditing}
          onMove={(task, statusId) => run({ op: "item.update", id: task.id, patch: { statusId } }, undefined, () => setStatusShown({ id: task.id, statusId }))}
          onAdd={(statusId, title, done) => run({ op: "item.add", checklistId: list.id, titles: [title], statusId }, (answer) => answer.ok && done())}
        />
      ) : filtering && matching === 0 ? (
        <EmptyState compact title={words.filter.nothing} />
      ) : openCount === 0 && entries.every((e) => e.kind === "item") ? (
        <EmptyState compact title={allItems.length === 0 ? w.empty : w.allDone} />
      ) : (
        <DndContext sensors={sensors} collisionDetection={listCollisions} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={endStepDrag}>
          <SortableContext items={shown.map(keyOf)} strategy={ownSorting}>
            <ul className="flex flex-col rounded-panel border border-line bg-card">
              {shown.map((entry) =>
                entry.kind === "section" ? (
                  <SectionRow
                    key={keyOf(entry)}
                    section={entry.section}
                    folded={folds.has(entry.section.id)}
                    count={countUnder(entry.section.id)}
                    onFold={() => toggleFold(entry.section.id, entry.section.id)}
                    canChange={canChange && !selecting && !filtering}
                    words={words}
                    run={run}
                  />
                ) : (
                  row(entry.item, true)
                ),
              )}
            </ul>
          </SortableContext>
          <DragOverlay dropAnimation={null}>
            {dragStep && (
              <span className="inline-flex max-w-xs items-center gap-2 rounded-full border border-line bg-card px-3 py-1 text-sm text-ink shadow-lg">
                <GripVertical className="size-4 shrink-0 text-faint" aria-hidden />
                <span className="truncate">{dragStep.title}</span>
              </span>
            )}
          </DragOverlay>
        </DndContext>
      )}

      {canChange &&
        !props.board &&
        (sectionDraft === null ? (
          <Button kind="quiet" size="dense" className="self-start" onClick={() => setSectionDraft("")}>
            {w.addSection}
          </Button>
        ) : (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (sectionDraft.trim()) run({ op: "section.add", checklistId: list.id, title: sectionDraft }, (answer) => answer.ok && setSectionDraft(null));
            }}
          >
            <TextInput aria-label={w.sectionTitle} value={sectionDraft} onChange={(e) => setSectionDraft(e.target.value)} maxLength={120} autoFocus full />
            <Button type="submit" disabled={!sectionDraft.trim()}>
              {w.addSection}
            </Button>
            <Button kind="quiet" onClick={() => setSectionDraft(null)}>
              {words.cancel}
            </Button>
          </form>
        ))}

      {!props.board && doneItems.length > 0 && (
        <section aria-labelledby={`done-${list.id}`} className="flex flex-col gap-2">
          <h2 id={`done-${list.id}`}>
            <button
              type="button"
              aria-expanded={!folds.has("done")}
              aria-label={fillWords(folds.has("done") ? w.unfold : w.fold, { title: w.doneLine })}
              onClick={() => toggleFold("done", null)}
              className="flex items-center gap-2 text-body-strong text-ink-2"
            >
              {folds.has("done") ? <ChevronRight className="size-4" aria-hidden /> : <ChevronDown className="size-4" aria-hidden />}
              {w.doneLine} <span className="text-muted tabular-nums">{doneItems.length}</span>
            </button>
          </h2>
          {!folds.has("done") && <ul className="flex flex-col rounded-panel border border-line bg-card">{doneItems.map((item) => row(item, false))}</ul>}
        </section>
      )}

      {undo && (
        <p role="status" className="flex flex-wrap items-center gap-2 text-sm text-ink-2">
          {undo.said}
          <Button
            kind="quiet"
            size="dense"
            onClick={() => {
              const { item, moment } = undo;
              setUndo(null);
              run({ op: "item.restore", id: item.id, moment });
            }}
          >
            {words.repeat.undo}
          </Button>
        </p>
      )}

      <p role="status" aria-live="polite" className="text-sm text-ink-2">
        {moved}
      </p>
      <p role="status" aria-live="polite" className="text-sm text-danger-text">
        {said}
      </p>

      {editingItem && (
        <ItemEditor
          key={editingItem.id}
          item={editingItem}
          features={list.features}
          statuses={statuses}
          labels={props.labels}
          me={props.me}
          team={team}
          others={allItems.filter((i) => i.id !== editingItem.id).map((i) => ({ id: i.id, title: i.title }))}
          timeZone={props.timeZone}
          currency={props.currency}
          locale={props.locale}
          lang={props.lang}
          words={words}
          act={props.act}
          canChange={canChange}
          time={props.time ? { minutes: props.time.minutes[editingItem.id] ?? 0, canLog: props.time.canLog && canChange, today: props.time.today } : undefined}
          reminders={props.reminders ? (props.reminders[editingItem.id] ?? []) : undefined}
          customer={props.customers ? { value: props.customers.links[editingItem.id] ?? null, find: props.customers.find } : undefined}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}

/** What a task's row says besides its title: only the fields its list uses. */
function ItemFacts({
  item,
  features,
  status,
  person,
  props,
  now,
  steps,
}: {
  item: ViewItem;
  features: ChecklistFeatures;
  status: ViewStatus | null;
  person: string | null;
  props: Props;
  now: Date;
  /** Whether the task's subtasks are shown under it, and the chip that shows or hides them (D1039). */
  steps: { open: boolean; toggle: () => void };
}) {
  const w = props.words;
  const r = w.repeat;
  const between: ReactNode[] = [];
  if (features.status && (item.blockedReason || item.blockedByItemId)) between.push(<span key="blocked" className="text-chip text-warning-text">{w.checklist.blocked}</span>);
  if (features.recurrence && item.recurrence) {
    between.push(
      <span key="repeat" className="inline-flex items-center gap-1 text-chip text-ink-2">
        <Repeat className="size-3.5" aria-hidden />
        {repeatSummary(item.recurrence, r, props.locale)}
      </span>,
    );
    if (item.streak > 0) between.push(<span key="streak" className="text-chip text-positive-text tabular-nums">{countWords(item.streak, r.streak)}</span>);
    if (item.done && item.nextDueAt) between.push(<span key="back" className="text-chip text-ink-2 tabular-nums">{fillWords(r.back, { date: adminDate(props.timeZone, item.nextDueAt, "dayTime", props.lang) })}</span>);
    if (!item.done && item.skippedAt) between.push(<span key="skipped" className="text-chip text-warning-text">{r.skipped}</span>);
  }
  const facts = taskFacts({ task: item, features, status, person, labels: props.labels, timeZone: props.timeZone, lang: props.lang, now, words: w, between });
  if (features.subtasks && item.subtasks.length > 0) {
    const count = fillWords(w.checklist.subtasks, { done: item.subtasks.filter((s) => s.done).length, total: item.subtasks.length });
    facts.push(
      <button
        key="steps"
        type="button"
        aria-expanded={steps.open}
        aria-label={fillWords(steps.open ? w.checklist.hideSubtasks : w.checklist.showSubtasks, { count, title: item.title })}
        onClick={steps.toggle}
        className="inline-flex items-center gap-0.5 rounded-sm text-chip text-ink-2 tabular-nums hover:text-ink"
      >
        {steps.open ? <ChevronDown className="size-3.5" aria-hidden /> : <ChevronRight className="size-3.5" aria-hidden />}
        {count}
      </button>,
    );
  }
  if (features.cost && item.cost) facts.push(<span key="cost" className="text-chip text-ink-2 tabular-nums">{formatMoney(item.cost.minor, item.cost.currency, props.locale)}</span>);
  if (item.comments.length > 0) facts.push(<span key="comments" className="text-chip text-ink-2 tabular-nums">{countWords(item.comments.length, w.checklist.comments)}</span>);
  const reminded = props.reminders?.[item.id]?.length ?? 0;
  if (reminded > 0)
    facts.push(
      <span key="reminders" className="inline-flex items-center text-chip text-ink-2" data-task-reminded>
        <Bell className="size-3.5" aria-label={w.reminders?.heading} />
      </span>,
    );
  const minutes = props.time?.minutes[item.id] ?? 0;
  if (minutes > 0)
    facts.push(
      <span key="time" className="inline-flex items-center gap-1 text-chip text-ink-2 tabular-nums" data-task-minutes>
        <Clock className="size-3.5" aria-hidden />
        {formatDuration(minutes)}
      </span>,
    );
  const from = props.sources?.[item.id];
  if (from)
    facts.push(
      <AdminLink key="from" href={from.href} className="text-chip text-ink-2 underline underline-offset-2" data-task-source>
        {from.text}
      </AdminLink>,
    );
  const about = props.customers?.links[item.id];
  if (about) facts.push(<LinkFact key="customer" link={about} Icon={UserRound} kind="customer" />);
  const deal = props.deals?.[item.id];
  if (deal) facts.push(<LinkFact key="deal" link={deal} Icon={Handshake} kind="deal" />);
  return facts.length > 0 ? <span className="flex flex-wrap items-center gap-x-3 gap-y-1">{facts}</span> : null;
}

/** Who or what a task is about, on its row: the customer (P4.7) or the deal (D910), a link to their page. */
function LinkFact({ link, Icon, kind }: { link: { text: string; href: string }; Icon: LucideIcon; kind: "customer" | "deal" }) {
  return (
    <AdminLink href={link.href} className="inline-flex items-center gap-1 text-chip text-ink-2 underline underline-offset-2" {...{ [`data-task-${kind}`]: "" }}>
      <Icon className="size-3.5" aria-hidden />
      {link.text}
    </AdminLink>
  );
}

function ItemRow({
  item,
  done,
  sortable,
  target,
  selecting,
  selected,
  onSelect,
  onDone,
  onSkip,
  onOpen,
  canChange,
  words,
  skipWords,
  children,
}: {
  item: ViewItem;
  done: boolean;
  sortable: boolean;
  /** Where a dragged subtask would land (D1039): drawn as the target. */
  target: boolean;
  selecting: boolean;
  selected: boolean;
  onSelect: () => void;
  onDone: (done: boolean) => void;
  /** A repeating task's skip of this time, where it may be skipped. */
  onSkip?: () => void;
  onOpen: () => void;
  canChange: boolean;
  words: ChecklistWords["checklist"];
  skipWords: Pick<ChecklistWords["repeat"], "skip" | "skipLabel">;
  children: ReactNode;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: `item:${item.id}`, disabled: !sortable });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-start gap-3 border-b border-line px-3 py-2.5 last:border-b-0 ${isDragging ? "relative z-10 bg-card shadow-lg" : ""} ${target ? "ring-2 ring-brand ring-inset" : ""}`}
    >
      {sortable && (
        <DragHandle handle={setActivatorNodeRef} {...attributes} {...listeners} label={fillWords(words.drag, { title: item.title })} className="mt-0.5" />
      )}
      {selecting ? (
        <input type="checkbox" checked={selected} onChange={onSelect} aria-label={fillWords(words.select, { title: item.title })} className="mt-1 size-4 shrink-0 accent-brand" />
      ) : (
        <input
          type="checkbox"
          checked={done}
          disabled={!canChange}
          onChange={(e) => onDone(e.target.checked)}
          aria-label={fillWords(words.tick, { title: item.title })}
          className="mt-1 size-4 shrink-0 accent-brand"
        />
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1">
        <button
          type="button"
          onClick={onOpen}
          aria-label={fillWords(words.edit, { title: item.title })}
          className={`text-left text-body underline-offset-2 hover:underline ${done ? "text-muted line-through" : "text-ink"}`}
        >
          {item.title}
        </button>
        {children}
      </span>
      {onSkip && (
        <Button kind="quiet" size="dense" aria-label={fillWords(skipWords.skipLabel, { title: item.title })} onClick={onSkip} className="shrink-0">
          {skipWords.skip}
        </Button>
      )}
    </li>
  );
}

function SectionRow({
  section,
  folded,
  count,
  onFold,
  canChange,
  words,
  run,
}: {
  section: { id: string; title: string };
  folded: boolean;
  count: number;
  onFold: () => void;
  canChange: boolean;
  words: ChecklistWords;
  run: ReturnType<typeof useAct>["run"];
}) {
  const w = words.checklist;
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: `section:${section.id}`, disabled: !canChange });
  const [renaming, setRenaming] = useState<string | null>(null);
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`flex items-center gap-3 border-b border-line bg-sunken px-3 py-2 last:border-b-0 ${isDragging ? "relative z-10 shadow-lg" : ""}`}
    >
      {canChange && (
        <DragHandle handle={setActivatorNodeRef} {...attributes} {...listeners} label={fillWords(w.drag, { title: section.title })} />
      )}
      {renaming === null ? (
        <button
          type="button"
          aria-expanded={!folded}
          aria-label={fillWords(folded ? w.unfold : w.fold, { title: section.title })}
          onClick={onFold}
          className="flex min-w-0 flex-1 items-center gap-2 text-left text-body-strong text-ink"
        >
          {folded ? <ChevronRight className="size-4 shrink-0" aria-hidden /> : <ChevronDown className="size-4 shrink-0" aria-hidden />}
          <span className="truncate">{section.title}</span>
          {folded && count > 0 && <span className="text-muted tabular-nums">{count}</span>}
        </button>
      ) : (
        <form
          className="flex min-w-0 flex-1 gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (renaming.trim()) run({ op: "section.rename", id: section.id, title: renaming }, (answer) => answer.ok && setRenaming(null));
          }}
        >
          <TextInput aria-label={w.sectionTitle} value={renaming} onChange={(e) => setRenaming(e.target.value)} maxLength={120} autoFocus dense full />
          <Button type="submit" size="dense" disabled={!renaming.trim()}>
            {words.save}
          </Button>
          <Button kind="quiet" size="dense" onClick={() => setRenaming(null)}>
            {words.cancel}
          </Button>
        </form>
      )}
      {canChange && renaming === null && (
        <span className="flex shrink-0 items-center gap-1">
          <Button kind="icon" size="dense" aria-label={fillWords(w.renameSection, { title: section.title })} onClick={() => setRenaming(section.title)}>
            <Pencil />
          </Button>
          <ConfirmButton
            kind="icon"
            size="dense"
            aria-label={fillWords(w.deleteSection, { title: section.title })}
            question={fillWords(w.deleteSectionConfirm, { title: section.title })}
            confirm={words.delete}
            action={() => run({ op: "section.delete", id: section.id })}
            icon={<Trash2 />}
          />
        </span>
      )}
    </li>
  );
}

/** A subtask under its opened task (D1039): ticked here, and dragged by its handle within the task or onto another task of the list. */
function SortableStep({ step, canChange, onTick, words }: { step: ViewStep; canChange: boolean; onTick: (done: boolean) => void; words: ChecklistWords }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: subtaskDragId(step.id) });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`flex items-center gap-2 ${isDragging ? "opacity-40" : ""}`}>
      <DragHandle handle={setActivatorNodeRef} {...attributes} {...listeners} label={fillWords(words.checklist.drag, { title: step.title })} />
      <StepBody step={step} canChange={canChange} onTick={onTick} words={words} />
    </li>
  );
}

function StepBody({ step, canChange, onTick, words }: { step: ViewStep; canChange: boolean; onTick: (done: boolean) => void; words: ChecklistWords }) {
  return (
    <>
      <input
        type="checkbox"
        checked={step.done}
        disabled={!canChange}
        onChange={(e) => onTick(e.target.checked)}
        aria-label={fillWords(words.item.subtaskDone, { title: step.title })}
        className="size-3.5 shrink-0 accent-brand"
      />
      <span className={`min-w-0 truncate text-sm ${step.done ? "text-muted line-through" : "text-ink-2"}`}>{step.title}</span>
    </>
  );
}
