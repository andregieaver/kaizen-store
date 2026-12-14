/**
 * A locked page's email box (D974, `docs/locked-content.md`) and a locked page's card. Not in `t()`: only a page with a lock loads them
 * (`lockText()`, so the store layout's catalogue stays within its budget), and the server hands the box its words as props (D212). Written
 * by hand in nb, sv, da and en; another language's come from its AI translation, key by key (`ui:lock.*`).
 */
export const enLock = {
  email: "Your email",
  button: "Read on",
  note: "We will email you a code. No password.",
  code: "The code from the email",
  open: "Open",
  otherEmail: "Use another email",
  failed: "That did not work. Try again.",
  badge: "Free with email",
};

export type LockMessages = typeof enLock;
