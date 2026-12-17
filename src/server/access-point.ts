import "server-only";

import { recommandEnv } from "@/lib/env";
import type { PeppolDocument } from "@/lib/peppol";

import { recommandAccessPoint } from "./recommand";

/**
 * A Peppol access point (B1, D463): the vendor that carries Kaizena Flow's documents into the network, chosen and signed by the owner
 * (`docs/own-books-and-sales.md` section 6). Kaizena Flow is the sender's software; the access point is the sender's corner. Everything the
 * sending job needs of one is here, so the vendor chosen is one adapter of this shape and nothing else changes. Recommand is the one
 * signed (D1042, `recommand.ts`); without its key, `configuredAccessPoint()` is null and documents whose buyers receive e-invoices are
 * marked `waiting` and go by email as before.
 */

export type AccessPointDocument = {
  /** The UBL document (EN 16931, Peppol BIS Billing 3.0). */
  xml: string;
  document: PeppolDocument;
  /** Participant values: the seller and the buyer, `0192:923609016`. */
  sender: string;
  receiver: string;
  /** Ours, so a retry of the same document is the same message to an access point that deduplicates. */
  reference: string;
};

export type AccessPointSent =
  | { ok: true; messageId: string }
  /**
   * Not taken. `retry`: tried again later, counted against the document's tries. `hold`: the access point itself cannot be used now (its
   * key refused, it is down): this document and the rest wait for the next run untouched, and the run is reported as failing.
   */
  | { ok: false; problem: string; retry: boolean; hold?: true };
export type AccessPointStatus = { state: "sent" | "delivered" | "refused"; problem?: string };

export type AccessPoint = {
  /** Its name, kept with every message it took (`einvoice_sends.access_point`). */
  name: string;
  /**
   * Whether it sends for this seller (a participant): true for a seller registered and verified with it, false for one that is not (its
   * documents wait, and went by email), null when it could not tell (asked again on the next run). Absent: it sends for every seller.
   */
  sendsFor?(sender: string): Promise<boolean | null>;
  send(document: AccessPointDocument): Promise<AccessPointSent>;
  /** What became of a message: delivered to the receiver's access point, or refused by it. Absent when the vendor only calls back. */
  status?(messageId: string): Promise<AccessPointStatus>;
};

/** The platform's access point: Recommand once its key is set (D1042), else none. A new one for each run, so what it learned is that run's. */
export function configuredAccessPoint(): AccessPoint | null {
  const config = recommandEnv();
  return config ? recommandAccessPoint(config) : null;
}
