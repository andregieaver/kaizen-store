import { sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { closeDb, db } from "@/db/client";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ cacheLife: () => {}, cacheTag: () => {}, updateTag: () => {}, revalidateTag: () => {}, refresh: () => {} }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => {}, delete: () => {} }), headers: async () => new Headers() }));

const projects = await import("./projects");
const lists = await import("./projects-lists");
const items = await import("./projects-items");
const statuses = await import("./projects-statuses");
const repeat = await import("./projects-repeat");
const labels = await import("./projects-labels");
const comments = await import("./projects-comments");
const sources = await import("./projects-sources");
const dealProjects = await import("./projects-deals");
const tools = await import("./projects-tools");
const work = await import("./projects-work");
const notices = await import("./projects-notices");
const reminders = await import("./projects-reminders");
const statusNotes = await import("./projects-status-notes");
const attention = await import("./attention");
const { dayIn, addCalendarDays, noonOf } = await import("@/lib/work-dates");
const { newStore } = await import("./inventory-test-support");

type TestStore = Awaited<ReturnType<typeof newStore>>;

/**
 * Projects and checklists (D903) through the server, against a real database. What is held: the store's default statuses are made once in
 * the words given; a list is plain until Advanced, and a field switched off is stored and its data kept; items go to the end, a ticked one
 * sinks below the open ones but in a routine; items and sections share one order; a list's own statuses copy the store's and carry its items
 * along, and going back moves them home; a status moved to the done bucket ticks its items; a project's stages and lists, the home project,
 * and a stage only for an item of the project; another store's rows are not found, and a member who may only read changes nothing.
 */

let store: TestStore;
let other: TestStore;

const NAMES = { todo: "To do", doing: "In progress", done: "Done", archived: "Archived" };

beforeAll(async () => {
  store = await newStore("projects");
  other = await newStore("projects-other");
  await statuses.ensureDefaultStatuses(store.storeId, NAMES);
  await statuses.ensureDefaultStatuses(other.storeId, NAMES);
});

afterAll(async () => {
  await closeDb();
});

function ok<T extends object>(result: { ok: true } & T): T;
function ok<T extends object>(result: ({ ok: true } & T) | { ok: false; problem: string }): T;
function ok<T extends object>(result: ({ ok: true } & T) | { ok: false; problem: string }): T {
  if (!result.ok) throw new Error(`refused: ${result.problem}`);
  return result;
}

const detail = async (id: string) => {
  const found = await lists.checklistDetail(store.storeId, id, store.accountId);
  if (!found) throw new Error("no list");
  return found;
};

describe("the store's default statuses", () => {
  it("are made once, in the words given, and never renamed by a second visit", async () => {
    await statuses.ensureDefaultStatuses(store.storeId, { todo: "Å gjøre", doing: "Pågår", done: "Ferdig", archived: "Arkivert" });
    const mine = await statuses.statusesOf(store.storeId, "checklist", null);
    expect(mine.map((s) => s.name)).toEqual(["To do", "In progress", "Done", "Archived"]);
    expect((await statuses.statusesOf(store.storeId, "project", null)).map((s) => s.bucket)).toEqual(["active", "active", "done", "archived"]);
  });
});

describe("a checklist", () => {
  it("is plain until Advanced, and keeps a hidden field's data", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Opening the shop" }));
    expect((await detail(id)).features.dueDate).toBe(false);
    ok(await lists.setChecklistMode(store.member, id, { isAdvanced: true, features: { cost: false } }));
    const advanced = await detail(id);
    expect(advanced.features).toMatchObject({ dueDate: true, cost: false });
    const { id: itemId } = ok(await items.addItem(store.member, id, { title: "Paint the sign", cost: { minor: 49900, currency: "NOK" } }));
    ok(await lists.setChecklistMode(store.member, id, { isAdvanced: false }));
    const plain = await detail(id);
    const item = plain.entries.find((e) => e.kind === "item" && e.item.id === itemId);
    expect(item?.kind === "item" && item.item.cost).toEqual({ minor: 49900, currency: "NOK" });
  });

  it("puts new items at the end, sinks a ticked one, and keeps a routine's order", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Packing" }));
    ok(await items.addItems(store.member, id, ["Boxes", "Tape", "  ", "Labels"]));
    const [boxes, tape] = (await detail(id)).entries.flatMap((e) => (e.kind === "item" ? [e.item] : []));
    ok(await items.setItemDone(store.member, boxes.id, true));
    const after = await detail(id);
    expect(after.entries.flatMap((e) => (e.kind === "item" ? [e.item.title] : []))).toEqual(["Tape", "Labels"]);
    expect(after.done.map((i) => i.title)).toEqual(["Boxes"]);
    expect(after.done[0].statusId).toBe((await statuses.statusesOf(store.storeId, "checklist", null)).find((s) => s.slug === "done")?.id);

    const { id: routine } = ok(await lists.createChecklist(store.member, { title: "Closing up" }));
    ok(await lists.setChecklistMode(store.member, routine, { isRoutine: true }));
    ok(await items.addItems(store.member, routine, ["Lights", "Till", "Door"]));
    const [lights] = (await detail(routine)).entries.flatMap((e) => (e.kind === "item" ? [e.item] : []));
    ok(await items.setItemDone(store.member, lights.id, true));
    const kept = await detail(routine);
    expect(kept.done[0].sortOrder).toBe(lights.sortOrder);
    expect(ok(await lists.resetChecklist(store.member, routine)).reset).toBe(1);
    void tape;
  });

  it("orders items and sections in one sequence, and folds for the person only", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Launch" }));
    ok(await items.addItems(store.member, id, ["Photos", "Texts"]));
    const { id: before } = ok(await items.addSection(store.member, id, "Before the launch"));
    const [photos, texts] = (await detail(id)).entries.flatMap((e) => (e.kind === "item" ? [e.item] : []));
    ok(
      await items.reorderEntries(store.member, id, [
        { kind: "section", id: before },
        { kind: "item", id: texts.id },
        { kind: "item", id: photos.id },
      ]),
    );
    expect((await detail(id)).entries.map((e) => (e.kind === "section" ? `# ${e.section.title}` : e.item.title))).toEqual(["# Before the launch", "Texts", "Photos"]);
    ok(await lists.setFold(store.member, id, before, true));
    ok(await lists.setFold(store.member, id, null, true));
    expect((await detail(id)).folds.sort()).toEqual([before, "done"].sort());
    ok(await lists.setFold(store.member, id, null, false));
    expect((await detail(id)).folds).toEqual([before]);
  });

  it("moves, archives, gives a status to and deletes items in bulk", async () => {
    const { id: from } = ok(await lists.createChecklist(store.member, { title: "Inbox" }));
    const { id: to } = ok(await lists.createChecklist(store.member, { title: "This week" }));
    ok(await items.addItems(store.member, from, ["One", "Two", "Three"]));
    const ids = (await detail(from)).entries.flatMap((e) => (e.kind === "item" ? [e.item.id] : []));
    expect(ok(await items.moveItems(store.member, ids.slice(0, 2), to)).changed).toBe(2);
    const done = (await statuses.statusesOf(store.storeId, "checklist", null)).find((s) => s.slug === "done");
    expect(ok(await items.setItemsStatus(store.member, ids.slice(0, 2), done?.id ?? null)).changed).toBe(2);
    expect((await detail(to)).done).toHaveLength(2);
    expect(ok(await items.setItemArchived(store.member, [ids[2]], true)).changed).toBe(1);
    expect((await detail(from)).archived).toBe(1);
    expect(ok(await items.deleteItems(store.member, ids)).changed).toBe(3);
  });

  it("keeps subtasks with their item, and promotes one to an item right after it", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Photoshoot" }));
    ok(await items.addItems(store.member, id, ["Book the studio", "Edit"]));
    const [studio] = (await detail(id)).entries.flatMap((e) => (e.kind === "item" ? [e.item] : []));
    const { id: step } = ok(await items.addSubtask(store.member, studio.id, { title: "Ask for a quote", isGoal: true }));
    ok(await items.updateSubtask(store.member, step, { done: true }));
    expect((await detail(id)).entries.find((e) => e.kind === "item" && e.item.id === studio.id)).toMatchObject({ item: { subtasks: [{ done: true, isGoal: true }] } });
    const { id: second } = ok(await items.addSubtask(store.member, studio.id, { title: "Pick a date" }));
    ok(await items.promoteSubtask(store.member, second));
    expect((await detail(id)).entries.flatMap((e) => (e.kind === "item" ? [e.item.title] : []))).toEqual(["Book the studio", "Pick a date", "Edit"]);
  });

  it("moves a subtask to another task of its list at the place given, never to another list's (D1039)", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Moving house" }));
    ok(await items.addItems(store.member, id, ["Pack", "Clean"]));
    const [pack, clean] = (await detail(id)).entries.flatMap((e) => (e.kind === "item" ? [e.item] : []));
    const { id: boxes } = ok(await items.addSubtask(store.member, pack.id, { title: "Boxes" }));
    const { id: books } = ok(await items.addSubtask(store.member, pack.id, { title: "Books" }));
    const { id: oven } = ok(await items.addSubtask(store.member, clean.id, { title: "Oven" }));
    ok(await items.updateSubtask(store.member, books, { done: true }));
    ok(await items.moveSubtaskToItem(store.member, books, clean.id, [books, oven]));
    const stepsOf = async (itemId: string) => {
      const entry = (await detail(id)).entries.find((e) => e.kind === "item" && e.item.id === itemId);
      return entry?.kind === "item" ? entry.item.subtasks.map((s) => [s.title, s.done]) : [];
    };
    expect(await stepsOf(pack.id)).toEqual([["Boxes", false]]);
    expect(await stepsOf(clean.id)).toEqual([
      ["Books", true],
      ["Oven", false],
    ]);
    // An order that leaves one out or names a stranger is refused, and nothing moves.
    expect(await items.moveSubtaskToItem(store.member, boxes, clean.id, [boxes, books])).toMatchObject({ ok: false, problem: "invalid" });
    expect(await items.moveSubtaskToItem(store.member, boxes, clean.id, [boxes, books, oven, pack.id])).toMatchObject({ ok: false, problem: "invalid" });
    expect(await stepsOf(pack.id)).toEqual([["Boxes", false]]);
    // Another list's task, or another store's, is not found.
    const { id: elsewhere } = ok(await lists.createChecklist(store.member, { title: "Elsewhere" }));
    const { id: far } = ok(await items.addItem(store.member, elsewhere, { title: "Far" }));
    expect(await items.moveSubtaskToItem(store.member, boxes, far, [boxes])).toMatchObject({ ok: false, problem: "not_found" });
    expect(await items.moveSubtaskToItem(other.member, boxes, clean.id, [boxes, books, oven])).toMatchObject({ ok: false, problem: "not_found" });
    expect(await stepsOf(pack.id)).toEqual([["Boxes", false]]);
  });
});

describe("a checklist's view (D1040)", () => {
  it("is each person's own: a list until they set a board, kept by their copy, never another store's", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Sprint" }));
    expect((await detail(id)).view).toBe("list");
    ok(await lists.setChecklistView(store.member, id, "board"));
    ok(await lists.setChecklistView(store.member, id, "board"));
    expect((await detail(id)).view).toBe("board");
    // A teammate who may only read still sees the list, and chooses for themselves.
    const teammate = { ...store.member, account: { ...store.member.account, id: other.accountId }, role: "admin" as const, permissions: ["projects:read"] };
    const seenBy = async () => (await lists.checklistDetail(store.storeId, id, other.accountId))?.view;
    expect(await seenBy()).toBe("list");
    ok(await lists.setChecklistView(teammate, id, "board"));
    expect(await seenBy()).toBe("board");
    ok(await lists.setChecklistView(teammate, id, "list"));
    expect(await seenBy()).toBe("list");
    expect((await detail(id)).view).toBe("board");
    // The copier's board comes with the copy; nobody else's does.
    const { id: copy } = ok(await lists.duplicateChecklist(store.member, id, "Sprint 2"));
    expect((await detail(copy)).view).toBe("board");
    expect((await lists.checklistDetail(store.storeId, copy, other.accountId))?.view).toBe("list");
    // Another store's member does not find the list.
    expect(await lists.setChecklistView(other.member, id, "board")).toMatchObject({ ok: false, problem: "not_found" });
    ok(await lists.setChecklistView(store.member, id, "list"));
    expect((await detail(id)).view).toBe("list");
  });

  it("adds a task in a board's column with that status", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Board adds" }));
    ok(await lists.setChecklistMode(store.member, id, { isAdvanced: true }));
    const doing = (await detail(id)).statuses.find((s) => s.slug === "doing");
    const { id: task } = ok(await items.addItem(store.member, id, { title: "Write the copy", statusId: doing?.id }));
    const entry = (await detail(id)).entries.find((e) => e.kind === "item" && e.item.id === task);
    expect(entry?.kind === "item" && entry.item.statusId).toBe(doing?.id);
  });
});

describe("a task's status updates (D1037)", () => {
  it("adds one sentence, shows the newest with the list and its history newest first, and lets only who wrote one delete it", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Website" }));
    ok(await lists.setChecklistMode(store.member, id, { isAdvanced: true }));
    const { id: itemId } = ok(await items.addItem(store.member, id, { title: "New photos" }));
    const itemOf = async () => {
      const entry = (await detail(id)).entries.find((e) => e.kind === "item" && e.item.id === itemId);
      if (entry?.kind !== "item") throw new Error("no item");
      return entry.item;
    };
    const { id: first } = ok(await statusNotes.addStatusNote(store.member, itemId, "Booked the photographer."));
    const { id: second } = ok(await statusNotes.addStatusNote(store.member, itemId, "  Shoot on\nFriday.  "));
    const item = await itemOf();
    expect(item.statusNote?.body).toBe("Shoot on Friday.");
    expect(item.statusNotes.map((n) => [n.id, n.body, n.writtenBy])).toEqual([
      [second, "Shoot on Friday.", store.accountId],
      [first, "Booked the photographer.", store.accountId],
    ]);
    expect(await statusNotes.addStatusNote(store.member, itemId, "   ")).toMatchObject({ ok: false, problem: "invalid" });
    expect(await statusNotes.addStatusNote(store.member, itemId, "x".repeat(201))).toMatchObject({ ok: false, problem: "invalid" });
    expect(await statusNotes.addStatusNote(other.member, itemId, "Not yours.")).toMatchObject({ ok: false, problem: "not_found" });
    expect(await statusNotes.deleteStatusNote(other.member, second)).toMatchObject({ ok: false, problem: "not_found" });
    ok(await statusNotes.deleteStatusNote(store.member, second));
    expect((await itemOf()).statusNote?.body).toBe("Booked the photographer.");
    ok(await statusNotes.deleteStatusNote(store.member, first));
    expect((await itemOf()).statusNote).toBeNull();
  });
});

describe("statuses of a list's own", () => {
  it("copy the store's and carry the items along, and going back moves them home", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Supplier" }));
    const { id: itemId } = ok(await items.addItem(store.member, id, { title: "Call them" }));
    const { id: waiting } = ok(await statuses.addStatus(store.member, "checklist", id, { name: "Waiting", colour: "warning", bucket: "active" }));
    const own = await detail(id);
    expect(own.ownStatuses).toBe(true);
    expect(own.statuses.map((s) => s.name)).toEqual(["To do", "In progress", "Done", "Archived", "Waiting"]);
    const item = own.entries.find((e) => e.kind === "item");
    expect(item?.kind === "item" && own.statuses.find((s) => s.id === item.item.statusId)?.scopeId).toBe(id);
    ok(await items.updateItem(store.member, itemId, { statusId: waiting }));
    ok(await statuses.useStoreStatuses(store.member, "checklist", id));
    const back = await detail(id);
    expect(back.ownStatuses).toBe(false);
    const moved = back.entries.find((e) => e.kind === "item");
    expect(moved?.kind === "item" && back.statuses.find((s) => s.id === moved.item.statusId)?.slug).toBe("todo");
  });

  it("tick their items when a status moves to the done bucket, and refuse to delete the replacement's own scope's last", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Review" }));
    const { id: review } = ok(await statuses.addStatus(store.member, "checklist", id, { name: "In review", colour: "insight", bucket: "active" }));
    const { id: itemId } = ok(await items.addItem(store.member, id, { title: "The copy", statusId: review }));
    ok(await statuses.updateStatus(store.member, "checklist", review, { name: "Approved", colour: "positive", bucket: "done" }));
    const after = (await detail(id)).done.find((i) => i.id === itemId);
    expect(after).toMatchObject({ done: true, statusId: review });
    const todo = (await detail(id)).statuses.find((s) => s.slug === "todo");
    ok(await statuses.deleteStatus(store.member, "checklist", review, todo?.id ?? ""));
    expect((await detail(id)).entries.find((e) => e.kind === "item" && e.item.id === itemId)).toBeTruthy();
    const foreign = (await statuses.statusesOf(other.storeId, "checklist", null))[0];
    expect(await statuses.deleteStatus(store.member, "checklist", foreign.id, todo?.id ?? "")).toEqual({ ok: false, problem: "not_found" });
  });

  it("reorder only their own scope", async () => {
    const defaults = await statuses.statusesOf(store.storeId, "checklist", null);
    expect(await statuses.reorderStatuses(store.member, "checklist", null, defaults.slice(1).map((s) => s.id))).toEqual({ ok: false, problem: "invalid" });
    ok(await statuses.reorderStatuses(store.member, "checklist", null, [...defaults].reverse().map((s) => s.id)));
    ok(await statuses.reorderStatuses(store.member, "checklist", null, defaults.map((s) => s.id)));
  });
});

type Detail = Awaited<ReturnType<typeof detail>>;
const itemOf = (list: Detail | null, id: string) => {
  const found = [...(list?.entries ?? []).flatMap((e) => (e.kind === "item" ? [e.item] : [])), ...(list?.done ?? [])].find((i) => i.id === id);
  if (!found) throw new Error("no item");
  return found;
};
const passTime = (id: string) => db().execute(sql`update commerce.checklist_items set next_due_at = now() - interval '1 minute' where store_id = ${store.storeId}::uuid and id = ${id}::uuid`);

describe("a repeating task (P4.1)", () => {
  it("comes back at its next time once done, its run one longer and its subtasks unticked; a missed time breaks the run", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Daily round" }));
    ok(await lists.setChecklistMode(store.member, id, { isAdvanced: true }));
    const { id: itemId } = ok(await items.addItem(store.member, id, { title: "Water the plants", recurrence: { freq: "daily", times: ["08:00"] } }));
    const { id: stepId } = ok(await items.addSubtask(store.member, itemId, { title: "The front" }));
    expect(Date.parse(itemOf(await detail(id), itemId).nextDueAt ?? "")).toBeGreaterThan(Date.now());
    ok(await items.updateSubtask(store.member, stepId, { done: true }));
    ok(await items.setItemDone(store.member, itemId, true));
    const done = itemOf(await detail(id), itemId);
    expect(done).toMatchObject({ done: true, streak: 1 });
    expect(done.lastCompletedAt).not.toBeNull();

    // Its time comes: the list's page rolls it on before it draws it.
    await passTime(itemId);
    const back = itemOf(await lists.checklistDetail(store.storeId, id, store.accountId, "Europe/Oslo"), itemId);
    expect(back).toMatchObject({ done: false, streak: 1 });
    expect(back.subtasks[0]?.done).toBe(false);
    expect(Date.parse(back.nextDueAt ?? "")).toBeGreaterThan(Date.now());

    // Its next time passes untouched: the dispatcher rolls it, the run is broken, and a second roll finds nothing.
    await passTime(itemId);
    expect((await repeat.rollOverDueTasks()).rolled).toBeGreaterThanOrEqual(1);
    expect(itemOf(await detail(id), itemId).streak).toBe(0);
    expect(await repeat.rollOver(store.storeId, "Europe/Oslo", [{ id: itemId, recurrence: back.recurrence }])).toEqual([]);
  });

  it("is skipped with its run broken, its tick is undone exactly, and taking the rule off forgets the run", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Weekly" }));
    const { id: itemId } = ok(await items.addItem(store.member, id, { title: "Count the till", recurrence: { freq: "weekly", weekdays: [1], times: ["20:00"] } }));
    ok(await items.setItemDone(store.member, itemId, true));
    await passTime(itemId);
    const open = itemOf(await lists.checklistDetail(store.storeId, id, store.accountId, "Europe/Oslo"), itemId);
    expect(open).toMatchObject({ done: false, streak: 1 });

    const moment = { doneAt: open.doneAt, skippedAt: open.skippedAt, lastCompletedAt: open.lastCompletedAt, nextDueAt: open.nextDueAt, streak: open.streak, sortOrder: open.sortOrder, statusId: open.statusId };
    ok(await items.setItemDone(store.member, itemId, true));
    expect(itemOf(await detail(id), itemId)).toMatchObject({ done: true, streak: 2 });
    ok(await items.restoreItem(store.member, itemId, moment));
    expect(itemOf(await detail(id), itemId)).toMatchObject({ done: false, streak: 1, nextDueAt: open.nextDueAt, statusId: open.statusId, sortOrder: open.sortOrder });

    ok(await items.skipItem(store.member, itemId));
    const skipped = itemOf(await detail(id), itemId);
    expect(skipped).toMatchObject({ done: false, streak: 0 });
    expect(skipped.skippedAt).not.toBeNull();
    expect(Date.parse(skipped.nextDueAt ?? "")).toBeGreaterThanOrEqual(Date.parse(open.nextDueAt ?? ""));

    ok(await items.updateItem(store.member, itemId, { recurrence: null }));
    expect(itemOf(await detail(id), itemId)).toMatchObject({ recurrence: null, nextDueAt: null, streak: 0, skippedAt: null });
    expect(await items.updateItem(store.member, itemId, { recurrence: { freq: "weekly", weekdays: [], times: ["09:00"] } })).toMatchObject({ ok: false, problem: "invalid" });
  });
});

describe("a duplicated list (P4.2)", () => {
  it("copies the shape of the work, all open, without due dates, repeats or archived tasks, its blocker and subtasks on the copies", async () => {
    const { id: projectId } = ok(await projects.createProject(store.member, { name: "Trade fair" }));
    const { id } = ok(await lists.createChecklist(store.member, { title: "The stand" }, projectId));
    ok(await lists.setChecklistMode(store.member, id, { isAdvanced: true }));
    ok(await statuses.useOwnStatuses(store.member, "checklist", id));
    ok(await items.addSection(store.member, id, "Before"));
    const { id: book } = ok(await items.addItem(store.member, id, { title: "Book the stand", dueAt: "2027-01-10T10:00:00Z", priority: "high", recurrence: { freq: "daily", times: ["09:00"] } }));
    const { id: banner } = ok(await items.addItem(store.member, id, { title: "Print the banner", blockedByItemId: book }));
    const { id: step } = ok(await items.addSubtask(store.member, banner, { title: "Proof it" }));
    ok(await items.updateSubtask(store.member, step, { done: true }));
    ok(await items.setItemDone(store.member, book, true));
    const { id: old } = ok(await items.addItem(store.member, id, { title: "Last year's flyer" }));
    ok(await items.setItemArchived(store.member, [old], true));

    const { id: copy } = ok(await lists.duplicateChecklist(store.member, id, "The stand (copy)"));
    const d = await detail(copy);
    expect(d).toMatchObject({ title: "The stand (copy)", isAdvanced: true, ownStatuses: true, primaryProjectId: projectId, done: [], archived: 0 });
    expect(d.projects).toEqual([{ id: projectId, name: "Trade fair" }]);
    expect(d.entries.filter((e) => e.kind === "section").map((e) => e.kind === "section" && e.section.title)).toEqual(["Before"]);
    const tasks = d.entries.flatMap((e) => (e.kind === "item" ? [e.item] : []));
    expect(tasks.map((t) => t.title).sort()).toEqual(["Book the stand", "Print the banner"]);
    const bookCopy = tasks.find((t) => t.title === "Book the stand");
    const bannerCopy = tasks.find((t) => t.title === "Print the banner");
    expect(bookCopy).toMatchObject({ done: false, dueAt: null, recurrence: null, streak: 0, priority: "high" });
    expect(d.statuses.map((s) => s.id)).toContain(bookCopy?.statusId);
    expect(bannerCopy?.blockedByItemId).toBe(bookCopy?.id);
    expect(bannerCopy?.subtasks.map((s) => [s.title, s.done])).toEqual([["Proof it", false]]);
    // The original is as it was.
    expect((await detail(id)).done.map((t) => t.title)).toEqual(["Book the stand"]);
    expect(await lists.duplicateChecklist(other.member, id, "Theirs")).toEqual({ ok: false, problem: "not_found" });
  });
});

describe("labels and comments (P4.6, P4.4)", () => {
  it("give a task a category and tags from the store's labels, kept in order and taken off with the label", async () => {
    const { id: marketing } = ok(await labels.addLabel(store.member, "category", { name: "Marketing", colour: "insight" }));
    const { id: urgent } = ok(await labels.addLabel(store.member, "tag", { name: "Urgent", colour: "danger" }));
    const { id: small } = ok(await labels.addLabel(store.member, "tag", { name: "Small", colour: "neutral" }));
    const { id } = ok(await lists.createChecklist(store.member, { title: "Labelled" }));
    const { id: task } = ok(await items.addItem(store.member, id, { title: "Write the post", categoryId: marketing, tagIds: [urgent] }));
    expect(itemOf(await detail(id), task)).toMatchObject({ categoryId: marketing, tagIds: [urgent] });
    ok(await items.updateItem(store.member, task, { tagIds: [small, urgent] }));
    ok(await labels.reorderLabels(store.member, "tag", [small, urgent]));
    expect(itemOf(await detail(id), task).tagIds).toEqual([small, urgent]);
    expect(await items.updateItem(store.member, task, { categoryId: urgent })).toMatchObject({ ok: false, problem: "invalid" });
    expect(await labels.addLabel(store.member, "tag", { name: "  ", colour: "neutral" })).toMatchObject({ ok: false, problem: "invalid" });
    const { id: copy } = ok(await lists.duplicateChecklist(store.member, id, "Labelled (copy)"));
    const [copied] = (await detail(copy)).entries.flatMap((e) => (e.kind === "item" ? [e.item] : []));
    expect(copied).toMatchObject({ categoryId: marketing, tagIds: [small, urgent] });
    ok(await labels.deleteLabel(store.member, marketing));
    ok(await items.updateItem(store.member, task, { tagIds: [] }));
    expect(itemOf(await detail(id), task)).toMatchObject({ categoryId: null, tagIds: [] });
  });

  it("keep a thread on a task that only each comment's writer changes or deletes", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Talked about" }));
    const { id: task } = ok(await items.addItem(store.member, id, { title: "Choose the printer" }));
    const { id: comment } = ok(await comments.addComment(store.member, task, "  The usual one is booked until March.  "));
    const someoneElse = { ...store.member, account: { ...store.member.account, id: other.accountId } };
    expect(await comments.editComment(someoneElse, comment, "Mine now")).toEqual({ ok: false, problem: "not_found" });
    expect(await comments.deleteComment(someoneElse, comment)).toEqual({ ok: false, problem: "not_found" });
    ok(await comments.editComment(store.member, comment, "The usual one is booked until April."));
    const [said] = itemOf(await detail(id), task).comments;
    expect(said).toMatchObject({ body: "The usual one is booked until April.", writtenBy: store.accountId });
    expect(said?.editedAt).not.toBeNull();
    expect(await comments.addComment(store.member, task, "   ")).toMatchObject({ ok: false, problem: "invalid" });
    expect(await comments.addComment(other.member, task, "Sneaky")).toEqual({ ok: false, problem: "not_found" });
    ok(await comments.deleteComment(store.member, comment));
    expect(itemOf(await detail(id), task).comments).toEqual([]);
  });
});

describe("every open task (P4.8)", () => {
  it("lists the open tasks of open lists, the soonest due first, without the done, the archived, routines or closed lists", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Across one" }));
    const { id: later } = ok(await items.addItem(store.member, id, { title: "Due later", dueAt: "2099-02-01T10:00:00Z" }));
    const { id: sooner } = ok(await items.addItem(store.member, id, { title: "Due sooner", dueAt: "2099-01-01T10:00:00Z" }));
    const { id: ticked } = ok(await items.addItem(store.member, id, { title: "Ticked" }));
    ok(await items.setItemDone(store.member, ticked, true));
    const { id: routine } = ok(await lists.createChecklist(store.member, { title: "A routine" }));
    ok(await lists.setChecklistMode(store.member, routine, { isRoutine: true }));
    const { id: habit } = ok(await items.addItem(store.member, routine, { title: "A habit" }));
    const { id: closed } = ok(await lists.createChecklist(store.member, { title: "Closed" }));
    const { id: old } = ok(await items.addItem(store.member, closed, { title: "In a closed list" }));
    ok(await lists.updateChecklist(store.member, closed, { status: "archived" }));
    const open = await lists.openTasks(store.storeId);
    const ids = open.map((t) => t.id);
    expect(ids.indexOf(sooner)).toBeLessThan(ids.indexOf(later));
    expect(ids).not.toContain(ticked);
    expect(ids).not.toContain(habit);
    expect(ids).not.toContain(old);
    expect(open.find((t) => t.id === sooner)).toMatchObject({ checklistId: id, checklistTitle: "Across one", statusId: expect.any(String) });
    expect((await lists.openTasks(other.storeId)).map((t) => t.id)).not.toContain(sooner);
  });
});

describe("a list's fingerprint (P4.10)", () => {
  it("changes when a teammate ticks, comments or adds, and is no one else's", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Shared" }));
    const { id: task } = ok(await items.addItem(store.member, id, { title: "Hang the sign" }));
    const first = await lists.listFingerprint(store.storeId, id);
    expect(first).toEqual(expect.any(String));
    ok(await items.setItemDone(store.member, task, true));
    const ticked = await lists.listFingerprint(store.storeId, id);
    expect(ticked).not.toBe(first);
    ok(await comments.addComment(store.member, task, "Hung, a bit crooked."));
    expect(await lists.listFingerprint(store.storeId, id)).not.toBe(ticked);
    expect(await lists.listFingerprint(other.storeId, id)).toBeNull();
  });
});

describe("a template (P4.12)", () => {
  it("is kept apart, has no tasks to do, and its copy is an ordinary open list", async () => {
    const { id } = ok(await lists.createChecklist(store.member, { title: "Opening a pop-up" }));
    const { id: task } = ok(await items.addItem(store.member, id, { title: "Book the venue" }));
    ok(await lists.setChecklistMode(store.member, id, { asTemplate: true }));
    expect((await lists.listChecklists(store.storeId)).find((l) => l.id === id)).toMatchObject({ asTemplate: true });
    expect((await lists.openTasks(store.storeId)).map((t) => t.id)).not.toContain(task);
    const { id: copy } = ok(await lists.duplicateChecklist(store.member, id, "Pop-up in March"));
    const made = await detail(copy);
    expect(made).toMatchObject({ asTemplate: false, title: "Pop-up in March" });
    const [copied] = made.entries.flatMap((e) => (e.kind === "item" ? [e.item] : []));
    expect((await lists.openTasks(store.storeId)).map((t) => t.id)).toContain(copied?.id);
  });
});

describe("Home's attention (P4.9)", () => {
  it("counts the tasks late and due today of lists that show due dates: the reader's and nobody's, or the team's", async () => {
    const fresh = await newStore("projects-attention");
    await statuses.ensureDefaultStatuses(fresh.storeId, NAMES);
    const { id } = ok(await lists.createChecklist(fresh.member, { title: "Due things" }));
    ok(await lists.setChecklistMode(fresh.member, id, { isAdvanced: true }));
    const zone = fresh.member.store.timeZone;
    const today = dayIn(new Date(), zone);
    const day = (offset: number) => noonOf(addCalendarDays(today, offset), zone).toISOString();
    ok(await items.addItem(fresh.member, id, { title: "Late", dueAt: day(-1), allDay: true }));
    ok(await items.addItem(fresh.member, id, { title: "Today", dueAt: day(0), allDay: true }));
    ok(await items.addItem(fresh.member, id, { title: "Tomorrow", dueAt: day(1), allDay: true }));
    const { id: done } = ok(await items.addItem(fresh.member, id, { title: "Done late", dueAt: day(-2), allDay: true }));
    ok(await items.setItemDone(fresh.member, done, true));
    const gates = { disputes: [], decisions: [], leads: [], activities: [], comments: [], tasks: [fresh.storeId] };
    expect((await attention.queueCounts(gates, fresh.accountId)).tasks.get(fresh.storeId)).toEqual({ overdue: 1, today: 1 });
    expect((await attention.queueCounts(gates, null)).tasks.get(fresh.storeId)).toEqual({ overdue: 1, today: 1, team: true });
    // A list that hides its due dates asks nothing of anyone.
    ok(await lists.setChecklistMode(fresh.member, id, { features: { dueDate: false } }));
    expect((await attention.queueCounts(gates, fresh.accountId)).tasks.get(fresh.storeId)).toBeUndefined();
  });
});

describe("a project", () => {
  it("has lists (the first its home), stages for their items, and a bar of where they stand", async () => {
    const { id: projectId } = ok(await projects.createProject(store.member, { name: "Black Friday", targetDate: "2026-11-27" }));
    const { id: listId } = ok(await lists.createChecklist(store.member, { title: "Campaign" }, projectId));
    ok(await items.addItems(store.member, listId, ["Banner", "Email"]));
    const project = await projects.projectDetail(store.storeId, projectId);
    expect(project?.checklists).toMatchObject([{ id: listId, home: true, total: 2 }]);
    const [banner] = project?.items ?? [];
    const doing = project?.stages.find((s) => s.slug === "doing");
    ok(await projects.setItemStage(store.member, projectId, banner.id, doing?.id ?? null));
    const staged = await projects.projectDetail(store.storeId, projectId);
    expect(staged?.items.find((i) => i.id === banner.id)?.stageId).toBe(doing?.id);
    expect(staged?.bar.parts.map((p) => [p.name, p.count])).toEqual([
      ["To do", 1],
      ["In progress", 1],
    ]);
    ok(await projects.updateProject(store.member, projectId, { status: "blocked", health: "amber", nextAction: "Ask the printer" }));
    expect((await projects.projectDetail(store.storeId, projectId))?.statusReviewedAt).not.toBeNull();
  });

  it("refuses a stage for an item of a list not in it, and keeps lists when it is deleted", async () => {
    const { id: projectId } = ok(await projects.createProject(store.member, { name: "New shelf" }));
    const { id: loose } = ok(await lists.createChecklist(store.member, { title: "Loose" }));
    const { id: itemId } = ok(await items.addItem(store.member, loose, { title: "Measure" }));
    expect(await projects.setItemStage(store.member, projectId, itemId, null)).toEqual({ ok: true });
    const stage = (await statuses.statusesOf(store.storeId, "project", null))[1];
    expect(await projects.setItemStage(store.member, projectId, itemId, stage.id)).toEqual({ ok: false, problem: "invalid" });
    ok(await projects.linkChecklist(store.member, projectId, loose));
    ok(await projects.deleteProject(store.member, projectId));
    expect((await detail(loose)).projects).toEqual([]);
  });
});

describe("who may", () => {
  it("finds nothing of another store", async () => {
    const { id } = ok(await lists.createChecklist(other.member, { title: "Theirs" }));
    expect(await lists.checklistDetail(store.storeId, id, store.accountId)).toBeNull();
    expect(await lists.updateChecklist(store.member, id, { title: "Mine now" })).toEqual({ ok: false, problem: "not_found" });
    expect(await items.addItem(store.member, id, { title: "Sneaky" })).toEqual({ ok: false, problem: "not_found" });
    expect(await lists.createChecklist(store.member, { title: "Theirs assigned", assignedTo: other.accountId })).toEqual({ ok: false, problem: "invalid", fields: ["assignedTo"] });
  });

  it("changes nothing for a member who may only read projects", async () => {
    const reader = { ...store.member, role: "admin" as const, permissions: ["projects:read"] };
    expect(await lists.createChecklist(reader, { title: "Nope" })).toEqual({ ok: false, problem: "forbidden" });
    expect(await projects.createProject(reader, { name: "Nope" })).toEqual({ ok: false, problem: "forbidden" });
    const [row] = await db().execute<{ n: number }>(sql`select count(*)::int as n from commerce.checklists where store_id = ${store.storeId}::uuid and title = 'Nope'`);
    expect(row.n).toBe(0);
  });
});

describe("a task from where it came from (D904 P8.3a)", () => {
  const conversation = async (storeId: string, name: string | null = null) =>
    (
      await db().execute<{ id: string }>(sql`
        insert into commerce.support_conversations (store_id, source, handler, token_hash, locale, contact_name)
        values (${storeId}::uuid, 'site', 'ai', md5(gen_random_uuid()::text), 'en', ${name}) returning id`)
    )[0].id;
  const LINK_WORDS = { order: "Order {label}", return: "Return {label}", review: "Review by {label}", conversation: "Conversation with {label}", conversationUnnamed: "A conversation" };

  it("goes to the store's list for follow-ups, made once, links back, and is shown on its source", async () => {
    const chat = await conversation(store.storeId, "Kari");
    const first = ok(await sources.addSourceTask(store.member, { kind: "conversation", sourceId: chat, title: "Call Kari back", checklistId: null }, "Follow-ups"));
    const second = ok(await sources.addSourceTask(store.member, { kind: "conversation", sourceId: chat, title: "Send the new size", checklistId: null }, "Follow-ups"));
    const lists = await db().execute<{ id: string }>(sql`select id from commerce.checklists where store_id = ${store.storeId}::uuid and title = 'Follow-ups'`);
    expect(lists).toHaveLength(1);
    const here = await sources.sourceTasks(store.storeId, { kind: "conversation", id: chat });
    expect(here.tasks.map((t) => t.id).sort()).toEqual([first.id, second.id].sort());
    expect(here.tasks.every((t) => t.listTitle === "Follow-ups")).toBe(true);
    expect(here.lists.some((l) => l.title === "Follow-ups")).toBe(true);
    // The list's page links each back to the conversation (extensions are not sold in this database, so the desk is there).
    const links = await sources.sourceLinks(store.member, [{ id: first.id, source: { kind: "conversation", id: chat } }], LINK_WORDS);
    expect(links[first.id]).toEqual({ text: "Conversation with Kari", href: `/admin/${store.member.store.slug}/support?c=${chat}` });
  });

  it("refuses another store's conversation and an order that is not there", async () => {
    const theirs = await conversation(other.storeId);
    expect(await sources.addSourceTask(store.member, { kind: "conversation", sourceId: theirs, title: "Not ours", checklistId: null }, "Follow-ups")).toMatchObject({
      ok: false,
      problem: "invalid",
    });
    const missing = "00000000-0000-4000-8000-000000000000";
    expect(await sources.addSourceTask(store.member, { kind: "order", sourceId: missing, title: "No such order", checklistId: null }, "Follow-ups")).toMatchObject({
      ok: false,
      problem: "not_found",
    });
  });
});

describe("the customer a task is about (D903 P4.7)", () => {
  let n = 0;
  const customer = async (storeId: string, name: string | null) => {
    n += 1;
    return (await db().execute<{ id: string }>(sql`insert into commerce.customers (store_id, email, name) values (${storeId}::uuid, ${`p47-${n}@example.com`}, ${name ?? ""}) returning id`))[0].id;
  };
  const customerOf = async (itemId: string) =>
    (await db().execute<{ customer_id: string | null }>(sql`select customer_id from commerce.checklist_items where id = ${itemId}::uuid`))[0].customer_id;

  it("is given in the task's editor, linked on the list and listed on the customer's page", async () => {
    const buyer = await customer(store.storeId, "Kari Nordmann");
    const { id: listId } = ok(await lists.createChecklist(store.member, { title: "Customer calls" }));
    const { id } = ok(await items.addItem(store.member, listId, { title: "Ring back about the sofa" }));
    ok(await items.updateItem(store.member, id, { customerId: buyer }));
    expect((await detail(listId)).entries.find((e) => e.kind === "item" && e.item.id === id)).toMatchObject({ item: { customerId: buyer } });
    expect(await sources.customerLinks(store.member, [{ id, customerId: buyer }])).toEqual({
      [id]: { id: buyer, text: "Kari Nordmann", href: `/admin/${store.member.store.slug}/customers/${buyer}` },
    });
    const here = await sources.sourceTasks(store.storeId, { kind: "customer", id: buyer });
    expect(here.tasks.map((t) => t.id)).toEqual([id]);
    // A customer who gave no name is called by their email.
    const quiet = await customer(store.storeId, null);
    ok(await items.updateItem(store.member, id, { customerId: quiet }));
    expect((await sources.customerLinks(store.member, [{ id, customerId: quiet }]))[id]?.text).toMatch(/^p47-\d+@example\.com$/);
    ok(await items.updateItem(store.member, id, { customerId: null }));
    expect(await customerOf(id)).toBeNull();
  });

  it("needs the right to read customers, and refuses another store's customer", async () => {
    const buyer = await customer(store.storeId, "Ola");
    const { id: listId } = ok(await lists.createChecklist(store.member, { title: "Without customers" }));
    const { id } = ok(await items.addItem(store.member, listId, { title: "A task" }));
    const planner = { ...store.member, role: "admin" as const, permissions: ["projects:read", "projects:write"] };
    expect(await items.updateItem(planner, id, { customerId: buyer })).toEqual({ ok: false, problem: "forbidden" });
    expect(await sources.addSourceTask(planner, { kind: "customer", sourceId: buyer, title: "Nope", checklistId: listId }, "Follow-ups")).toEqual({ ok: false, problem: "forbidden" });
    // The planner still changes the task's other fields, and sees no customer on the list.
    ok(await items.updateItem(store.member, id, { customerId: buyer }));
    ok(await items.updateItem(planner, id, { title: "A task, renamed" }));
    expect(await customerOf(id)).toBe(buyer);
    expect(await sources.customerLinks(planner, [{ id, customerId: buyer }])).toEqual({});
    expect(await items.updateItem(store.member, id, { customerId: await customer(other.storeId, "Theirs") })).toEqual({ ok: false, problem: "not_found" });
  });

  it("is made from the customer's page, and a task from a source names the source's customer", async () => {
    const buyer = await customer(store.storeId, "Liv");
    const made = ok(await sources.addSourceTask(store.member, { kind: "customer", sourceId: buyer, title: "Follow up the customer", checklistId: null }, "Follow-ups"));
    expect(await customerOf(made.id)).toBe(buyer);
    const chat = (
      await db().execute<{ id: string }>(sql`
        insert into commerce.support_conversations (store_id, source, handler, token_hash, locale, customer_id)
        values (${store.storeId}::uuid, 'site', 'ai', md5(gen_random_uuid()::text), 'en', ${buyer}::uuid) returning id`)
    )[0].id;
    const fromChat = ok(await sources.addSourceTask(store.member, { kind: "conversation", sourceId: chat, title: "Follow up the conversation", checklistId: null }, "Follow-ups"));
    expect(await customerOf(fromChat.id)).toBe(buyer);
    expect((await sources.sourceTasks(store.storeId, { kind: "customer", id: buyer })).tasks.map((t) => t.id).sort()).toEqual([made.id, fromChat.id].sort());
    expect(await sources.addSourceTask(store.member, { kind: "customer", sourceId: await customer(other.storeId, "Theirs"), title: "Not ours", checklistId: null }, "Follow-ups")).toEqual({
      ok: false,
      problem: "not_found",
    });
  });
});

describe("a deal's next steps are tasks (D910)", () => {
  // Deals on for the store (the feature `sales`; the test store's account has every extension), or off.
  const withSales = (on: boolean) => ({
    ...store.member,
    store: { ...store.member.store, features: on ? [...new Set([...store.member.store.features, "sales" as const])] : store.member.store.features.filter((f) => f !== "sales") },
  });
  let n = 0;
  const deal = async (storeId: string, customerId: string | null) => {
    n += 1;
    const [pipeline] = await db().execute<{ id: string }>(sql`insert into commerce.deal_pipelines (store_id, name) values (${storeId}::uuid, ${`D910 ${n}`}) returning id`);
    const [stage] = await db().execute<{ id: string }>(
      sql`insert into commerce.deal_stages (store_id, pipeline_id, name, position) values (${storeId}::uuid, ${pipeline.id}::uuid, 'New', 0) returning id`,
    );
    const [made] = await db().execute<{ id: string }>(sql`
      insert into commerce.deals (store_id, title, pipeline_id, stage_id, currency, customer_id)
      values (${storeId}::uuid, ${`Showroom ${n}`}, ${pipeline.id}::uuid, ${stage.id}::uuid, 'NOK', ${customerId}::uuid) returning id`);
    return made.id;
  };
  const buyer = async () => (await db().execute<{ id: string }>(sql`insert into commerce.customers (store_id, email, name) values (${store.storeId}::uuid, ${`d910-${++n}@example.com`}, 'Ada') returning id`))[0].id;
  const linksOf = async (itemId: string) =>
    (await db().execute<{ deal_id: string | null; customer_id: string | null }>(sql`select deal_id, customer_id from commerce.checklist_items where id = ${itemId}::uuid`))[0];

  it("is made on the deal's page, names the deal's customer, and is listed on both pages and linked on its list", async () => {
    const seller = withSales(true);
    const person = await buyer();
    const showroom = await deal(store.storeId, person);
    const made = ok(await sources.addSourceTask(seller, { kind: "deal", sourceId: showroom, title: "Next step for the deal", checklistId: null }, "Follow-ups"));
    expect(await linksOf(made.id)).toEqual({ deal_id: showroom, customer_id: person });
    expect((await sources.sourceTasks(store.storeId, { kind: "deal", id: showroom })).tasks.map((t) => t.id)).toEqual([made.id]);
    expect((await sources.sourceTasks(store.storeId, { kind: "customer", id: person })).tasks.map((t) => t.id)).toEqual([made.id]);
    const listId = (await sources.sourceTasks(store.storeId, { kind: "deal", id: showroom })).tasks[0].checklistId;
    expect((await detail(listId)).entries.find((e) => e.kind === "item" && e.item.id === made.id)).toMatchObject({ item: { dealId: showroom } });
    expect(await dealProjects.dealLinks(seller, [{ id: made.id, dealId: showroom }])).toEqual({
      [made.id]: { id: showroom, text: expect.stringMatching(/^Showroom \d+$/), href: `/admin/${store.member.store.slug}/deals/${showroom}` },
    });
  });

  it("needs Deals and the right to read customers, and refuses another store's deal", async () => {
    const showroom = await deal(store.storeId, null);
    const input = { kind: "deal" as const, sourceId: showroom, title: "Next step for the deal", checklistId: null };
    expect(await sources.addSourceTask(withSales(false), input, "Follow-ups")).toEqual({ ok: false, problem: "forbidden" });
    const planner = { ...withSales(true), role: "admin" as const, permissions: ["projects:read", "projects:write"] };
    expect(await sources.addSourceTask(planner, input, "Follow-ups")).toEqual({ ok: false, problem: "forbidden" });
    const theirs = await deal(other.storeId, null);
    expect(await sources.addSourceTask(withSales(true), { ...input, sourceId: theirs }, "Follow-ups")).toEqual({ ok: false, problem: "not_found" });
    // A task with no customer on its deal names none; its link shows nothing without Deals or the right to read customers.
    const made = ok(await sources.addSourceTask(withSales(true), input, "Follow-ups"));
    expect(await linksOf(made.id)).toEqual({ deal_id: showroom, customer_id: null });
    expect(await dealProjects.dealLinks(withSales(false), [{ id: made.id, dealId: showroom }])).toEqual({});
    expect(await dealProjects.dealLinks(planner, [{ id: made.id, dealId: showroom }])).toEqual({});
  });

  it("is the deal's next step on the board: the open task due first, an undated one only where none has a date", async () => {
    const seller = withSales(true);
    const showroom = await deal(store.storeId, null);
    const undated = await deal(store.storeId, null);
    const { id: listId } = ok(await lists.createChecklist(store.member, { title: "Deal steps" }));
    const { id: template } = ok(await lists.createChecklist(store.member, { title: "Deal template" }));
    ok(await lists.setChecklistMode(store.member, template, { asTemplate: true }));
    const link = { kind: "deal" as const, id: showroom };
    ok(await items.addItem(seller, listId, { title: "No date" }, link));
    ok(await items.addItem(seller, listId, { title: "Later", dueAt: "2099-03-01T10:00:00Z" }, link));
    const { id: sooner } = ok(await items.addItem(seller, listId, { title: "Sooner", dueAt: "2099-02-01T10:00:00Z" }, link));
    ok(await items.addItem(seller, template, { title: "A template's", dueAt: "2099-01-01T10:00:00Z" }, link));
    const { id: ticked } = ok(await items.addItem(seller, listId, { title: "Done already", dueAt: "2099-01-02T10:00:00Z" }, link));
    ok(await items.setItemDone(seller, ticked, true));
    ok(await items.addItem(seller, listId, { title: "Some day" }, { kind: "deal", id: undated }));
    const next = await dealProjects.nextDealTasks(store.storeId, [showroom, undated]);
    expect(next.get(showroom)).toEqual({ dueAt: "2099-02-01T10:00:00.000Z", timed: true });
    expect(next.get(undated)).toEqual({ dueAt: null, timed: true });
    // Ticked, the next one takes its place.
    ok(await items.setItemDone(seller, sooner, true));
    expect((await dealProjects.nextDealTasks(store.storeId, [showroom])).get(showroom)?.dueAt).toBe("2099-03-01T10:00:00.000Z");
  });
});

describe("a project from a won deal (D904 P8.3b)", () => {
  it("is named after the deal, linked to it, and starts with a copy of the template list, at home in the new project", async () => {
    const [pipeline] = await db().execute<{ id: string }>(sql`insert into commerce.deal_pipelines (store_id, name) values (${store.storeId}::uuid, 'Sales') returning id`);
    const [stage] = await db().execute<{ id: string }>(
      sql`insert into commerce.deal_stages (store_id, pipeline_id, name, position) values (${store.storeId}::uuid, ${pipeline.id}::uuid, 'New', 0) returning id`,
    );
    const [deal] = await db().execute<{ id: string }>(sql`
      insert into commerce.deals (store_id, title, pipeline_id, stage_id, currency)
      values (${store.storeId}::uuid, 'Fit-out for Café Nord', ${pipeline.id}::uuid, ${stage.id}::uuid, 'NOK') returning id`);
    const { id: template } = ok(await lists.createChecklist(store.member, { title: "Shop fit-out steps" }));
    ok(await items.addItem(store.member, template, { title: "Measure the room" }));
    ok(await lists.setChecklistMode(store.member, template, { asTemplate: true }));

    const made = ok(await dealProjects.startDealProject(store.member, { dealId: deal.id, templateId: template }));
    expect(await dealProjects.dealOfProject(store.storeId, made.id)).toEqual({ id: deal.id, title: "Fit-out for Café Nord" });
    expect((await dealProjects.projectsOfDeal(store.storeId, deal.id)).map((p) => p.id)).toEqual([made.id]);
    const [copy] = await db().execute<{ id: string; as_template: boolean; primary_project_id: string; tasks: number }>(sql`
      select l.id, l.as_template, l.primary_project_id, (select count(*)::int from commerce.checklist_items i where i.checklist_id = l.id) as tasks
        from commerce.project_checklists pc join commerce.checklists l on l.id = pc.checklist_id
       where pc.store_id = ${store.storeId}::uuid and pc.project_id = ${made.id}::uuid`);
    expect(copy).toMatchObject({ as_template: false, primary_project_id: made.id, tasks: 1 });

    expect(await dealProjects.startDealProject(store.member, { dealId: "00000000-0000-4000-8000-000000000000", templateId: null })).toMatchObject({ ok: false, problem: "not_found" });
  });
});

describe("the AI manager's Projects tools (D904 P8.3c)", () => {
  it("adds a task to the follow-ups or a named list, ticks one by its title, and says what is open and due", async () => {
    const ctx = { account: store.member.account, store: store.member.store };
    const { id: list } = ok(await lists.createChecklist(store.member, { title: "Opening the new shop" }));
    expect(await tools.addTaskTool(ctx, { title: "Order the sign" })).toMatchObject({ done: 'Added "Order the sign" to Follow-ups.' });
    expect(await tools.addTaskTool(ctx, { title: "Book the electrician", list: "opening the new shop" })).toMatchObject({
      page: `/admin/${store.member.store.slug}/checklists/${list}`,
    });
    await expect(tools.addTaskTool(ctx, { title: "Nowhere", list: "No such list" })).rejects.toThrow(/No open list called/);

    const overview = await tools.projectsOverviewTool(ctx, { who: "team" });
    expect(overview.lists.map((l) => l.title)).toEqual(expect.arrayContaining(["Follow-ups", "Opening the new shop"]));
    // At most 25 of a kind are told: the store's earlier tests left many open.
    expect(overview.open_tasks).toBeGreaterThanOrEqual(2);
    expect(overview.undated.length).toBeLessThanOrEqual(25);

    expect(await tools.tickTaskTool(ctx, { task: "book the electrician" })).toMatchObject({ done: 'Ticked off "Book the electrician" in Opening the new shop.' });
    await expect(tools.tickTaskTool(ctx, { task: "book the electrician" })).rejects.toThrow(/No open task called/);
  });

  it("writes a status update with a task it adds or ticks, as the person it acts for, and changes nothing for one refused (D1037)", async () => {
    const ctx = { account: store.member.account, store: store.member.store };
    const { id: list } = ok(await lists.createChecklist(store.member, { title: "Supplier follow-ups" }));
    const added = await tools.addTaskTool(ctx, { title: "Chase the invoice", list: "Supplier follow-ups", status_note: "Asked them\non Monday." });
    expect(added.done).toBe('Added "Chase the invoice" to Supplier follow-ups. Its status now reads: "Asked them on Monday.".');
    const taskOf = async () => {
      const entry = (await lists.checklistDetail(store.storeId, list, store.accountId))?.entries.find((e) => e.kind === "item" && e.item.title === "Chase the invoice");
      if (entry?.kind !== "item") throw new Error("no task");
      return entry.item;
    };
    expect(await taskOf()).toMatchObject({ statusNote: { body: "Asked them on Monday." }, statusNotes: [{ body: "Asked them on Monday.", writtenBy: store.accountId }] });

    // One too long is refused before anything changes: no task added, the open one stays open.
    await expect(tools.addTaskTool(ctx, { title: "Never added", list: "Supplier follow-ups", status_note: "x".repeat(201) })).rejects.toThrow(/one sentence/);
    await expect(tools.tickTaskTool(ctx, { task: "Chase the invoice", status_note: "x".repeat(201) })).rejects.toThrow(/one sentence/);
    expect((await lists.checklistDetail(store.storeId, list, store.accountId))?.entries.filter((e) => e.kind === "item")).toHaveLength(1);

    expect((await tools.tickTaskTool(ctx, { task: "Chase the invoice", status_note: "Paid in full." })).done).toMatch(/Its status now reads: "Paid in full."/);
    const done = (await lists.checklistDetail(store.storeId, list, store.accountId))?.done.find((i) => i.title === "Chase the invoice");
    expect(done).toMatchObject({ statusNote: { body: "Paid in full." } });
    expect(done?.statusNotes.map((n) => n.body)).toEqual(["Paid in full.", "Asked them on Monday."]);
  });
});


describe("a list's time on a Work assignment (D904 P8.3d)", () => {
  it("sends a list's time to an assignment, logs a task's time there in Work, and counts it on the task and the list", async () => {
    const withWork = { ...store.member, store: { ...store.member.store, workOn: true } };
    const [client] = await db().execute<{ id: string }>(sql`insert into commerce.work_clients (store_id, name, currency) values (${store.storeId}::uuid, 'Café Nord', 'NOK') returning id`);
    const [assignment] = await db().execute<{ id: string }>(
      sql`insert into commerce.work_assignments (store_id, client_id, name) values (${store.storeId}::uuid, ${client.id}::uuid, 'Shop fit-out') returning id`,
    );
    const { id: list } = ok(await lists.createChecklist(store.member, { title: "Fit-out tasks" }));
    const { id: task } = ok(await items.addItem(store.member, list, { title: "Measure the room" }));

    // Without Work the pair is dark: nothing changes.
    expect(await work.setListAssignment(store.member, { checklistId: list, assignmentId: assignment.id })).toMatchObject({ ok: false, problem: "forbidden" });
    ok(await work.setListAssignment(withWork, { checklistId: list, assignmentId: assignment.id }));
    expect(await work.assignmentOptions(store.storeId, assignment.id)).toContainEqual({ id: assignment.id, label: "Café Nord · Shop fit-out" });

    const logged = ok(await work.logTaskTime(withWork, { itemId: task, minutes: 90 }));
    ok(await work.logTaskTime(withWork, { itemId: task, minutes: 15 }));
    const [entry] = await db().execute<{ assignment_id: string; minutes: number; note: string; account_id: string; billable: boolean }>(
      sql`select assignment_id, minutes, note, account_id, billable from commerce.work_time_entries where id = ${logged.id}::uuid`,
    );
    expect(entry).toMatchObject({ assignment_id: assignment.id, minutes: 90, note: "Measure the room", account_id: store.accountId, billable: true });
    expect(await work.taskMinutes(store.storeId, list)).toEqual({ [task]: 105 });
    expect(await work.listWork(store.storeId, list)).toEqual({ assignmentId: assignment.id, assignment: "Shop fit-out", client: "Café Nord", minutes: 105 });
    expect(await work.listsOfAssignment(store.storeId, assignment.id)).toEqual([{ id: list, title: "Fit-out tasks", open: 1 }]);

    // Work's rules hold: a day that has not come is refused, and a list with no assignment logs nothing.
    expect(await work.logTaskTime(withWork, { itemId: task, minutes: 30, workDate: "2999-01-01" })).toMatchObject({ ok: false, problem: "invalid", fields: ["workDate"] });
    const { id: plain } = ok(await lists.createChecklist(store.member, { title: "Not client work" }));
    const { id: loose } = ok(await items.addItem(store.member, plain, { title: "Water the plants" }));
    expect(await work.logTaskTime(withWork, { itemId: loose, minutes: 30 })).toMatchObject({ ok: false, problem: "invalid" });
    // Another store's assignment is not there for a list.
    const elsewhere = { ...other.member, store: { ...other.member.store, workOn: true } };
    const { id: theirs } = ok(await lists.createChecklist(other.member, { title: "Their list" }));
    expect(await work.setListAssignment(elsewhere, { checklistId: theirs, assignmentId: assignment.id })).toMatchObject({ ok: false, problem: "not_found" });
    // Back to none: the list keeps its tasks, and the time stays Work's.
    ok(await work.setListAssignment(withWork, { checklistId: list, assignmentId: null }));
    expect(await work.listWork(store.storeId, list)).toBeNull();
    expect(await work.taskMinutes(store.storeId, list)).toEqual({ [task]: 105 });
  });
});

describe("a task's person told by email (D904 P8.3d)", () => {
  it("tells someone given tasks by someone else once, in one email a run in their language, and nobody who took a task themselves", async () => {
    await db().execute(sql`update commerce.stores set features = array_append(features, 'projects') where id = ${store.storeId}::uuid and not ('projects' = any(features))`);
    const address = `mate-${store.slug}@example.com`;
    const [mate] = await db().execute<{ id: string }>(sql`insert into commerce.accounts (email, name, admin_locale) values (${address}, 'Kari', 'nb-NO') returning id`);
    await db().execute(sql`insert into commerce.store_members (store_id, account_id, role) values (${store.storeId}::uuid, ${mate.id}::uuid, 'admin')`);
    const { id: list } = ok(await lists.createChecklist(store.member, { title: "Window display" }));
    ok(await items.addItem(store.member, list, { title: "Choose the posters", assignedTo: mate.id }));
    const { id: second } = ok(await items.addItem(store.member, list, { title: "Hang the lights" }));
    ok(await items.updateItem(store.member, second, { assignedTo: mate.id }));
    const { id: mine } = ok(await items.addItem(store.member, list, { title: "Sweep the floor", assignedTo: store.accountId }));
    const marks = async (id: string) =>
      (await db().execute<{ by: string | null; at: string | null }>(sql`select assigned_by as by, assigned_at::text as at from commerce.checklist_items where id = ${id}::uuid`))[0];
    const given = await marks(second);
    expect(given.by).toBe(store.accountId);
    // Saving the same person again changes nothing, so nobody is told twice.
    ok(await items.updateItem(store.member, second, { assignedTo: mate.id, title: "Hang the fairy lights" }));
    expect(await marks(second)).toEqual(given);

    const sent: { to: string; subject: string }[] = [];
    const send = (async (message: { to: string; email: { subject: string } }) => {
      sent.push({ to: message.to, subject: message.email.subject });
      return "sent" as const;
    }) as unknown as Parameters<typeof notices.runTaskAssignedEmails>[1];
    const toMate = () => sent.filter((m) => m.to === address);
    // Within two minutes nobody is told: a person chosen by mistake can be changed first.
    await notices.runTaskAssignedEmails(new Date(), send);
    expect(toMate()).toEqual([]);
    const later = new Date(Date.now() + 3 * 60_000);
    await notices.runTaskAssignedEmails(later, send);
    expect(toMate()).toEqual([{ to: address, subject: "Du har 2 nye oppgaver i Test" }]);
    // Told once; the task its own person took was passed over, and is never told.
    await notices.runTaskAssignedEmails(later, send);
    expect(toMate()).toHaveLength(1);
    expect(sent.filter((m) => m.to === store.accountEmail)).toEqual([]);
    const [passed] = await db().execute<{ told: boolean }>(sql`select assignee_told_at is not null as told from commerce.checklist_items where id = ${mine}::uuid`);
    expect(passed.told).toBe(true);
  });

  it("says one task's title and who gave it", () => {
    const task = {
      id: "t",
      store_id: "s",
      slug: "shop",
      store_name: "Nord",
      title: "Hang the lights",
      checklist_id: "c",
      list_title: "Window display",
      account_id: "a",
      email: "kari@example.com",
      admin_locale: null,
      owner: false,
      kind: null,
      role_id: null,
      permissions: null,
      giver: "Anna",
    };
    const email = notices.taskAssignedEmail([task], "en");
    expect(email.subject).toBe("Anna gave you a task: Hang the lights");
    expect(email.text).toContain("Hang the lights, in Window display, from Anna");
    expect(email.text).toContain("/admin/shop/checklists/c");
  });
});

describe("reminders (D903 P4.3)", () => {
  it("are added at a moment, before a due time or repeating, at most five, never in the past, and taken off", async () => {
    const now = Date.now();
    const { id: list } = ok(await lists.createChecklist(store.member, { title: "Opening routine" }));
    // Far enough off that none of these comes while the next test sends.
    const due = new Date(now + 10 * 3600_000).toISOString();
    const { id: task } = ok(await items.addItem(store.member, list, { title: "Unlock the door", dueAt: due }));
    const soon = new Date(now + 3600_000).toISOString();
    const at = ok(await reminders.addReminder(store.member, { itemId: task, remindAt: soon, channels: ["email"] }));
    const before = ok(await reminders.addReminder(store.member, { itemId: task, offsetMinutes: 15, channels: ["email", "push"] }));
    const weekly = ok(
      await reminders.addReminder(store.member, { checklistId: list, recurrence: { freq: "weekly", weekdays: [1], times: ["09:00"] }, channels: ["push"] }),
    );
    const got = await reminders.remindersOf(store.storeId, list);
    expect(got.items[task].map((r) => [r.id, r.nextAt])).toEqual([
      [at.id, soon],
      [before.id, new Date(Date.parse(due) - 15 * 60_000).toISOString()],
    ]);
    expect(got.list).toMatchObject([{ id: weekly.id, recurrence: { freq: "weekly", weekdays: [1], times: ["09:00"] }, channels: ["push"] }]);
    // A Monday at nine in the store's zone, after now.
    expect(Date.parse(got.list[0].nextAt!)).toBeGreaterThan(now);

    expect(await reminders.addReminder(store.member, { itemId: task, remindAt: new Date(now - 3600_000).toISOString(), channels: ["email"] })).toMatchObject({ ok: false, fields: ["remindAt"] });
    expect(await reminders.addReminder(store.member, { checklistId: list, offsetMinutes: 15, channels: ["email"] })).toMatchObject({ ok: false, problem: "invalid" });
    for (let i = 0; i < 3; i++) ok(await reminders.addReminder(store.member, { itemId: task, offsetMinutes: 60 * (i + 1), channels: ["email"] }));
    expect(await reminders.addReminder(store.member, { itemId: task, offsetMinutes: 1440, channels: ["email"] })).toMatchObject({ ok: false, fields: ["reminders"] });
    ok(await reminders.deleteReminder(store.member, at.id));
    expect(await reminders.deleteReminder(store.member, at.id)).toMatchObject({ ok: false, problem: "not_found" });
    expect(await reminders.deleteReminder(other.member, before.id)).toMatchObject({ ok: false, problem: "not_found" });
  });

  it("are sent once when their time comes, to the task's person or whoever set them, a repeating one moved on, a done task's passed over", async () => {
    await db().execute(sql`update commerce.stores set features = array_append(features, 'projects') where id = ${store.storeId}::uuid and not ('projects' = any(features))`);
    const now = Date.now();
    const { id: list } = ok(await lists.createChecklist(store.member, { title: "Closing routine" }));
    const { id: task } = ok(await items.addItem(store.member, list, { title: "Lock the door", dueAt: new Date(now + 3600_000).toISOString() }));
    const { id: done } = ok(await items.addItem(store.member, list, { title: "Count the till" }));
    ok(await reminders.addReminder(store.member, { itemId: task, offsetMinutes: 30, channels: ["email", "push"] }));
    ok(await reminders.addReminder(store.member, { itemId: done, remindAt: new Date(now + 60_000).toISOString(), channels: ["email"] }));
    // The daily one's time is twelve hours from now on the store's clock, so it never comes again within the forty minutes below (a fixed
    // 09:00 did, for a run in the forty minutes before nine there: run 2044, 07:46 UTC).
    const [{ zone }] = await db().execute<{ zone: string }>(sql`select time_zone as zone from commerce.stores where id = ${store.storeId}::uuid`);
    const hourThere = Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(now));
    const daily = ok(
      await reminders.addReminder(store.member, { checklistId: list, recurrence: { freq: "daily", times: [`${String((hourThere + 12) % 24).padStart(2, "0")}:00`] }, channels: ["email"] }),
    );
    ok(await items.setItemDone(store.member, done, true));
    // Its time come: the daily one is due now.
    await db().execute(sql`update commerce.checklist_reminders set next_at = now() - interval '1 minute' where id = ${daily.id}::uuid`);

    const mails: { to: string; subject: string }[] = [];
    const send = (async (message: { to: string; email: { subject: string } }) => {
      mails.push({ to: message.to, subject: message.email.subject });
      return "sent" as const;
    }) as unknown as Parameters<typeof notices.runTaskReminders>[1];
    const pushed: string[] = [];
    const push = async (_store: string, accountId: string, build: Parameters<NonNullable<Parameters<typeof notices.runTaskReminders>[2]>>[2]) => {
      pushed.push(`${accountId}:${build({ slug: store.slug, name: "Test" }, "en").title}`);
      return 1;
    };
    const mine = () => mails.filter((m) => m.to === store.accountEmail);

    // Now: only the list's daily one has come.
    await notices.runTaskReminders(new Date(), send, push);
    expect(mine()).toEqual([{ to: store.accountEmail, subject: "Reminder: Closing routine" }]);
    const [{ next }] = await db().execute<{ next: string }>(sql`select next_at::text as next from commerce.checklist_reminders where id = ${daily.id}::uuid`);
    expect(Date.parse(next)).toBeGreaterThan(now);

    // Forty minutes on: the task's half-hour-before one comes, by email and push; the done task's is passed over, never sent.
    const later = new Date(now + 40 * 60_000);
    await notices.runTaskReminders(later, send, push);
    expect(mine().map((m) => m.subject)).toEqual(["Reminder: Closing routine", "Reminder: Lock the door"]);
    expect(pushed).toContain(`${store.accountId}:Reminder: Lock the door`);
    expect(mine().some((m) => m.subject.includes("Count the till"))).toBe(false);
    // Sent once.
    await notices.runTaskReminders(later, send, push);
    expect(mine()).toHaveLength(2);
  });

  it("say the task, its list and when it is due", () => {
    const email = notices.reminderEmail(
      {
        id: "r",
        store_id: "s",
        slug: "shop",
        store_name: "Nord",
        time_zone: "Europe/Oslo",
        item_title: "Lock the door",
        due_at: "2026-12-01T21:00:00.000Z",
        all_day: false,
        closed: false,
        list_id: "c",
        list_title: "Closing routine",
        list_open: true,
        open_tasks: 3,
        channels: ["email"],
        account_id: "a",
        email: "kari@example.com",
        admin_locale: null,
        owner: true,
        kind: null,
        role_id: null,
        permissions: null,
      },
      "en",
    );
    expect(email.subject).toBe("Reminder: Lock the door");
    expect(email.text).toContain("Lock the door, in Closing routine.");
    expect(email.text).toContain("It is due");
    expect(email.text).toContain("/admin/shop/checklists/c");
  });
});
