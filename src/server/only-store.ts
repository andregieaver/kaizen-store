import "server-only";

import { cache } from "react";

import { onlyStore } from "@/lib/one-store";
import { platformRoleOf } from "@/lib/platform-access";

import type { Account, StoreSummary } from "./auth";
import { listHostings } from "./hosts";

/** The stays a person hosts in other people's stores (D71), once per request. */
const hostingsOf = cache((account: Account) => listHostings(account));

/**
 * The one store of a person with nowhere else to go (D938, `onlyStore()`), or null. `stores` and `workspaces` are the account's lists,
 * which the caller holds (`listStores()`, `listWorkspaces()`); the hostings are asked for only when they decide it, so an account with
 * several stores, a workspace or a place on Kaizena Flow's team costs no statement here.
 */
export async function onlyStoreOf(account: Account, stores: readonly StoreSummary[], workspaces: readonly unknown[]): Promise<StoreSummary | null> {
  const elsewhere = { workspaces: workspaces.length, hostings: 0, team: platformRoleOf(account) !== null };
  if (!onlyStore(stores, elsewhere)) return null;
  return onlyStore(stores, { ...elsewhere, hostings: (await hostingsOf(account)).length });
}
