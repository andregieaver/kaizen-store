import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { initialSteps, isTestOwner, PROMPT_MAX, PROMPT_MIN } from "@/lib/dream-factory";

import { audit, type Membership } from "./auth";
import { log } from "./log";
import { memberCan } from "./permissions";
import { grantTrial } from "./store-trial";
import { col, typedRows } from "./typed-rows";

/**
 * The first row of a Dream Factory run (D409), apart from its conductor (`dream-factory.ts`): signing up starts one, and a page that only
 * signs people up must not load the AI manager and its tools with it (the route budget).
 */

export type StartResult = { ok: true; id: string } | { ok: false; problem: string };

/**
 * Starts a run for a store from its owner's description: refused for anyone but an owner, a store already open, a description of the
 * wrong length, or while another run of the store is going. The description is the owner's first press. A run whose owner is at the drills' test address is a test.
 */
export async function startDreamRun(member: Pick<Membership, "account" | "store" | "role" | "permissions" | "kind">, prompt: string): Promise<StartResult> {
  if (!memberCan(member, "owner")) return { ok: false, problem: "Only an owner of the store can start the Dream Factory." };
  // The run's AI works at its own levels, which act without asking, on the promise that nothing reaches the public before opening.
  const [opened] = await typedRows(z.object({ open: col.bool }), sql`select setup_completed_at is not null as open from commerce.stores where id = ${member.store.id}::uuid`);
  if (opened?.open) return { ok: false, problem: "This store is already open: describe what to change instead, and the Dream Factory prepares it for you to look at before anything goes live." };
  const text = prompt.trim();
  if (text.length < PROMPT_MIN || text.length > PROMPT_MAX) {
    return { ok: false, problem: `Describe the store in ${PROMPT_MIN} to ${PROMPT_MAX} characters.` };
  }
  const test = isTestOwner(member.account.email);
  const [row] = await typedRows(
    z.object({ id: col.uuid }),
    sql`
      insert into commerce.dream_runs (store_id, account_id, prompt, test, steps)
      values (${member.store.id}::uuid, ${member.account.id}::uuid, ${text}, ${test}, ${JSON.stringify(initialSteps())}::jsonb)
      on conflict do nothing
      returning id
    `,
  );
  if (!row) return { ok: false, problem: "The Dream Factory is already building this store." };
  await audit(member.account.id, member.store.id, "store.dream_started", { run: row.id, test }, { area: "website", target: { type: "store", id: member.store.id } });
  // Every Dream Factory store has the free trial (D420): the owner looks, changes and may open it before choosing a plan. A store that had
  // a trial or is on a plan keeps what it has.
  await grantTrial(member.store.id, member.account.id, "dream_factory");
  log("info", "dream_factory.started", { run: row.id, test });
  return { ok: true, id: row.id };
}
