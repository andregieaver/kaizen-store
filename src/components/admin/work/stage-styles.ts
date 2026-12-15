import type { EstimateStage } from "@/lib/work-estimate";

/**
 * The estimate bar's colour and the label's, per stage (`stageOf` in `src/lib/work-ui.ts`). Colours carry no meaning alone: the
 * label always says it too. In the admin's folder, as only the admin draws them: the site's stylesheet reads no admin code.
 */
export const STAGE_STYLES: Record<EstimateStage, { bar: string; text: string; name: string }> = {
  ok: { bar: "bg-positive-solid", text: "text-muted", name: "On track" },
  near: { bar: "bg-warning-solid", text: "text-warning-text", name: "Nearly used up" },
  over: { bar: "bg-danger-solid", text: "text-danger-text", name: "Over the estimate" },
};
