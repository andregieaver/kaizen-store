/**
 * A scroll story (D963, `StoryBlock`): its CSS, drawn with the story (`story-view.tsx`) so the site's stylesheet every page loads does not
 * carry it.
 *
 * Each step is a view timeline of its own (`--kz-st-<n>`, shared with the stage by the story's `timeline-scope`), and the stage's picture
 * of the same place fades in as its step comes to the middle of the screen and out as the next one comes; the first is there from the start
 * and the last stays. A step's words are whole in the middle of the screen and faint either side. Where the story is narrower than
 * `STORY_WIDE` (its own width, as a container, so a phone and a narrow column alike), where less motion is preferred or scroll timelines are
 * missing, the stage is not drawn and each step shows its own picture above its words.
 */

/** The story's narrowest width with the stage beside the steps. */
export const STORY_WIDE = "40rem";

/** A timeline for each step a story can have (`STORY_STEPS_MAX`, the page model's, which the browser's code never imports). */
export const STORY_TIMELINES = 8;

const STEPS = Array.from({ length: STORY_TIMELINES }, (_, i) => i);

export const STORY_CSS = `[data-story]{container-type:inline-size;timeline-scope:${STEPS.map((i) => `--kz-st-${i}`).join(",")}}
.kz-st-stage{display:none}
.kz-st-steps{display:flex;flex-direction:column;gap:3rem;margin:0;padding:0;list-style:none}
.kz-st-step{display:flex;flex-direction:column;gap:.75rem}
.kz-st-pic{display:block;width:100%;height:auto;border-radius:1rem}
@container (min-width:${STORY_WIDE}){@media (prefers-reduced-motion:no-preference){@supports (animation-timeline:view()) and (timeline-scope:--a){
.kz-st-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:clamp(2rem,6cqw,5rem)}
.kz-st-stage{display:flex;align-items:center;position:sticky;top:0;height:100vh;height:100svh;align-self:start}
[data-story][data-side=left] .kz-st-stage{order:-1}
.kz-st-steps{gap:0}
.kz-st-step{min-height:80vh;justify-content:center;animation:kz-st-text linear both;animation-timeline:view()}
.kz-st-step>.kz-st-pic{display:none}
.kz-st-frame{position:relative;width:100%;aspect-ratio:var(--kz-st-ratio,4/5);max-height:80vh;overflow:hidden;border-radius:1rem}
.kz-st-frame>.kz-st-pic{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;border-radius:0;animation:kz-st-pic linear both}
${STEPS.map((i) => `.kz-st-step:nth-child(${i + 1}){view-timeline-name:--kz-st-${i}}\n.kz-st-frame>.kz-st-pic:nth-child(${i + 1}){animation-timeline:--kz-st-${i}}`).join("\n")}
.kz-st-frame>.kz-st-pic:first-child{animation-name:kz-st-first}
.kz-st-frame>.kz-st-pic:last-child{animation-name:kz-st-last}
.kz-st-frame>.kz-st-pic:only-child{animation:none}}}}
@keyframes kz-st-pic{0%,22%{opacity:0;scale:1.06}32%,68%{opacity:1;scale:1}78%,100%{opacity:0;scale:1}}
@keyframes kz-st-first{0%,68%{opacity:1}78%,100%{opacity:0}}
@keyframes kz-st-last{0%,22%{opacity:0;scale:1.06}32%,100%{opacity:1;scale:1}}
@keyframes kz-st-text{0%,22%{opacity:.25}36%,64%{opacity:1}78%,100%{opacity:.25}}`;
