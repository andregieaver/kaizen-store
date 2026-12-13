import { isAppToolName } from "./custom-apps";
import { MANAGER_TOOLS_BY_NAME, PLATFORM_TOOLS_BY_NAME } from "./manager-tools";
import { isReadOnly } from "./mcp-catalogue";
import { OWNER_TOOLS_BY_NAME } from "./owner-tools";
import { LOAD_TOOLS } from "./tool-budget";

/**
 * Whether an AI manager's call only reads, so it may run beside the round's other reads (code review FA9, `roundBatches()`): a store's or
 * the platform's own tool that `isReadOnly()` says changes nothing. The manager's own tools, apps' tools, `load_tools`, Kaizen Life's and
 * every name it does not know run alone, in their place.
 */
export function onlyReads(name: string, inStore: boolean): boolean {
  if (name === LOAD_TOOLS || isAppToolName(name) || Object.hasOwn(MANAGER_TOOLS_BY_NAME, name)) return false;
  const tools = inStore ? OWNER_TOOLS_BY_NAME : PLATFORM_TOOLS_BY_NAME;
  return Object.hasOwn(tools, name) && isReadOnly(tools[name]);
}
