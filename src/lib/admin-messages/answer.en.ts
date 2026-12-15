import type { Widen } from "./common.en";

/** The words of the AI manager's answer pictures (D1012, `answer-visuals.tsx`), the area `assistantAnswer`, handed with the chat's start call. */
export const answerEn = {
  chart: "Chart",
  diagram: "Diagram",
  drawing: "Drawing …",
  notDrawn: "This picture could not be drawn.",
  showSource: "Show what it wrote",
  dataTable: "Data table",
};

export type AnswerMessages = Widen<typeof answerEn>;
