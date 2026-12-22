import { spawnSync } from "node:child_process";

/** Runs git and answers its output, or null when it failed. */
export function gitRead(args) {
  const result = spawnSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return result.status === 0 ? result.stdout : null;
}
