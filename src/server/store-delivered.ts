import "server-only";

import { sql } from "drizzle-orm";
import { z } from "zod";

import { db } from "@/db/client";

import { writeEvent } from "./return-facts";
import { col, typedRow } from "./typed-rows";

const LINE_ROW = z.object({ title: col.text, delivered: col.bool, left: col.int, withdrawing: col.bool });

export type StoreDelivered = { ok: true } | { ok: false; problem: "gone" | "withdrawing" };

/**
 * *Mark as delivered* (D1075), for digital goods the store delivers itself. The buyer agreed at checkout that the right of withdrawal ends
 * once delivery begins (CRD Art. 16(m)), so this ends it: the line's exclusion becomes `digital_content`, which the withdrawal form, the
 * emails and the database's own rule for a withdrawal's lines read. Undo gives the right back. Refused while the buyer is withdrawing: the
 * statement counts from when it was made, so a press between its two steps must not take the right away.
 */
export async function setStoreDelivered(storeId: string, orderId: string, lineId: string, delivered: boolean, accountId: string): Promise<StoreDelivered> {
  return db().transaction(async (tx): Promise<StoreDelivered> => {
    // The order first, as every other change of it does, then the line, which a withdrawal's own lines lock as well.
    await tx.execute(sql`select 1 from commerce.orders where store_id = ${storeId}::uuid and id = ${orderId}::uuid for update`);
    const line = await typedRow(
      LINE_ROW,
      sql`
      select l.title, l.store_delivered_at is not null as delivered,
        l.quantity - commerce.returned_quantity(l.id) - commerce.closed_quantity(l.id) as left,
        exists (
          select 1 from commerce.withdrawal_request_lines rl
          join commerce.withdrawal_requests r on r.store_id = rl.store_id and r.id = rl.withdrawal_request_id
          where rl.store_id = l.store_id and rl.order_line_id = l.id and r.status = 'pending' and r.expires_at > now()
        ) as withdrawing
      from commerce.order_lines l
      join commerce.orders o on o.store_id = l.store_id and o.id = l.order_id and o.copied_from is null and o.status in ('paid', 'fulfilled', 'closed')
      where l.store_id = ${storeId}::uuid and l.order_id = ${orderId}::uuid and l.id = ${lineId}::uuid and l.store_delivers
      for update of l
    `,
      tx,
    );
    if (!line || line.left <= 0) return { ok: false, problem: "gone" };
    // Pressed twice, or by two people: it is as asked already.
    if (line.delivered === delivered) return { ok: true };
    if (delivered && line.withdrawing) return { ok: false, problem: "withdrawing" };
    await tx.execute(sql`
      update commerce.order_lines
      set store_delivered_at = ${delivered ? sql`now()` : sql`null`},
        withdrawal_exclusion = ${delivered ? "digital_content" : "none"}::commerce.withdrawal_exclusion
      where store_id = ${storeId}::uuid and id = ${lineId}::uuid
    `);
    await writeEvent(tx, storeId, orderId, delivered ? "order.digital_delivered" : "order.digital_undelivered", { lineId, title: line.title, by: accountId }, "staff");
    return { ok: true };
  });
}
