/**
 * The AI manager's answer as the chat reads it (D1012): the docs' Markdown subset (`parseMarkdown`, a tree React draws, never HTML) with
 * every line's end a line break, as a chat means it, and its pictures (```chart, ```stats, ```diagram, `answer-visuals.ts`). Pure.
 */

import { parseMarkdown, plainText, type Block, type MarkdownDoc } from "./docs-markdown";
import { visualLangOf, visualOf, visualText, type VisualWords } from "./answer-visuals";

export function parseAnswer(text: string): MarkdownDoc {
  return parseMarkdown(text, 1, { breaks: true });
}

function blocksText(blocks: readonly Block[], words: VisualWords, locale: string): string[] {
  const out: string[] = [];
  for (const block of blocks) {
    switch (block.type) {
      case "heading":
      case "paragraph":
        out.push(plainText(block.children));
        break;
      case "list":
        block.items.forEach((item, i) => {
          const inner = blocksText(item, words, locale).join(" ");
          out.push(block.ordered ? `${block.start + i}. ${inner}` : inner);
        });
        break;
      case "code":
        if (visualLangOf(block.lang)) {
          if (block.open) break;
          const said = visualText(visualOf(visualLangOf(block.lang) as string, block.value), words, locale);
          if (said) out.push(said);
        } else out.push(block.value);
        break;
      case "table":
        out.push(block.head.map(plainText).join(", "));
        for (const row of block.rows) out.push(row.map(plainText).join(", "));
        break;
      case "callout":
      case "quote":
        out.push(...blocksText(block.children, words, locale));
        break;
      case "image":
        if (block.alt) out.push(block.alt);
        break;
      case "rule":
        break;
    }
  }
  return out;
}

/** The answer in plain words, a line a block (a chart said by its figures, a diagram by its arrows): what a screen reader is told. */
export function answerPlainText(text: string, words: VisualWords, locale: string): string {
  return blocksText(parseAnswer(text).blocks, words, locale)
    .map((line) => line.trim())
    .filter(Boolean)
    .join("\n");
}
