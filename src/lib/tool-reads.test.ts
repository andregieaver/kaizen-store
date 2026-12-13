import { describe, expect, it } from "vitest";

import { MANAGER_TOOLS, PLATFORM_TOOLS } from "./manager-tools";
import { isReadOnly } from "./mcp-catalogue";
import { OWNER_TOOLS, toolDefinition } from "./owner-tools";
import { LOAD_TOOLS } from "./tool-budget";
import { onlyReads } from "./tool-reads";

describe("onlyReads (code review FA9)", () => {
  it("lets a store's reading tools run together and never one that changes or asks", () => {
    expect(onlyReads("list_dns_records", true)).toBe(true);
    expect(onlyReads("change_dns", true)).toBe(false);
    for (const tool of OWNER_TOOLS) {
      if (tool.gate) expect(onlyReads(tool.name, true), tool.name).toBe(false);
      if (onlyReads(tool.name, true)) expect(isReadOnly(tool), tool.name).toBe(true);
    }
  });

  it("runs the manager's tools, load_tools, apps' tools and unknown names alone", () => {
    for (const tool of MANAGER_TOOLS) expect(onlyReads(tool.name, true), tool.name).toBe(false);
    expect(onlyReads(LOAD_TOOLS, true)).toBe(false);
    expect(onlyReads("app__weather__forecast", true)).toBe(false);
    expect(onlyReads("no_such_tool", true)).toBe(false);
    expect(onlyReads("constructor", false)).toBe(false);
  });

  it("reads the platform's own tools in the platform's turns", () => {
    for (const tool of PLATFORM_TOOLS) if (onlyReads(tool.name, false)) expect(isReadOnly(tool), tool.name).toBe(true);
  });
});

describe("toolDefinition", () => {
  it("is worked out once per tool and stays the same", () => {
    const tool = OWNER_TOOLS[0];
    const first = toolDefinition(tool);
    expect(toolDefinition(tool)).toBe(first);
    expect(first.name).toBe(tool.name);
    expect(first.parameters.$schema).toBeUndefined();
  });
});
