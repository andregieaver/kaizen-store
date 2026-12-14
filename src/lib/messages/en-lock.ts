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
  /** A paid page (D981): its gate sells the page, and its box signs in a reader who paid already. `{price}` and `{days}` are filled in. */
  passLead: "Read the rest of this page for {price}.",
  passForGood: "Yours to read for good.",
  passDays: "Yours to read for {days} days.",
  pay: "Pay {price}",
  passConsent: "I agree that the page opens straight after payment, and understand that I then lose the right of withdrawal.",
  passSignIn: "Already paid? Sign in with the email you paid with.",
  noPass: "You are signed in, but this email has not bought this page. Pay above to read it.",
  notSold: "This page is not for sale in your country.",
  passBadge: "Pay to read",
  readPage: "Read the page",
  readPageNote: "If the page asks, sign in with {email}.",
  /** Free pages a month (D990): the line over a page opened free, and over the lock once the month's are read. `{left}` is filled in. */
  freeLeft: "One of your free pages this month. {left} left.",
  freeLast: "Your last free page this month.",
  freeAgain: "You opened this page free this month.",
  freeSpent: "You have read your free pages this month.",
  /** Gift links (D992): the line over a page opened by a gift, and over the lock once the gift has ended or was stopped. */
  gift: "A gift: this page is open to you.",
  giftEnded: "The gift link to this page has ended.",
};

export type LockMessages = typeof enLock;
