/**
 * A showroom on a store's page (D1047, `ShowroomSection`): the still picture's heading and words, and the 3D room's labels, buttons and
 * notes. Not in `t()`: only a page with a showroom loads them (`showroomText()`, so the store layout's catalogue stays within its budget),
 * and the server hands the room its words as plain strings (D212). Written by hand in nb, sv, da and en; another language's come from its
 * AI translation, key by key (`ui:showroom.*`). `{n}` and `{i}` are numbers and `{name}` the work's title, filled in; `{date}` is a moment its
 * works can be bought from or until (D1053), written in the store's time zone (`momentWords()`); `{title}` is the set's a work is sold in (D1078).
 */
export const enShowroom = {
  title: "Step into the showroom",
  text: "Walk through the room and see every work as it hangs, with its title and price on the wall beside it.",
  textSized: "Walk through the room and see every work at its real size, with its title, size and price on the wall beside it.",
  enter: "Enter the showroom",
  workOne: "{n} work on the wall",
  workMany: "{n} works on the walls",
  twoRooms: "{n} works in two rooms",
  list: "All the works",
  listOpen: "See the works as a list",
  room: "The showroom in 3D",
  canvas: "The room in 3D. Drag to look around; the arrow keys walk from work to work.",
  loading: "Hanging the works …",
  leave: "Leave",
  hint: "Drag to look around. Tap a work to step up to it.",
  around: "Look around",
  aroundText: "Step up to any work to see its title and price.",
  aroundTextSized: "Step up to any work to see its title, size and price.",
  first: "Start with the first",
  count: "{i} of {n}",
  previous: "Previous work",
  next: "Next work",
  share: "Copy link",
  shared: "Link copied.",
  no3d: "This browser cannot show the room in 3D. Every work is in the list below.",
  failed: "The room could not be loaded just now. Every work is in the list below.",
  lost: "The browser closed the room to free memory. Every work is in the list below.",
  framed: "Framed",
  unframed: "Without frame",
  sold: "Sold",
  buyFrom: "Can be bought from {date}",
  buyUntil: "Can be bought until {date}",
  buyEnded: "No longer for sale",
  setToo: "Also sold as a set",
  setOnly: "Sold only as a set",
  setWorks: "{n} works together",
  addSet: "Add the set to cart",
  onlyInSet: "Sold only as part of “{title}”",
  viewSet: "See the set",
  bid: "Place a bid",
  worksFrom: "The works can be bought from {date}",
  worksUntil: "The works can be bought until {date}",
  worksEnded: "The works are no longer for sale",
};

export type ShowroomMessages = typeof enShowroom;
