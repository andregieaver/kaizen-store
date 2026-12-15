/**
 * A store's courses on its site (D995, `docs/courses.md`): the list, a course's page, a lesson's page and My account's courses. Not in `t()`:
 * only a course's pages load them (`courseText()`, so the store layout's catalogue stays within its budget). Written by hand in nb, sv, da
 * and en; another language's come from its AI translation, key by key (`ui:course.*`). `{n}`, `{done}`, `{total}` and `{title}` are filled in.
 */
export const enCourse = {
  title: "Courses",
  none: "No courses yet.",
  lessonOne: "{n} lesson",
  lessonMany: "{n} lessons",
  minutes: "{n} min",
  free: "Free",
  email: "Free with email",
  members: "For members",
  paid: "Paid",
  lessons: "Lessons",
  start: "Start the course",
  continue: "Continue",
  again: "Go through it again",
  progress: "{done} of {total} lessons done",
  finished: "You finished this course.",
  preview: "Free preview",
  done: "Done",
  /** A course with a gate: the line above its box. */
  emailLead: "Enter your email to take this course. It is free.",
  membersLead: "This course is for members.",
  /** A reader who is not signed in: progress is kept for a signed-in customer only. */
  signInToKeep: "Sign in to keep track of the lessons you have done.",
  signIn: "Sign in",
  allLessons: "All lessons",
  lessonOf: "Lesson {n} of {total}",
  markDone: "Mark as done",
  doneNext: "Done, next lesson",
  finish: "Finish the course",
  notDone: "Mark as not done",
  previous: "Previous",
  next: "Next",
  /** A lesson of a course the reader may not take yet: its page sends them to the course. */
  locked: "This lesson is part of {title}. Open the course to take it.",
  openCourse: "Open the course",
  /** My account. */
  yours: "Your courses",
  yoursCard: "The courses you have started or bought, and where you are in each.",
  yoursNone: "You have not started a course yet.",
  seeAll: "See the courses",
  /** A paid course (D998): its price, how long it stays theirs, the button, what pressing it agrees to, and a buyer signing in. */
  buyLead: "The whole course, every lesson, for {price}.",
  buyForGood: "Yours to take for good.",
  buyDays: "Yours to take for {days} days.",
  buy: "Buy the course, {price}",
  buyConsent: "I agree that the course opens straight after payment, and understand that I then lose the right of withdrawal.",
  boughtSignIn: "Already bought it? Sign in with the email you paid with.",
  notSold: "This course is not for sale in your country.",
  /** Payments are off where the course is sold (D1008): no button that would go nowhere. */
  buyLater: "This course cannot be bought just yet.",
  /** The order page of a course bought: its link, and the email to sign in with. */
  orderCourse: "Take the course",
  orderNote: "If the course asks, sign in with {email}.",
  /** A lesson read aloud (D1001): the player's name, and the line that says an AI voice reads it (AI Act Art. 50). */
  listen: "Listen to the lesson",
  aiVoice: "Read aloud by an AI voice.",
  /** A lesson's slides (D1002): the deck's name, its buttons and where the learner is. */
  slides: "Slides",
  previousSlide: "Previous",
  nextSlide: "Next",
  slideOf: "Slide {n} of {total}",
  /** A lesson presented by a stock AI presenter (D1004): its player's buttons, and the line that says an AI avatar and voice present it (AI Act Art. 50). */
  presenter: "The lesson's presenter",
  aiPresenter: "Presented by an AI avatar and voice.",
  play: "Play",
  pause: "Pause",
  captions: "Captions",
  seek: "Where in the lesson",
  /** Lessons that open over time (D1016): a lesson not open yet, Start, the switch of the email the morning one opens, a stop link's box, and that email. */
  opensOn: "Opens {date}",
  opensAfter: "Opens {n} days after you start",
  opensAfterOne: "Opens the day after you start",
  notOpen: "This lesson opens {date}.",
  notOpenAfter: "This lesson opens {n} days after you start the course.",
  nextOpens: "The next lesson opens {date}.",
  startNote: "Some lessons open over time, counted from the day you start.",
  emailsOn: "We email you the morning a lesson opens.",
  emailsOff: "You get no email when a lesson opens.",
  emailsStop: "Stop these emails",
  emailsStart: "Email me when a lesson opens",
  stopAsk: "Stop the emails about new lessons in {title}?",
  stopButton: "Stop the emails",
  stopped: "Done. You get no more emails about new lessons in {title}.",
  openingSubject: "A new lesson is open: {title}",
  openingManySubject: "{n} new lessons are open in {course}",
  openingHeading: "A new lesson is open",
  openingManyHeading: "New lessons are open",
  openingIntro: "“{title}” in {course} opens today.",
  openingManyIntro: "These lessons in {course} open today:",
  openingButton: "Open the lesson",
  openingWhy: "You get this email because you started {course}.",
};

export type CourseMessages = typeof enCourse;
