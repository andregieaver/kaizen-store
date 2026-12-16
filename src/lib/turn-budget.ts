/**
 * What one turn of the AI manager may spend (code review step 0.8, findings FA2 and FA5): a deadline and a ceiling of tokens. Pure, so
 * the loop in `runTurn()` (`src/server/owner-assistant.ts`) asks it before every round and every tool, and a test can hold it to its
 * word without a model.
 *
 * The deadline sits inside the route's own limit (`maxDuration` 300 s), so a turn always ends on its own: with time short, the model is
 * given no tools and must answer from what it has, and that answer and the tools that ran are kept. A turn that passes its ceiling of
 * tokens stops with a plain message instead of going round again.
 */

/** A turn's time, from its first round: well inside the route's 300 s, leaving room to save the answer. */
export const TURN_DEADLINE_MS = 240_000;
/** Time kept for the last, tool-free round: once less than this is left, the model answers now. */
export const LAST_ROUND_MS = 45_000;
/** The longest one round of the model may take. */
export const ROUND_TIMEOUT_MS = 60_000;
/** Below this, no round is started at all: it could not finish. */
const TOO_LATE_MS = 5_000;
/**
 * Tokens one turn may use, in and out, over all its rounds. Eleven rounds of a full tool list and a long history come to about this;
 * an ordinary question uses a tenth of it. Past it, the turn stops rather than going round again.
 */
export const TURN_TOKENS_MAX = 400_000;
/**
 * What the AI manager may cost one platform admin in a day (store null), in millionths of a dollar: a store's turns are held by its
 * plan's monthly allowance, the platform's had no limit (FA5).
 */
export const PLATFORM_DAILY_COST_MICROS = 25_000_000;

export type TurnLimits = { deadlineMs: number; lastRoundMs: number; tokens: number };
export const TURN_LIMITS: TurnLimits = { deadlineMs: TURN_DEADLINE_MS, lastRoundMs: LAST_ROUND_MS, tokens: TURN_TOKENS_MAX };

/** Why a turn ended before the model answered. */
export type TurnStop = "time" | "tokens" | "allowance" | "platform_cost";

/** The next round: with tools, the last one without, or none. */
export type RoundPlan = { kind: "tools"; timeoutMs: number } | { kind: "last"; timeoutMs: number } | { kind: "stop"; reason: TurnStop };

/**
 * The round to run now. `step` counts from 0; at `maxSteps` the model answers without tools whatever the time. A round with tools may
 * take what is left less the last round's share, so the last round always has its time.
 */
export function nextRound(input: { step: number; maxSteps: number; now: number; deadline: number; tokens: number; limits?: TurnLimits }): RoundPlan {
  const limits = input.limits ?? TURN_LIMITS;
  if (input.tokens >= limits.tokens) return { kind: "stop", reason: "tokens" };
  const left = input.deadline - input.now;
  if (left < Math.min(TOO_LATE_MS, limits.lastRoundMs / 4)) return { kind: "stop", reason: "time" };
  const timeoutMs = Math.min(ROUND_TIMEOUT_MS, left);
  if (input.step >= input.maxSteps || left <= limits.lastRoundMs) return { kind: "last", timeoutMs };
  return { kind: "tools", timeoutMs: Math.min(ROUND_TIMEOUT_MS, left - limits.lastRoundMs) };
}

/** Whether a tool the model asked for may still run: not once the last round's time has begun. */
export const toolMayRun = (now: number, deadline: number, limits: TurnLimits = TURN_LIMITS) => deadline - now > limits.lastRoundMs;

/** What the person reads when a turn ends early; the tools that ran are kept with it. */
export const TURN_STOP_WORDS: Record<TurnStop, string> = {
  time: "This took longer than one turn allows, so I stopped here. What I did so far is listed below; ask again to go on.",
  tokens: "This took more work than one turn allows, so I stopped here. What I did so far is listed below; ask again, perhaps in smaller parts, to go on.",
  allowance: "This store's AI for the month is used up, so I stopped here. What I did so far is listed below.",
  platform_cost: "You have reached today's limit for the AI manager on the platform. It is back tomorrow.",
};

/** The message for a tool that was asked for but not run, because the turn's time was up. */
export const TOOL_OUT_OF_TIME = "Not run: the turn ran out of time. Answer from what you have, and say what is left to do.";

/** The wait before a round that failed for a passing reason is asked again (FA4). */
export const RETRY_WAIT_MS = 1_000;

/** What the person reads after an answer that stopped at its length limit, so they know to ask for the rest. */
export const CUT_WORDS = "(The answer was cut off here: ask me to continue.)";

/**
 * Whether a round that failed is asked again, and how (code review step 3.19, FA3 and FA4). Once a turn, never after a Stop, and only
 * with time left for it. An answer cut at its length limit goes again with more room; a busy or failing provider (429, 5xx, no answer
 * at all) goes again after a short wait with the same room, but only when none of the round's words have been shown, so the person never reads them twice.
 * A round that ran out of time is not asked again: its time is gone.
 */
export function retryPlan(input: {
  error: { cut?: boolean; status?: number | null; message: string; outOfCredits?: boolean };
  retried: boolean;
  stopped: boolean;
  shown: boolean;
  left: number;
}): { larger: boolean; waitMs: number } | null {
  if (input.retried || input.stopped) return null;
  const { error } = input;
  // An empty account (a 402, or OpenAI's 429 `insufficient_quota`) is the same a moment later: asking again only waits longer.
  if (error.outOfCredits) return null;
  if (error.cut) return input.left > TOO_LATE_MS ? { larger: true, waitMs: 0 } : null;
  if (input.shown) return null;
  const status = error.status ?? null;
  const passing =
    status === 429 || (status !== null && status >= 500) || (status === null && /could not be reached|stopped answering/.test(error.message));
  return passing && input.left > TOO_LATE_MS + RETRY_WAIT_MS ? { larger: false, waitMs: RETRY_WAIT_MS } : null;
}

/** At most this many reading calls of one round run at once (code review FA9): enough for a round's look-ups, few for the database. */
export const READS_AT_ONCE = 4;

/**
 * A round's tool calls in the order they run (code review FA9): neighbouring calls that only read go together, up to `READS_AT_ONCE`,
 * and every other call runs alone, in the place the model gave it, so a change never overtakes a read before it or a read after it.
 * Each batch is the calls' indexes, so the answers go back in the model's order.
 */
export function roundBatches(reads: readonly boolean[], atOnce: number = READS_AT_ONCE): number[][] {
  const batches: number[][] = [];
  reads.forEach((read, index) => {
    const last = batches.at(-1);
    if (read && last && last.length < atOnce && reads[last[0]]) last.push(index);
    else batches.push([index]);
  });
  return batches;
}
