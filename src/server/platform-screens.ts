import "server-only";

import { cronJobRows } from "@/server/cron-runs";
import { countPendingRequests } from "@/server/platform";
import { platformBriefingSetting, platformSnapshot } from "@/server/platform-briefing";
import { platformOverview } from "@/server/platform-overview";
import { failedWebhookEvents } from "@/server/stripe-webhooks";
import { waitingCount } from "@/server/support";
import { openRequestCount } from "@/server/support-actions";
import { kaizenDesk } from "@/server/support-desk";

/**
 * The platform's screens, as `admin-screens.ts` has the store's (bloat review step 1.9): the reads each runs, in the same order and the same
 * Promise.all groups. Their own module, so a store's admin pages, which read `admin-screens.ts`, never load the platform's briefing, its
 * figures and both languages of its words (D1045). `src/server/admin-statements.int.test.ts` counts them.
 */

/** The platform's shell (`platform/layout.tsx`): Kaizena Flow's desk, then the requests, the conversations and the requests passed on. */
export async function platformShellReads() {
  const { desk } = await kaizenDesk();
  // Support: owners waiting for a person and the requests Kaizena Flow's chat assistant passed on (ecosystem plan E1.7), as a store counts them.
  const [waiting, supportWaiting, supportRequests] = await Promise.all([countPendingRequests(), waitingCount([desk]), openRequestCount(desk)]);
  return { waiting, supportWaiting, supportRequests };
}

/** The platform Home (`platform/page.tsx`), first group. */
export async function platformHomeReads() {
  const [o, jobs, snapshot, briefing, failedEvents] = await Promise.all([
    platformOverview(),
    cronJobRows(),
    // With what Kaizena Flow's own site raises (ecosystem plan E5.2, D757): its store's heat, speed and domains, and kaizenaflow.com.
    platformSnapshot(new Date(), { house: true }),
    platformBriefingSetting(),
    failedWebhookEvents(),
  ]);
  return { o, jobs, snapshot, briefing, failedEvents };
}
