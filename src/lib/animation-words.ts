/**
 * The builder's words for the Animation component (D538), in English: the `animation` area's catalogue (`admin-messages/animation.en.ts`).
 * The fields read the area (`useAdminText("animation")`), which comes with the settings panel's words in every language (bloat review
 * step 2.27), so this module is in no client part's scripts; the browser fetches it only on a fault (`admin-text-later.ts`).
 */
export const ANIMATION_WORDS = {
  none: "No animation yet",
  upload: "Upload an animation",
  another: "Choose another animation",
  hint: "A WebM video with a see-through background, up to 20 seconds, without sound. Your browser prepares it so that it plays everywhere, iPhones too.",
  preparing: "Preparing … {percent} %",
  /** What the video is called in the media library: it holds the picture above its mask, which is odd to look at. */
  fileName: "{name} (animation: picture and mask)",
  ownSize: "Shown at {width} × {height} pixels at most.",
  description: "Description",
  descriptionHint: "What it shows, for people using screen readers. It is read while it plays and after.",
  logo: "Animated logo",
  logoHint: "Plays once when a visitor arrives, here, and then rests as the logo. It is drawn as tall as the logo, so frame it closely on the logo itself. Without one, the site's logo shows.",
  loop: "Play again and again",
  loopHint: "Off: it plays once as it comes into view and rests on its last frame. Visitors who prefer less motion see that last frame.",
  /** A Lottie, Rive or Spline in its place (D972). */
  vectorHint: "A Lottie (.json or .lottie) or Rive (.riv) file, or a WebM video with a see-through background, up to 20 seconds, without sound. Your browser prepares a video so that it plays everywhere, iPhones too.",
  kinds: { lottie: "Lottie animation", rive: "Rive animation", spline: "Spline scene" },
  spline: "Or show a Spline scene",
  splineAddress: "The scene's public address",
  splineHint: "In Spline: Export, then Public URL. It starts https://my.spline.design/. The scene loads when a visitor presses it, because it comes from Spline.",
  splineBad: "A Spline scene's address starts https://my.spline.design/.",
  splineUse: "Show this scene",
  splineShape: "Shape",
  splineShapes: { wide: "Wide", square: "Square", tall: "Tall" },
  play: "Plays",
  plays: { view: "When it comes into view", hover: "While the pointer is over it", click: "When pressed", scroll: "With the scroll" },
  playHints: {
    view: "It starts when a quarter of it is on the screen.",
    hover: "It plays forward while the pointer is over it, and back when the pointer leaves.",
    click: "A press plays it forward, the next one back.",
    scroll: "It follows the page: scrolling down plays it forward, scrolling up plays it back.",
  },
  riveScroll: "The state machine's first number input follows the scroll, from 0 to 100.",
  stateMachine: "State machine",
  stateMachineHint: "Which of the file's state machines runs. Its first unless you choose one.",
  firstMachine: "The first",
  vectorRefusals: {
    size: "That file is too large. Use one under 10 MB.",
    lottie: "That file is not a Lottie animation. Export it from your animation program as Lottie JSON or .lottie.",
    rive: "That file could not be read as a Rive file. Export it from Rive as a .riv file.",
  },
  refusals: {
    type: "Use a WebM video: the format with a see-through background that browsers can read. Most animation programs export it.",
    size: "That file is too large. Use one under 200 MB.",
    opaque: "That video has no see-through background, so it would play in a box. Use the Video component for it.",
    long: "An animation is 20 seconds at most. Use the Video component for a longer film.",
    small: "That video is too small to show.",
    browser: "This browser cannot prepare an animation. Use Chrome or Edge on a computer or an Android phone.",
    unreadable: "That file could not be read as a video.",
  },
};

export type AnimationWords = typeof ANIMATION_WORDS;
