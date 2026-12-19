import { z } from "zod";

/**
 * The address a shopper types for something sent to them later, without a checkout between (a subscription box, D102; a work won at
 * auction, D1058). The country is never typed: it is the country of the store's market they are in. Server code only (zod).
 */
export const addressInput = z.object({
  name: z.string().trim().min(1).max(120),
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200),
  postalCode: z.string().trim().min(1).max(20),
  city: z.string().trim().min(1).max(100),
  phone: z.string().trim().max(40),
});

export type DeliveryAddressInput = z.infer<typeof addressInput>;

/** The address a form holds, as its fields are named (`name`, `line1`, `line2`, `postalCode`, `city`, `phone`); null when one is missing or too long. */
export function addressOfForm(form: FormData): DeliveryAddressInput | null {
  const typed = addressInput.safeParse({
    name: form.get("name") ?? "",
    line1: form.get("line1") ?? "",
    line2: form.get("line2") ?? "",
    postalCode: form.get("postalCode") ?? "",
    city: form.get("city") ?? "",
    phone: form.get("phone") ?? "",
  });
  return typed.success ? typed.data : null;
}
