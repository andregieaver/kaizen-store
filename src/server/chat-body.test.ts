import { expect, it, vi } from "vitest";

import { BODY_MAX } from "@/lib/support-visitor-schema";

vi.mock("server-only", () => ({}));

import { readBody } from "./chat-body";

const post = (body: string) => new Request("https://shop.example/api/chat", { method: "POST", body });

it("reads a chat message up to the limit, and refuses a longer or broken one in the chat's words", async () => {
  expect(await readBody(post('{"message":"Hi"}'))).toEqual({ message: "Hi" });
  const long = (await readBody(post(JSON.stringify("x".repeat(BODY_MAX))))) as Response;
  expect([long.status, await long.json()]).toEqual([413, { error: "That message is too long." }]);
  const broken = (await readBody(post("{"))) as Response;
  expect([broken.status, await broken.json()]).toEqual([400, { error: "The chat could not read that message." }]);
});
