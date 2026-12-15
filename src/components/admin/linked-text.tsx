"use client";

import type { ReactNode } from "react";

import { AdminLink } from "./ui/link";

/** Text with the admin's own paths and web addresses written bare made links; the rest stays text, never HTML (the AI manager's answers). */
export function LinkedText({ text, onOpen, className = "underline" }: { text: string; onOpen?: () => void; className?: string }): ReactNode {
  const parts: ReactNode[] = [];
  const pattern = /(\/admin\/[A-Za-z0-9/_-]+|https:\/\/[^\s)<>]+)/g;
  let at = 0;
  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0;
    if (index > at) parts.push(text.slice(at, index));
    const href = match[0].replace(/[.,;:!?]+$/, "");
    parts.push(
      href.startsWith("/") ? (
        <AdminLink key={index} href={href} className={className} onClick={onOpen}>
          {href}
        </AdminLink>
      ) : (
        <a key={index} href={href} target="_blank" rel="noopener noreferrer" className={className}>
          {href}
        </a>
      ),
    );
    at = index + href.length;
  }
  parts.push(text.slice(at));
  return parts;
}
