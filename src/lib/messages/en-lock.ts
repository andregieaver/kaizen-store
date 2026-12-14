/**
 * A locked page's email box (D974, `docs/locked-content.md`; a members lock's too, D979) and a locked page's card. Not in `t()`: only a page with a lock loads them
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
  /** A members lock (D979): its box signs members in, under the plans that open it. */
  memberLead: "Already a member? Sign in with your email.",
  signIn: "Sign in",
  noPlan: "You are signed in, but this email has no plan that opens this page. Choose one above.",
  memberBadge: "For members",
};

export type LockMessages = typeof enLock;
