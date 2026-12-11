import { useMemo } from "react";

import type { BlocksMessages } from "@/lib/admin-messages/blocks.en";
import type { BuilderMessages } from "@/lib/admin-messages/builder.en";

import { useAdminText } from "./admin-text";

/**
 * The builder's and the components' words as the settings panel reads them: the page's (`builder`, `blocks`) and the panel's own
 * (`builderPanel`, `blocksPanel`, `src/lib/builder-panel-groups.ts`), which come when the panel first opens (`LaterWords`). Read only in
 * parts drawn inside the panel: anywhere else the panel's groups are not there yet, and reading them is an English fallback.
 */
export function useBuilderPanelText(): BuilderMessages {
  const page = useAdminText("builder");
  const panel = useAdminText("builderPanel");
  return useMemo(() => ({ ...page, ...panel }), [page, panel]);
}

/** The components' words in the settings panel: see `useBuilderPanelText()`. */
export function useBlocksPanelText(): BlocksMessages {
  const page = useAdminText("blocks");
  const panel = useAdminText("blocksPanel");
  return useMemo(() => ({ ...page, ...panel }), [page, panel]);
}
