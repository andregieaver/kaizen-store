import { ActionForm, SubmitButton, type FormState } from "@/components/admin/action-form";
import { fillWords } from "@/lib/admin-fill";
import type { StoreDeliveredWords } from "@/lib/admin-words/store-delivered";
import type { DigitalDelivery } from "@/server/orders";

/**
 * Digital goods the store delivers itself, on the order's page (D1073, D1075): what waits with *Mark as delivered*, and what was delivered
 * with *Undo*. One product has the button's plain name; several are named, as each is delivered on its own. The page binds the action.
 */
export function StoreDeliveredList({
  delivery,
  canWrite,
  when,
  act,
  words: w,
}: {
  delivery: DigitalDelivery;
  canWrite: boolean;
  when: (iso: string) => string;
  act: (lineId: string, delivered: boolean) => (state: FormState, form: FormData) => Promise<FormState>;
  words: StoreDeliveredWords;
}) {
  const waiting = delivery.lines.filter((line) => line.canMark);
  const delivered = delivery.lines.filter((line) => line.deliveredAt);
  return (
    <div className="flex flex-col gap-3">
      {delivery.direct.length > 0 && <p className="text-ink">{fillWords(w.deliverYourself, { products: delivery.direct.join(", ") })}</p>}
      {canWrite &&
        waiting.map((line) => (
          <ActionForm key={line.lineId} action={act(line.lineId, true)}>
            <SubmitButton>{waiting.length > 1 ? fillWords(w.markNamed, { product: line.title }) : w.mark}</SubmitButton>
          </ActionForm>
        ))}
      {canWrite && waiting.length > 0 && <p className="text-muted">{w.ends}</p>}
      {delivered.map((line) => (
        <div key={line.lineId} className="flex flex-wrap items-center gap-3">
          <p className="text-ink">{fillWords(w.delivered, { product: line.title, when: when(line.deliveredAt!) })}</p>
          {canWrite && (
            <ActionForm action={act(line.lineId, false)}>
              <SubmitButton variant="secondary">{delivered.length > 1 ? fillWords(w.undoNamed, { product: line.title }) : w.undo}</SubmitButton>
            </ActionForm>
          )}
        </div>
      ))}
    </div>
  );
}
