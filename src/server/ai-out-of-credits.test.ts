import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { AiError, OUT_OF_CREDITS_MESSAGE, outOfCredits } = await import("./ai");

describe("outOfCredits", () => {
  it("knows each provider's way of saying the account is empty", () => {
    expect(outOfCredits(402, "Payment required")).toBe(true);
    expect(outOfCredits(400, "Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.")).toBe(true);
    expect(outOfCredits(429, "You exceeded your current quota, please check your plan and billing details.")).toBe(true);
    expect(outOfCredits(429, '{"error":{"code":"insufficient_quota"}}')).toBe(true);
    expect(outOfCredits(403, "Insufficient funds: add credits to your AI Gateway balance.")).toBe(true);
    expect(outOfCredits(402, "This request's maximum cost exceeds your available credits.")).toBe(true);
    expect(outOfCredits(null, "quota_exceeded")).toBe(true);
  });

  it("leaves every other refusal to its own handling", () => {
    expect(outOfCredits(429, "Rate limit reached for requests per minute.")).toBe(false);
    expect(outOfCredits(401, "Invalid API key.")).toBe(false);
    expect(outOfCredits(400, "max_tokens is too large")).toBe(false);
    expect(outOfCredits(503, "Overloaded")).toBe(false);
    expect(outOfCredits(null, "No answer within 60 seconds.")).toBe(false);
  });
});

describe("an AiError whose provider is out of credits", () => {
  it("says the calm sentence and is marked, whatever the provider's words", () => {
    const error = new AiError("Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing.", 400);
    expect(error.outOfCredits).toBe(true);
    expect(error.message).toBe(OUT_OF_CREDITS_MESSAGE);
    const other = new AiError("Invalid API key.", 401);
    expect(other.outOfCredits).toBe(false);
    expect(other.message).toBe("Invalid API key.");
  });
});
