import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { STORY_STEPS_MAX, blockShowsUnbound, blockText, pageBlockUnion, type StoryBlock, type StoryStep } from "@/lib/page-content";
import { STORY_CSS, STORY_TIMELINES } from "@/lib/story";

import { StoryView, stagePictures } from "./story-view";

const pic = (name: string) => ({ url: `https://example.com/${name}.jpg`, width: 800, height: 1000, alt: name });
const step = (id: string, picture: StoryStep["picture"] = null, title = id): StoryStep => ({ id, title, text: "", picture });
const story = (steps: StoryStep[], patch: Partial<StoryBlock> = {}): StoryBlock => ({ id: "s", type: "story", steps, ...patch });
const draw = (block: StoryBlock) => renderToStaticMarkup(createElement(StoryView, { block }));

describe("a scroll story (D963)", () => {
  it("gives the stage a picture for every step: its own, else the one before, else the first", () => {
    const [a, b] = [pic("a"), pic("b")];
    expect(stagePictures([step("1"), step("2", a), step("3"), step("4", b)])).toEqual([a, a, a, b]);
    expect(stagePictures([step("1"), step("2")])).toEqual([null, null]);
  });

  it("pairs each step with its picture by place, through one timeline a step shared with the stage", () => {
    // A timeline for every step a story can have.
    expect(STORY_TIMELINES).toBe(STORY_STEPS_MAX);
    for (let i = 0; i < STORY_TIMELINES; i++) {
      expect(STORY_CSS).toContain(`.kz-st-step:nth-child(${i + 1}){view-timeline-name:--kz-st-${i}}`);
      expect(STORY_CSS).toContain(`.kz-st-frame>.kz-st-pic:nth-child(${i + 1}){animation-timeline:--kz-st-${i}}`);
    }
    expect(STORY_CSS).toMatch(/\[data-story\]\{container-type:inline-size;timeline-scope:--kz-st-0,[^}]*--kz-st-7\}/);
  });

  it("draws the stage only where it is wide enough, motion is welcome and scroll timelines exist; each step's own picture otherwise", () => {
    const [base, wide] = STORY_CSS.split("@container (min-width:40rem){@media (prefers-reduced-motion:no-preference){@supports (animation-timeline:view()) and (timeline-scope:--a){");
    expect(base).toContain(".kz-st-stage{display:none}");
    expect(wide).toContain(".kz-st-stage{display:flex");
    expect(wide).toContain(".kz-st-step>.kz-st-pic{display:none}");
  });

  it("describes a picture the stage repeats only once, and draws no stage without a picture", () => {
    const html = draw(story([step("1", pic("a")), step("2")]));
    expect(html.match(/alt="a"/g)).toHaveLength(2); // the step's own and the stage's first
    expect(html).toContain('alt=""');
    expect(draw(story([step("1"), step("2")]))).not.toContain('class="kz-st-stage"');
    expect(draw(story([step("1", pic("a"))], { side: "left" }))).toContain('data-side="left"');
  });

  it("shows with a step that has something, its words are the page's, and it keeps to its limits", () => {
    expect(blockShowsUnbound(story([step("1", null, " ")]))).toBe(false);
    expect(blockShowsUnbound(story([step("1", pic("a"), "")]))).toBe(true);
    expect(blockText(story([{ ...step("1"), title: "Idea", text: "It starts" }, step("2", null, "Made")]))).toBe("Idea It starts Made");
    expect(pageBlockUnion.safeParse(story([step("a1")])).success).toBe(true);
    expect(pageBlockUnion.safeParse(story(Array.from({ length: 9 }, (_, i) => step(`a${i}`)))).success).toBe(false);
  });
});
