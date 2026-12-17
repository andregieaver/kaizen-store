"use client";

import { ArrowUpRight, Star, Trash2 } from "lucide-react";
import { useState } from "react";

import { Modal } from "@/components/admin/modal";
import { Button } from "@/components/admin/ui/button";
import { ConfirmButton } from "@/components/admin/ui/confirm-button";
import { Field, Select, TextInput } from "@/components/admin/ui/field";
import { TextArea } from "@/components/admin/ui/field";
import { fillWords } from "@/lib/admin-fill";
import type { AdminLang } from "@/lib/admin-lang";
import type { ProjectsMessages } from "@/lib/admin-messages/projects.en";
import { minorUnitDigits } from "@/lib/money";
import { instantOf, whenFields } from "@/lib/projects-dates";
import type { ChecklistFeatures } from "@/lib/projects-features";
import { PRIORITIES, type Priority, type ProjectColour, type StatusBucket } from "@/lib/projects-model";
import type { Recurrence } from "@/lib/projects-recurrence";

import { ItemComments, type EditorComment } from "./item-comments";
import { StatusNoteAdd, StatusNoteHistory, type EditorStatusNote } from "./item-status-notes";
import { TaskCustomer, type TaskCustomerChoice, type TaskCustomerValue } from "./task-customer";
import { TaskReminders, type ReminderView } from "./task-reminders";
import { TaskTime, type TaskTimeFacts } from "./task-time";
import { ColourDot } from "./parts";
import { draftOf, RepeatField, ruleOf } from "./repeat-field";
import { Toggle } from "./toggle";
import { useAct, type ProjectsAct } from "./use-act";

export type EditorItem = {
  id: string;
  title: string;
  description: string | null;
  done: boolean;
  archived: boolean;
  statusId: string | null;
  assignedTo: string | null;
  startAt: string | null;
  dueAt: string | null;
  allDay: boolean | null;
  priority: Priority | null;
  blockedReason: string | null;
  blockedByItemId: string | null;
  cost: { minor: number; currency: string } | null;
  recurrence: Recurrence | null;
  categoryId: string | null;
  tagIds: string[];
  /** The customer it is about (P4.7). */
  customerId: string | null;
  subtasks: { id: string; title: string; done: boolean; isGoal: boolean }[];
  comments: EditorComment[];
  /** Its newest status update (D1037), the line under its title. */
  statusNote: { body: string; at: string } | null;
  /** Every status update on it (D1037), newest first. */
  statusNotes: EditorStatusNote[];
};

/** The words of a task's time (D904 P8.3d), given only on a list whose time goes to a Work assignment. */
export type TimeWords = Partial<Pick<ProjectsMessages, "work" | "fieldProblems" | "reminders">>;
export type EditorWords = Pick<ProjectsMessages, "item" | "repeat" | "priorities" | "cancel" | "save" | "delete" | "none" | "nobody"> & TimeWords;

/**
 * A task's editor (D903, Life's `edit-checklist-item-modal.tsx`): its title and notes always, and the fields its list uses (`features`) in
 * the order Life shows them. Save sends what changed; a subtask's change is sent at once. Dates are typed in the store's zone, a day alone
 * meaning the day as a whole.
 */
export function ItemEditor({
  item,
  features,
  statuses,
  labels,
  me,
  team,
  others,
  timeZone,
  currency,
  locale,
  lang,
  words,
  act,
  canChange,
  time,
  reminders,
  customer,
  onClose,
}: {
  item: EditorItem;
  features: ChecklistFeatures;
  statuses: { id: string; name: string; colour: ProjectColour; bucket: StatusBucket }[];
  /** The store's categories and tags (P4.6). */
  labels: { id: string; kind: "category" | "tag"; name: string; colour: ProjectColour }[];
  /** Who is looking: their own comments are theirs to change. */
  me: string;
  team: { id: string; name: string }[];
  /** The list's other tasks, one of which this one may wait for. */
  others: { id: string; title: string }[];
  timeZone: string;
  currency: string;
  locale: string;
  lang: AdminLang;
  words: EditorWords;
  act: ProjectsAct;
  canChange: boolean;
  /** Its time, on a list whose time goes to a Work assignment (D904 P8.3d). */
  time?: TaskTimeFacts;
  /** Its reminders (P4.3); none drawn when the page gives none. */
  reminders?: ReminderView[];
  /** The customer it is about and how to find another (P4.7); given only to a person who may read customers. */
  customer?: { value: TaskCustomerValue | null; find: (query: string) => Promise<TaskCustomerChoice[]> };
  onClose: () => void;
}) {
  const w = words.item;
  const { run, pending, said } = useAct(act);
  const start = whenFields(item.startAt, item.allDay, timeZone);
  const due = whenFields(item.dueAt, item.allDay, timeZone);
  const digits = minorUnitDigits(item.cost?.currency ?? currency);
  const [title, setTitle] = useState(item.title);
  const [description, setDescription] = useState(item.description ?? "");
  const [statusId, setStatusId] = useState(item.statusId ?? "");
  const [priority, setPriority] = useState<string>(item.priority ?? "");
  const [assignedTo, setAssignedTo] = useState(item.assignedTo ?? "");
  const [startDay, setStartDay] = useState(start.day);
  const [startTime, setStartTime] = useState(start.time);
  const [dueDay, setDueDay] = useState(due.day);
  const [dueTime, setDueTime] = useState(due.time);
  const [cost, setCost] = useState(item.cost ? (item.cost.minor / 10 ** digits).toFixed(digits) : "");
  const [blockedReason, setBlockedReason] = useState(item.blockedReason ?? "");
  const [blockedBy, setBlockedBy] = useState(item.blockedByItemId ?? "");
  const [newStep, setNewStep] = useState("");
  const [categoryId, setCategoryId] = useState(item.categoryId ?? "");
  const [tagIds, setTagIds] = useState(item.tagIds);
  const [about, setAbout] = useState(customer?.value ?? null);
  // The customer field: on a list that uses it, for a person who may read customers.
  const withCustomer = features.contacts && customer !== undefined;
  const categories = labels.filter((l) => l.kind === "category");
  const tags = labels.filter((l) => l.kind === "tag");
  const [repeat, setRepeat] = useState(() => draftOf(item.recurrence));
  // Status updates (D1037) get a tab of their own: the task's fields, and its history of where it stood.
  const [tab, setTab] = useState<"details" | "notes">("details");
  const tabs = features.statusUpdates;
  const rule = ruleOf(repeat, item.recurrence);
  // Sent only when it changed: a task given a rule is open again.
  const ruleChanged = JSON.stringify(rule) !== JSON.stringify(ruleOf(draftOf(item.recurrence), item.recurrence));

  const save = () => {
    const startAt = instantOf(startDay, startTime, timeZone);
    const dueAt = instantOf(dueDay, dueTime, timeZone);
    const amount = Number(cost.replace(",", "."));
    run(
      {
        op: "item.update",
        id: item.id,
        patch: {
          title,
          description,
          ...(features.status && { statusId: statusId || null, blockedReason, blockedByItemId: blockedBy || null }),
          ...(features.priority && { priority: (priority || null) as Priority | null }),
          ...(features.assignment && { assignedTo: assignedTo || null }),
          ...(features.startDate && { startAt: startAt.at ?? "" }),
          ...(features.dueDate && { dueAt: dueAt.at ?? "" }),
          // A task is a whole day when its dates say no time.
          ...((features.startDate || features.dueDate) && { allDay: (dueAt.at ? dueAt.allDay : startAt.allDay) ?? null }),
          ...(features.cost && { cost: cost.trim() && Number.isFinite(amount) ? { minor: Math.round(amount * 10 ** digits), currency: item.cost?.currency ?? currency } : null }),
          ...(features.recurrence && ruleChanged && { recurrence: rule }),
          ...(features.category && categories.length > 0 && { categoryId: categoryId || null }),
          ...(features.tags && tags.length > 0 && { tagIds }),
          ...(withCustomer && (about?.id ?? null) !== item.customerId && { customerId: about?.id ?? null }),
        },
      },
      (answer) => answer.ok && onClose(),
    );
  };

  const addStep = () => {
    const text = newStep.trim();
    if (!text) return;
    run({ op: "subtask.add", itemId: item.id, title: text }, (answer) => answer.ok && setNewStep(""));
  };

  return (
    <Modal
      open
      wide
      onClose={onClose}
      title={w.title}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            {canChange && (
              <ConfirmButton
                kind="danger"
                question={fillWords(w.deleteConfirm, { title: item.title })}
                confirm={words.delete}
                action={() => run({ op: "item.delete", ids: [item.id] }, (answer) => answer.ok && onClose())}
              >
                {w.deleteItem}
              </ConfirmButton>
            )}
            {canChange && (
              <Button kind="quiet" onClick={() => run({ op: "item.archive", ids: [item.id], archived: !item.archived }, (answer) => answer.ok && onClose())}>
                {item.archived ? w.unarchive : w.archive}
              </Button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button kind="quiet" onClick={onClose}>
              {words.cancel}
            </Button>
            {canChange && (
              <Button kind="main" onClick={save} disabled={pending || !title.trim()} aria-busy={pending}>
                {words.save}
              </Button>
            )}
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4 p-5">
        {tabs && (
          <div
            role="tablist"
            aria-label={w.title}
            className="flex gap-1 border-b border-line"
            onKeyDown={(e) => {
              // The arrows move between the two tabs, as a tab list's do.
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              e.preventDefault();
              const next = tab === "details" ? "notes" : "details";
              setTab(next);
              document.getElementById(`tab-${next}-${item.id}`)?.focus();
            }}
          >
            {(
              [
                ["details", w.tabDetails],
                ["notes", fillWords(w.tabStatusNotes, { n: item.statusNotes.length })],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                id={`tab-${key}-${item.id}`}
                type="button"
                role="tab"
                aria-selected={tab === key}
                aria-controls={`panel-${key}-${item.id}`}
                tabIndex={tab === key ? 0 : -1}
                onClick={() => setTab(key)}
                className="-mb-px min-h-10 border-b-2 border-transparent px-3 text-body text-ink-2 aria-selected:border-brand aria-selected:text-ink"
              >
                {label}
              </button>
            ))}
          </div>
        )}
        {tabs && (
          <div id={`panel-notes-${item.id}`} role="tabpanel" aria-labelledby={`tab-notes-${item.id}`} hidden={tab !== "notes"}>
            <StatusNoteHistory notes={item.statusNotes} me={me} canChange={canChange} timeZone={timeZone} lang={lang} words={w} deleteWord={words.delete} run={run} />
          </div>
        )}
        {/* Kept drawn while the other tab is shown, hidden, so nothing typed here is lost by looking at the history. */}
        <div
          className="flex flex-col gap-4"
          {...(tabs && { id: `panel-details-${item.id}`, role: "tabpanel", "aria-labelledby": `tab-details-${item.id}`, hidden: tab !== "details" })}
        >
          <Field label={w.name} required>
            {(control) => <TextInput {...control} value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} disabled={!canChange} full />}
          </Field>
          <Field label={w.description}>
            {(control) => <TextArea {...control} value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={10000} disabled={!canChange} full />}
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            {features.status && (
              <Field label={w.status}>
                {(control) => (
                  <Select {...control} value={statusId} onChange={(e) => setStatusId(e.target.value)} disabled={!canChange} full>
                    <option value="">{w.noStatus}</option>
                    {statuses.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            {features.priority && (
              <Field label={w.priority}>
                {(control) => (
                  <Select {...control} value={priority} onChange={(e) => setPriority(e.target.value)} disabled={!canChange} full>
                    <option value="">{words.none}</option>
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {words.priorities[p]}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            {features.statusUpdates && canChange && (
              <div className="sm:col-span-2">
                <StatusNoteAdd itemId={item.id} words={w} run={run} pending={pending} />
              </div>
            )}
            {features.assignment && (
              <Field label={w.assignee}>
                {(control) => (
                  <Select {...control} value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} disabled={!canChange} full>
                    <option value="">{words.nobody}</option>
                    {team.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            {withCustomer && customer && <TaskCustomer value={about} onChange={setAbout} find={customer.find} words={w} disabled={!canChange} />}
            {features.cost && (
              <Field label={`${w.cost} (${item.cost?.currency ?? currency})`}>
                {(control) => <TextInput {...control} value={cost} onChange={(e) => setCost(e.target.value)} inputMode="decimal" disabled={!canChange} full />}
              </Field>
            )}
            {features.startDate && (
              <DayAndTime label={w.startAt} day={startDay} time={startTime} onDay={setStartDay} onTime={setStartTime} disabled={!canChange} />
            )}
            {features.dueDate && <DayAndTime label={w.dueAt} day={dueDay} time={dueTime} onDay={setDueDay} onTime={setDueTime} disabled={!canChange} />}
            {features.recurrence && <RepeatField draft={repeat} onChange={setRepeat} words={words.repeat} locale={locale} disabled={!canChange} />}
            {features.category && categories.length > 0 && (
              <Field label={w.category}>
                {(control) => (
                  <Select {...control} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} disabled={!canChange} full>
                    <option value="">{w.noCategory}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            )}
            {features.tags && tags.length > 0 && (
              <div role="group" aria-label={w.tags} className="flex flex-wrap items-center gap-1.5 sm:col-span-2">
                <span className="text-sm font-medium text-ink">{w.tags}</span>
                {tags.map((t) => (
                  <Toggle key={t.id} on={tagIds.includes(t.id)} disabled={!canChange} onClick={() => setTagIds((ids) => (ids.includes(t.id) ? ids.filter((x) => x !== t.id) : [...ids, t.id]))}>
                    <ColourDot colour={t.colour} size="size-2" />
                    {t.name}
                  </Toggle>
                ))}
              </div>
            )}
            {(features.category || features.tags) && labels.length === 0 && <p className="text-sm text-muted sm:col-span-2">{w.labelsWhere}</p>}
            {features.status && (
              <>
                <Field label={w.blockedReason} hint={w.blockedReasonHint}>
                  {(control) => <TextInput {...control} value={blockedReason} onChange={(e) => setBlockedReason(e.target.value)} maxLength={500} disabled={!canChange} full />}
                </Field>
                <Field label={w.blockedBy}>
                  {(control) => (
                    <Select {...control} value={blockedBy} onChange={(e) => setBlockedBy(e.target.value)} disabled={!canChange} full>
                      <option value="">{words.none}</option>
                      {others.map((o) => (
                        <option key={o.id} value={o.id}>
                          {o.title}
                        </option>
                      ))}
                    </Select>
                  )}
                </Field>
              </>
            )}
          </div>
          {features.subtasks && (
            <section aria-labelledby={`steps-${item.id}`} className="flex flex-col gap-2">
              <h3 id={`steps-${item.id}`} className="text-body-strong text-ink">
                {w.subtasks}
              </h3>
              {item.subtasks.length > 0 && (
                <ul className="flex flex-col divide-y divide-line rounded-md border border-line">
                  {item.subtasks.map((step) => (
                    <li key={step.id} className="flex items-center gap-3 px-3 py-2">
                      <input
                        type="checkbox"
                        checked={step.done}
                        disabled={!canChange || pending}
                        aria-label={fillWords(w.subtaskDone, { title: step.title })}
                        onChange={(e) => run({ op: "subtask.update", id: step.id, patch: { done: e.target.checked } })}
                        className="size-4 shrink-0 accent-brand"
                      />
                      <span className={`min-w-0 flex-1 truncate text-body ${step.done ? "text-muted line-through" : "text-ink"}`}>{step.title}</span>
                      {step.isGoal && <span className="text-chip text-ink-2">{w.goal}</span>}
                      {canChange && (
                        <span className="flex shrink-0 items-center gap-1">
                          <Button kind="icon" size="dense" aria-label={fillWords(w.goalOn, { title: step.title })} aria-pressed={step.isGoal} onClick={() => run({ op: "subtask.update", id: step.id, patch: { isGoal: !step.isGoal } })}>
                            <Star />
                          </Button>
                          <Button kind="icon" size="dense" aria-label={fillWords(w.promote, { title: step.title })} onClick={() => run({ op: "subtask.promote", id: step.id })}>
                            <ArrowUpRight />
                          </Button>
                          <Button kind="icon" size="dense" aria-label={fillWords(w.deleteSubtask, { title: step.title })} onClick={() => run({ op: "subtask.delete", id: step.id })}>
                            <Trash2 />
                          </Button>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {canChange && (
                <form
                  className="flex gap-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    addStep();
                  }}
                >
                  <TextInput aria-label={w.addSubtask} value={newStep} onChange={(e) => setNewStep(e.target.value)} maxLength={500} full />
                  <Button type="submit" disabled={pending || !newStep.trim()}>
                    {w.addSubtask}
                  </Button>
                </form>
              )}
            </section>
          )}
          {reminders && words.reminders && (
            <TaskReminders
              itemId={item.id}
              dueAt={item.dueAt}
              reminders={reminders}
              canChange={canChange}
              timeZone={timeZone}
              lang={lang}
              locale={locale}
              words={{ reminders: words.reminders, repeat: words.repeat }}
              run={run}
              pending={pending}
            />
          )}
          {time && words.work && words.fieldProblems && (
            <TaskTime itemId={item.id} facts={time} words={words.work} fieldWords={words.fieldProblems} run={run} pending={pending} />
          )}
          <ItemComments
            itemId={item.id}
            comments={item.comments}
            me={me}
            canChange={canChange}
            timeZone={timeZone}
            lang={lang}
            words={w}
            delete={words.delete}
            save={words.save}
            cancel={words.cancel}
            run={run}
            pending={pending}
          />
        </div>
        <p role="status" aria-live="polite" className="text-sm text-danger-text">
          {said}
        </p>
      </div>
    </Modal>
  );
}

/** A day and an optional time, in the store's zone. */
function DayAndTime({ label, day, time, onDay, onTime, disabled }: { label: string; day: string; time: string; onDay: (v: string) => void; onTime: (v: string) => void; disabled: boolean }) {
  return (
    <Field label={label}>
      {(control) => (
        <span className="flex gap-2">
          <TextInput {...control} type="date" value={day} onChange={(e) => onDay(e.target.value)} disabled={disabled} full />
          <TextInput type="time" aria-label={label} value={time} onChange={(e) => onTime(e.target.value)} disabled={disabled || !day} />
        </span>
      )}
    </Field>
  );
}
