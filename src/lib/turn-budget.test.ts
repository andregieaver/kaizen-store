import { describe, expect, it } from "vitest";

import { LAST_ROUND_MS, nextRound, READS_AT_ONCE, retryPlan, roundBatches, RETRY_WAIT_MS, ROUND_TIMEOUT_MS, toolMayRun, TURN_DEADLINE_MS, TURN_TOKENS_MAX } from "./turn-budget";

const at = (elapsed: number, more: Partial<Parameters<typeof nextRound>[0]> = {}) =>
  nextRound({ step: 0, maxSteps: 10, now: elapsed, deadline: TURN_DEADLINE_MS, tokens: 0, ...more });

describe("a turn's budget (code review 0.8)", () => {
  it("ends well inside the route's 300 seconds", () => {
    expect(TURN_DEADLINE_MS).toBeLessThanOrEqual(250_000);
  });

  it("offers tools while there is time, keeping the last round's share", () => {
    expect(at(0)).toEqual({ kind: "tools", timeoutMs: ROUND_TIMEOUT_MS });
    // 30 s before the last round's time begins: a tool round may take only those 30 s.
    expect(at(TURN_DEADLINE_MS - LAST_ROUND_MS - 30_000)).toEqual({ kind: "tools", timeoutMs: 30_000 });
  });

  it("forces the last, tool-free round when time is short or the rounds are used up", () => {
    expect(at(TURN_DEADLINE_MS - LAST_ROUND_MS)).toEqual({ kind: "last", timeoutMs: LAST_ROUND_MS });
    expect(at(0, { step: 10 })).toEqual({ kind: "last", timeoutMs: ROUND_TIMEOUT_MS });
  });

  it("starts no round that could not finish", () => {
    expect(at(TURN_DEADLINE_MS - 1_000)).toEqual({ kind: "stop", reason: "time" });
    expect(at(TURN_DEADLINE_MS + 1)).toEqual({ kind: "stop", reason: "time" });
  });

  it("stops at the ceiling of tokens, before the time", () => {
    expect(at(0, { tokens: TURN_TOKENS_MAX - 1 }).kind).toBe("tools");
    expect(at(0, { tokens: TURN_TOKENS_MAX })).toEqual({ kind: "stop", reason: "tokens" });
  });

  it("holds small limits too (tests and the autopilot's shorter turns)", () => {
    const limits = { deadlineMs: 1_000, lastRoundMs: 400, tokens: 50 };
    expect(nextRound({ step: 0, maxSteps: 10, now: 0, deadline: 1_000, tokens: 0, limits })).toEqual({ kind: "tools", timeoutMs: 600 });
    expect(nextRound({ step: 1, maxSteps: 10, now: 700, deadline: 1_000, tokens: 0, limits })).toEqual({ kind: "last", timeoutMs: 300 });
    expect(nextRound({ step: 1, maxSteps: 10, now: 0, deadline: 1_000, tokens: 50, limits })).toEqual({ kind: "stop", reason: "tokens" });
  });

  it("lets no tool start once the last round's time has begun", () => {
    expect(toolMayRun(0, TURN_DEADLINE_MS)).toBe(true);
    expect(toolMayRun(TURN_DEADLINE_MS - LAST_ROUND_MS, TURN_DEADLINE_MS)).toBe(false);
  });
});

describe("a cut or failed round is asked again once (code review 3.19, FA3 and FA4)", () => {
  const plan = (error: Parameters<typeof retryPlan>[0]["error"], more: Partial<Parameters<typeof retryPlan>[0]> = {}) =>
    retryPlan({ error, retried: false, stopped: false, shown: false, left: 60_000, ...more });
  const cut = { cut: true, status: null, message: "The answer was cut off at its length limit." };

  it("asks a cut answer again with more room, even after its words were shown", () => {
    expect(plan(cut)).toEqual({ larger: true, waitMs: 0 });
    expect(plan(cut, { shown: true })).toEqual({ larger: true, waitMs: 0 });
  });

  it("asks a busy or failing provider again after a short wait, while nothing was shown", () => {
    for (const status of [429, 500, 502, 503, 529]) expect(plan({ status, message: "busy" })).toEqual({ larger: false, waitMs: RETRY_WAIT_MS });
    expect(plan({ status: null, message: "The provider could not be reached." })).toEqual({ larger: false, waitMs: RETRY_WAIT_MS });
    expect(plan({ status: null, message: "The provider stopped answering." })).toEqual({ larger: false, waitMs: RETRY_WAIT_MS });
    expect(plan({ status: 503, message: "busy" }, { shown: true })).toBeNull();
  });

  it("never asks again after a refusal, a timeout, a Stop, a retry already made or with no time left", () => {
    expect(plan({ status: 400, message: "bad request" })).toBeNull();
    expect(plan({ status: 401, message: "bad key" })).toBeNull();
    expect(plan({ status: null, message: "No answer within 60 seconds." })).toBeNull();
    expect(plan({ status: null, message: "Claude declined to answer this." })).toBeNull();
    expect(plan(cut, { stopped: true })).toBeNull();
    expect(plan(cut, { retried: true })).toBeNull();
    expect(plan({ status: 503, message: "busy" }, { left: 3_000 })).toBeNull();
    expect(plan(cut, { left: 3_000 })).toBeNull();
  });

  it("never asks again when the provider's account is out of credits, though OpenAI says so with a 429", () => {
    expect(plan({ status: 429, message: "The AI provider's account is out of credits.", outOfCredits: true })).toBeNull();
    expect(plan({ status: 402, message: "The AI provider's account is out of credits.", outOfCredits: true })).toBeNull();
  });
});

describe("roundBatches", () => {
  it("runs neighbouring reads together and every change alone, in the model's order", () => {
    expect(roundBatches([])).toEqual([]);
    expect(roundBatches([true, true, true])).toEqual([[0, 1, 2]]);
    expect(roundBatches([false, false])).toEqual([[0], [1]]);
    expect(roundBatches([true, true, false, true, true])).toEqual([[0, 1], [2], [3, 4]]);
    expect(roundBatches([false, true, true])).toEqual([[0], [1, 2]]);
  });

  it("holds a batch to READS_AT_ONCE calls", () => {
    const reads = Array.from({ length: READS_AT_ONCE * 2 + 1 }, () => true);
    const batches = roundBatches(reads);
    expect(batches.map((b) => b.length)).toEqual([READS_AT_ONCE, READS_AT_ONCE, 1]);
    expect(batches.flat()).toEqual(reads.map((_, i) => i));
  });
});
