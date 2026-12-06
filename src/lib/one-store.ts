/**
 * One store, one level (D938). A person with one store and nowhere else to go (no second store, no workspace, no hosting, not on
 * Kaizena Flow's team) has nothing to oversee and nothing to switch between: the store is their admin. So the control center's address
 * leads to that store's Home, the top bar names the store without the level switcher, and the owner's level (Stores, Account) has no Home
 * of its own. The day a second place exists, the control center and the switcher are there, as D107 has them. Null for everyone else.
 */
export function onlyStore<S extends { slug: string }>(stores: readonly S[], elsewhere: { workspaces: number; hostings: number; team: boolean }): S | null {
  return stores.length === 1 && elsewhere.workspaces === 0 && elsewhere.hostings === 0 && !elsewhere.team ? stores[0] : null;
}
