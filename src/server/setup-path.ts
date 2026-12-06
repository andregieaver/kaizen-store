import "server-only";

import { setupPath, type PathStep } from "@/lib/setup-path";

import type { SetupProgress } from "./setup";
import type { Store } from "./stores";
import { platformModes } from "./stripe-keys";

/**
 * The store's path from sign-up to its first sale (D939, `setupPath()`): the wizard's steps, opening, then what is left before a sale,
 * each done by the one rule. Home, the wizard's frame, where the wizard resumes and its *Still to do* all draw this. In a file of its
 * own, so the layouts that read the setup's progress load no more for it.
 */
export function setupPathOf(store: Store, progress: SetupProgress): PathStep[] {
  return setupPath(store, progress, { open: Boolean(store.setupCompletedAt), live: platformModes().includes("live"), house: store.house });
}
