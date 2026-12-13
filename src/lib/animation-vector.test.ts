import { describe, expect, it } from "vitest";

import { SPLINE_SCENE } from "./animation-model";
import { lottieSafe, lottieSize, scrollShare, splineFrameUrl, vectorFileKind, vectorPlays, vectorSize, VECTOR_SIDE } from "./animation-vector";
import { pageIssues } from "./page-a11y";
import { animationDisplaySize, blockHasContent, hasPictureBox, newPageContent, pageInput, type AnimationBlock, type PageRow } from "./page-content";
import { mapTemplateMedia } from "./template-content";

/** A Lottie, Rive or Spline in the Animation component (D972): what is taken, how it is sized, and what the rest of the builder makes of it. */

const STORE = "https://files.test/storage/v1/object/public/page-videos/s1";
const lottie = { kind: "lottie", url: `${STORE}/wave.json`, width: 1600, height: 900 };
const block = (over: Record<string, unknown> = {}) => ({ id: "a", type: "animation", animation: null, vector: lottie, alt: "A wave rolling in", ...over });
const page = (blocks: unknown[]) => ({
  ...newPageContent(),
  title: "Animation",
  slug: "animation",
  rows: [{ id: "r1", type: "row", layout: "1", columns: [{ id: "c1", blocks }] }],
});
const parse = (value: unknown) => pageInput.parse(page([value])).rows[0].columns[0].blocks[0] as AnimationBlock;
const problems = (value: unknown) => {
  const parsed = pageInput.safeParse(page([value]));
  return parsed.success ? [] : parsed.error.issues.map((issue) => issue.message);
};

describe("a chosen file", () => {
  it("is a Lottie, a packed Lottie or a Rive by its name, and nothing else", () => {
    expect(vectorFileKind("wave.json")).toBe("lottie");
    expect(vectorFileKind("Wave.LOTTIE")).toBe("dotlottie");
    expect(vectorFileKind("car.riv")).toBe("rive");
    for (const name of ["wave.webm", "wave", "wave.json.zip", "riv", ""]) expect(vectorFileKind(name), name).toBeNull();
  });

  it("is kept at its own shape, the longer side as long as a page's pictures", () => {
    expect(vectorSize(800, 450)).toEqual({ width: VECTOR_SIDE, height: 900 });
    expect(vectorSize(500, 500)).toEqual({ width: VECTOR_SIDE, height: VECTOR_SIDE });
    expect(vectorSize(400, 500)).toEqual({ width: 1280, height: VECTOR_SIDE });
    for (const [w, h] of [[0, 10], [10, -1], [Number.NaN, 10], [Number.POSITIVE_INFINITY, 10]]) expect(vectorSize(w, h)).toBeNull();
  });

  it("is a Lottie only with the fields every exporter writes", () => {
    const doc = { v: "5.7.0", fr: 30, ip: 0, op: 60, w: 512, h: 512, layers: [] };
    expect(lottieSize(doc)).toEqual({ width: VECTOR_SIDE, height: VECTOR_SIDE });
    expect(lottieSize({ ...doc, op: 0 })).toBeNull();
    expect(lottieSize({ ...doc, layers: undefined })).toBeNull();
    expect(lottieSize({ ...doc, w: "512" })).toBeNull();
    expect(lottieSize(null)).toBeNull();
    expect(lottieSize([doc])).toBeNull();
  });

  it("draws only what is inside it: pictures by address and fonts by address are taken out before it is stored", () => {
    const packed = "data:image/png;base64,iVBORw0KGgo=";
    const doc = {
      assets: [
        { id: "p1", u: "https://tracker.example/", p: "pixel.png", e: 0 },
        { id: "p2", u: "", p: packed, e: 1 },
        { id: "p3", u: "", p: "javascript:alert(1)", e: 1 },
        { id: "comp", layers: [] },
      ],
      fonts: { list: [{ fName: "Inter", fPath: "https://fonts.example/inter.css", origin: 1 }] },
    };
    const safe = lottieSafe(doc) as typeof doc;
    expect(safe.assets[0]).toEqual({ id: "p1", u: "", p: "", e: 1 });
    expect(safe.assets[1]).toEqual({ id: "p2", u: "", p: packed, e: 1 });
    expect(safe.assets[2]).toEqual({ id: "p3", u: "", p: "", e: 1 });
    expect(safe.assets[3]).toEqual({ id: "comp", layers: [] });
    expect(safe.fonts.list[0]).toEqual({ fName: "Inter", origin: 1 });
    expect(lottieSafe(null)).toBeNull();
  });
});

describe("a Spline scene", () => {
  it("is only Spline's own viewer at a scene's public address", () => {
    expect(splineFrameUrl("https://my.spline.design/untitled-3d1f0e/")).toBe("https://my.spline.design/untitled-3d1f0e/");
    expect(splineFrameUrl(" https://my.spline.design/Robot_Arm ")).toBe("https://my.spline.design/Robot_Arm/");
    expect(splineFrameUrl("https://my.spline.design/robot?x=1")).toBe("https://my.spline.design/robot/");
    for (const link of [
      "http://my.spline.design/robot/",
      "https://spline.design/robot/",
      "https://my.spline.design.evil.test/robot/",
      "https://user@my.spline.design/robot/",
      "https://my.spline.design:444/robot/",
      "https://my.spline.design/",
      "https://my.spline.design/a/b/",
      "https://my.spline.design/<script>/",
      "javascript:alert(1)",
      "",
    ])
      expect(splineFrameUrl(link), link).toBeNull();
  });

  it("is kept only as the address it is read to: the page model checks the same rule", () => {
    for (const link of ["https://my.spline.design/untitled-3d1f0e/", " https://my.spline.design/Robot_Arm ", "https://my.spline.design/robot?x=1"])
      expect(SPLINE_SCENE.test(splineFrameUrl(link) ?? ""), link).toBe(true);
    for (const kept of ["https://my.spline.design/robot", "https://my.spline.design/a/b/", "https://my.spline.design.evil.test/robot/", "https://my.spline.design/robot/?x=1"])
      expect(SPLINE_SCENE.test(kept), kept).toBe(false);
  });

  it("plays as its own file says: nothing to choose", () => {
    expect(vectorPlays("spline")).toEqual([]);
    expect(vectorPlays("lottie")).toEqual(["view", "hover", "click", "scroll"]);
    // A Rive file's state machine answers the pointer itself.
    expect(vectorPlays("rive")).toEqual(["view", "scroll"]);
  });
});

describe("with the scroll", () => {
  it("runs from 0 as it comes up from the bottom to 1 as it leaves at the top", () => {
    expect(scrollShare({ top: 1000, height: 200 }, 1000)).toBe(0);
    expect(scrollShare({ top: 400, height: 200 }, 1000)).toBe(0.5);
    expect(scrollShare({ top: -200, height: 200 }, 1000)).toBe(1);
    expect(scrollShare({ top: 2000, height: 200 }, 1000)).toBe(0);
    expect(scrollShare({ top: -900, height: 200 }, 1000)).toBe(1);
    expect(scrollShare({ top: 0, height: 0 }, 0)).toBe(0);
  });
});

describe("an Animation with a Lottie, Rive or Spline", () => {
  it("keeps the file, how it plays and its state machine, and shows as a picture of its shape", () => {
    const kept = parse(block({ play: "scroll" }));
    expect(kept.vector).toEqual(lottie);
    expect(kept.play).toBe("scroll");
    expect(blockHasContent(kept)).toBe(true);
    expect(hasPictureBox(kept)).toBe(true);
    expect(animationDisplaySize({ ...kept, maxWidth: 800 })).toEqual({ width: 800, height: 450 });
    const rive = parse(block({ vector: { kind: "rive", url: `${STORE}/car.riv`, width: 1600, height: 1600, stateMachine: " Drive " } }));
    expect(rive.vector).toEqual({ kind: "rive", url: `${STORE}/car.riv`, width: 1600, height: 1600, stateMachine: "Drive" });
  });

  it("refuses a way of playing it does not have, an address that is not a file's, and a Spline address that is not Spline's viewer", () => {
    expect(problems(block({ play: "always" })).length).toBeGreaterThan(0);
    expect(problems(block({ vector: { ...lottie, url: "javascript:alert(1)" } })).length).toBeGreaterThan(0);
    expect(problems(block({ vector: { ...lottie, kind: "gif" } })).length).toBeGreaterThan(0);
    expect(problems(block({ vector: { kind: "spline", url: "https://evil.test/scene/", width: 1600, height: 900 } }))).toContain(
      "A Spline scene's address starts https://my.spline.design/.",
    );
    expect(problems(block({ vector: { kind: "spline", url: "https://my.spline.design/robot/", width: 1600, height: 900 } }))).toEqual([]);
  });

  it("needs a description before the page is published, as a picture does", () => {
    const issues = (value: unknown) => pageIssues(pageInput.parse(page([{ id: "h", type: "heading", text: "Us", level: 1 }, value]))).filter((issue) => issue.rule === "image_alt");
    expect(issues(block({ alt: "" }))).toHaveLength(1);
    expect(issues(block())).toEqual([]);
  });

  it("is copied with its file, and a Spline scene's address stays Spline's", () => {
    const content = pageInput.parse(page([block(), block({ id: "s", vector: { kind: "spline", url: "https://my.spline.design/robot/", width: 1600, height: 900 } })]));
    // The resolver leaves out every address that is not the store's own: a Spline scene's is not asked.
    const moved = mapTemplateMedia("row", content.rows[0], (url) => (url.startsWith(STORE) ? url.replace("/s1/", "/s2/") : null));
    const [copied, scene] = (moved as PageRow).columns[0].blocks as AnimationBlock[];
    expect(copied.vector?.url).toBe(`${STORE.replace("/s1", "/s2")}/wave.json`);
    expect(scene.vector?.url).toBe("https://my.spline.design/robot/");
    const left = (mapTemplateMedia("row", content.rows[0], () => null) as PageRow).columns[0].blocks[0] as AnimationBlock;
    expect(left.vector).toBeUndefined();
    expect(blockHasContent(left)).toBe(false);
  });
});
