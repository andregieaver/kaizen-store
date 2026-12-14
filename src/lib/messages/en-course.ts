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
  yoursCard: "The courses you have started, and where you are in each.",
  yoursNone: "You have not started a course yet.",
  seeAll: "See the courses",
};

export type CourseMessages = typeof enCourse;
