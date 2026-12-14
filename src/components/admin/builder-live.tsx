"use client";

import { useEffect, useState, type RefObject } from "react";
import { createPortal } from "react-dom";

import { fillWords } from "@/lib/admin-fill";

import { useAdminText } from "./admin-text";
import type { LivePeer } from "./page-live";
import { useBuilderPage } from "./use-builder-page";

type Box = { left: number; top: number; width: number; height: number };

/** A part's box in the page's own pixels (the canvas's zoom taken out), from the band the site draws for it. */
function boxOf(container: HTMLElement, id: string): Box | null {
  const element = container.querySelector<HTMLElement>(`[data-builder-id="${CSS.escape(id)}"]`);
  if (!element) return null;
  const drawn = element.querySelector<HTMLElement>(":scope > [data-builder-box]") ?? element;
  const base = container.getBoundingClientRect();
  const zoom = container.offsetWidth > 0 ? base.width / container.offsetWidth : 1;
  const r = drawn.getBoundingClientRect();
  return { left: (r.left - base.left) / zoom, top: (r.top - base.top) / zoom, width: r.width / zoom, height: r.height / zoom };
}

/**
 * Who edits what, on the canvas (D989): each other editor's open part outlined in their colour with their name, and over a part someone
 * else holds a shield that takes the pointer, so it cannot be opened, dragged or deleted here until they let it go. Drawn over the page
 * (`[data-builder-page]`), above the parts' own tools, and measured again whenever the page's layout moves.
 */
export function LiveLayer({ canvas, peers, taken }: { canvas: RefObject<HTMLDivElement | null>; peers: readonly LivePeer[]; taken: ReadonlyMap<string, LivePeer> }) {
  const cw = useAdminText("builderPanel").coEdit;
  const container = useBuilderPage(canvas);
  const [, setTick] = useState(0);

  // What is drawn follows the page: a change heard, a picture that loads or a font that arrives moves the boxes.
  useEffect(() => {
    if (!container) return;
    let frame = 0;
    const again = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => setTick((n) => n + 1));
    };
    const resize = new ResizeObserver(again);
    resize.observe(container);
    const changes = new MutationObserver(again);
    changes.observe(container, { childList: true, subtree: true, characterData: true });
    return () => {
      window.cancelAnimationFrame(frame);
      resize.disconnect();
      changes.disconnect();
    };
  }, [container]);

  if (!container) return null;
  const label = { fontSize: 11, lineHeight: "16px", fontWeight: 500 } as const;
  return createPortal(
    <div aria-hidden data-builder-live="" className="pointer-events-none absolute inset-0 select-none" style={{ zIndex: 30 }}>
      {peers.map((peer) => {
        const box = peer.part ? boxOf(container, peer.part) : null;
        if (!box || !peer.part) return null;
        const name = peer.name ?? cw.someone;
        const holds = taken.get(peer.part)?.session === peer.session;
        return (
          <div
            key={peer.session}
            data-live-part={peer.part}
            data-live-by={name}
            className="absolute rounded-sm"
            style={{ left: box.left, top: box.top, width: box.width, height: box.height, outline: `2px solid ${peer.colour}`, outlineOffset: 1 }}
          >
            {holds && (
              <div
                data-live-shield=""
                title={fillWords(cw.editing, { name })}
                className="pointer-events-auto absolute inset-0 cursor-not-allowed"
                style={{ backgroundColor: `${peer.colour}14` }}
                onPointerDown={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onClick={(event) => {
                  event.preventDefault();
                  event.stopPropagation();
                }}
                onDoubleClick={(event) => event.stopPropagation()}
                onContextMenu={(event) => event.preventDefault()}
              />
            )}
            <span
              className="absolute left-0 rounded-sm px-1.5 whitespace-nowrap text-white shadow-sm"
              style={{ top: box.top < 18 ? 2 : -18, backgroundColor: peer.colour, ...label }}
            >
              {holds ? fillWords(cw.editing, { name }) : name}
            </span>
          </div>
        );
      })}
    </div>,
    container,
  );
}
