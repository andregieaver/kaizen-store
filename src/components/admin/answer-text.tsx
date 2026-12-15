"use client";

import { useMemo, type ReactNode } from "react";

import { ADMIN_LANG_FACTS } from "@/lib/admin-lang";
import { answerPlainText, parseAnswer } from "@/lib/answer-text";
import { visualLangOf, visualOf } from "@/lib/answer-visuals";
import type { Block, CalloutTone, DocHref, Inline } from "@/lib/docs-markdown";

import { useAdminLang } from "./admin-text";
import { AnswerTable, AnswerVisual, useAnswerWords } from "./answer-visuals";
import { LinkedText } from "./linked-text";
import { AdminLink } from "./ui/link";

/**
 * The AI manager's answer, formatted (D1012): its Markdown read by `parseAnswer()` into a tree React draws (never HTML, so markup the model
 * writes stays the characters it wrote), sized for the chat: bold, lists, small headings, tables, callouts and code, every line's end a
 * break as the model meant it; links only to the admin, Kaizena Flow's site or an outside address (`classifyHref()`), and an admin path or
 * web address written bare in the text is a link too. Its pictures (```chart, ```stats, ```diagram) are drawn by `AnswerVisual`; one still
 * being written while the answer streams is a placeholder until its fence closes.
 *
 * Loaded on demand by the chat (`ai-manager.tsx`), so a panel opened on an empty conversation fetches none of it.
 */

type Ctx = { onOpen?: () => void; streaming: boolean; locale: string };

const LINK = "underline underline-offset-2 hover:no-underline";

function hrefOf(href: DocHref): string {
  switch (href.kind) {
    case "doc":
      return `/docs${href.path ? `/${href.path}` : ""}${href.anchor ? `#${href.anchor}` : ""}`;
    case "anchor":
      return `#${href.id}`;
    case "site":
    case "admin":
      return href.path;
    case "external":
      return href.url;
  }
}

function Inlines({ nodes, ctx, inLink = false }: { nodes: readonly Inline[]; ctx: Ctx; inLink?: boolean }): ReactNode {
  return nodes.map((node, i) => {
    switch (node.type) {
      case "text":
        return inLink ? node.value : <LinkedText key={i} text={node.value} onOpen={ctx.onOpen} className={LINK} />;
      case "strong":
        return (
          <strong key={i} className="font-medium">
            <Inlines nodes={node.children} ctx={ctx} inLink={inLink} />
          </strong>
        );
      case "em":
        return (
          <em key={i}>
            <Inlines nodes={node.children} ctx={ctx} inLink={inLink} />
          </em>
        );
      case "code":
        return (
          <code key={i} className="rounded bg-card px-1 py-0.5 font-mono text-[0.9em] break-words">
            {node.value}
          </code>
        );
      case "break":
        return <br key={i} />;
      case "link": {
        const href = hrefOf(node.href);
        const children = <Inlines nodes={node.children} ctx={ctx} inLink />;
        if (node.href.kind === "admin")
          return (
            <AdminLink key={i} href={href} className={LINK} onClick={ctx.onOpen}>
              {children}
            </AdminLink>
          );
        return (
          <a key={i} href={href} className={LINK} {...(node.href.kind === "external" && { target: "_blank", rel: "noopener noreferrer" })}>
            {children}
          </a>
        );
      }
    }
  });
}

const HEADING = { 2: "text-base font-medium", 3: "text-sm font-medium", 4: "text-sm font-medium text-muted" } as const;

const CALLOUT: Record<CalloutTone, string> = {
  note: "border-(--chart-1)",
  tip: "border-(--chart-good)",
  important: "border-brand",
  warning: "border-(--chart-warn)",
  caution: "border-(--chart-bad)",
};

function BlockView({ block, ctx, last }: { block: Block; ctx: Ctx; last: boolean }): ReactNode {
  switch (block.type) {
    case "heading":
    case "paragraph": {
      // The chat's headings sit under the page's own: one level down, never an h2 in a panel.
      const Tag = block.type === "heading" ? (`h${block.depth + 1}` as "h3" | "h4" | "h5") : "p";
      return <Tag className={block.type === "heading" ? HEADING[block.depth] : undefined}>{<Inlines nodes={block.children} ctx={ctx} />}</Tag>;
    }
    case "list": {
      const List = block.ordered ? "ol" : "ul";
      const start = block.ordered && block.start !== 1 ? block.start : undefined;
      return (
        <List start={start} className={`${block.ordered ? "list-decimal" : "list-disc"} space-y-1 pl-5 marker:text-muted`}>
          {block.items.map((item, i) => <li key={i} className="pl-0.5 [&>*+*]:mt-1">{<Blocks blocks={item} ctx={ctx} />}</li>)}
        </List>
      );
    }
    case "code":
      const picture = visualLangOf(block.lang);
      if (picture) {
        // A fence still open while the answer streams is a picture on its way; one left open at the end is read as it is.
        const writing = Boolean(block.open) && ctx.streaming && last;
        return <AnswerVisual visual={writing ? null : visualOf(picture, block.value)} locale={ctx.locale} writing={writing} />;
      }
      return (
        <pre tabIndex={0} className="overflow-x-auto rounded-md border border-line bg-card p-3 font-mono text-xs leading-5" data-lang={block.lang ?? undefined}>
          <code>{block.value}</code>
        </pre>
      );
    case "table":
      return (
        <AnswerTable
          className="text-sm"
          align={block.align}
          head={block.head.map((cell, c) => <Inlines key={c} nodes={cell} ctx={ctx} />)}
          rows={block.rows.map((row) => row.map((cell, c) => <Inlines key={c} nodes={cell} ctx={ctx} />))}
        />
      );
    case "callout":
      return (
        <div role="note" className={`rounded-r-md border-l-4 bg-card px-3 py-2 ${CALLOUT[block.tone]} [&>*+*]:mt-1`}>
          <Blocks blocks={block.children} ctx={ctx} />
        </div>
      );
    case "quote":
      return (
        <blockquote className="border-l-4 border-line pl-3 text-muted [&>*+*]:mt-1.5">
          <Blocks blocks={block.children} ctx={ctx} />
        </blockquote>
      );
    case "image":
      return null;
    case "rule":
      return <hr className="border-line" />;
  }
}

function Blocks({ blocks, ctx }: { blocks: readonly Block[]; ctx: Ctx }): ReactNode {
  return blocks.map((block, i) => <BlockView key={i} block={block} ctx={ctx} last={i === blocks.length - 1} />);
}

export default function AnswerText({ text, onOpen, streaming = false }: { text: string; onOpen?: () => void; streaming?: boolean }) {
  const lang = useAdminLang();
  const blocks = useMemo(() => parseAnswer(text).blocks, [text]);
  const ctx: Ctx = { onOpen, streaming, locale: ADMIN_LANG_FACTS[lang].locale };
  return (
    <div className="flex flex-col gap-2 wrap-anywhere" data-answer-text>
      <Blocks blocks={blocks} ctx={ctx} />
    </div>
  );
}

/** The answer in plain words for the chat's live region (a chart said by its figures, a diagram by its arrows), what a screen reader hears. */
export function PlainAnswer({ text }: { text: string }) {
  const lang = useAdminLang();
  const words = useAnswerWords();
  return answerPlainText(text, words, ADMIN_LANG_FACTS[lang].locale);
}
