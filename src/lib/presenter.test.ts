import { describe, expect, it } from "vitest";

import {
  cueAt,
  cueMarks,
  minutesOf,
  poseOf,
  PRESENTER_IDS,
  PRESENTER_LESSON_SECONDS,
  PRESENTERS,
  presenterOf,
  presenterSeconds,
  presenterVoice,
  readCues,
  storedCues,
} from "./presenter";

// Lessons presented by a stock AI presenter (D1004): who presents, how long a video will be, and where the slides turn in it.

describe("the presenters", () => {
  it("offers each presenter the table allows, with poses of its own", () => {
    expect(PRESENTERS.map((p) => p.id)).toEqual([...PRESENTER_IDS]);
    for (const p of PRESENTERS) expect(p.poses.length).toBeGreaterThan(0);
    expect(presenterOf("jeff")).toBeNull();
  });

  it("keeps a pose that is the presenter's, and gives their own otherwise", () => {
    const max = presenterOf("max")!;
    expect(poseOf(max, "formal")).toBe("formal");
    expect(poseOf(max, "casual-sitting")).toBe("business");
    expect(poseOf(max, null)).toBe("business");
  });

  it("speaks the store's language in a voice that suits them", () => {
    expect(presenterVoice(presenterOf("harry")!, "nb").id).toBe("nb-NO-FinnNeural");
    expect(presenterVoice(presenterOf("lisa")!, "nb").id).toBe("nb-NO-PernilleNeural");
    expect(presenterVoice(presenterOf("max")!, "sv-SE").id).toBe("sv-SE-MattiasNeural");
    expect(presenterVoice(presenterOf("meg")!, null).id).toBe("en-GB-SoniaNeural");
  });
});

describe("presenterSeconds", () => {
  it("foresees a video from its characters at the voice's pace and the pauses between lines", () => {
    expect(presenterSeconds("a".repeat(150), 0)).toBe(10);
    expect(presenterSeconds(`${"a".repeat(150)}\n${"b".repeat(150)}`, 0)).toBe(21);
    expect(presenterSeconds("a".repeat(150), 50)).toBe(7);
    expect(presenterSeconds("a".repeat(150), -50)).toBe(20);
    expect(presenterSeconds("", 0)).toBe(1);
  });

  it("holds a ten-minute lesson to about 9,000 characters", () => {
    expect(presenterSeconds("a".repeat(9000), 0)).toBeLessThanOrEqual(PRESENTER_LESSON_SECONDS);
    expect(presenterSeconds("a".repeat(9100), 0)).toBeGreaterThan(PRESENTER_LESSON_SECONDS);
  });

  it("speaks minutes to the owner in whole ones, at least one", () => {
    expect(minutesOf(10)).toBe(1);
    expect(minutesOf(150)).toBe(3);
    expect(minutesOf(1200)).toBe(20);
  });
});

describe("captions", () => {
  const cues = [
    { start: 0, end: 2, text: "Sourdough." },
    { start: 2.5, end: 4, text: "The starter." },
    { start: 4, end: 6, text: "Feeding it." },
  ];

  it("are kept short and read back; anything else is none", () => {
    expect(readCues(storedCues(cues))).toEqual(cues);
    expect(readCues([])).toBeNull();
    expect(readCues([[1, 0, "backwards"]])).toBeNull();
    expect(readCues([{ start: 0, end: 1, text: "an object" }])).toBeNull();
    expect(readCues("text")).toBeNull();
    expect(readCues([[0, 1, "x".repeat(900)]])?.[0].text).toHaveLength(500);
  });

  it("shows the caption at a second, and none in a gap", () => {
    expect(cueAt(cues, 0)?.text).toBe("Sourdough.");
    expect(cueAt(cues, 2.2)).toBeNull();
    expect(cueAt(cues, 4)?.text).toBe("Feeding it.");
    expect(cueAt(cues, 5.99)?.text).toBe("Feeding it.");
    expect(cueAt(cues, 6)).toBeNull();
    expect(cueAt([], 1)).toBeNull();
  });
});

describe("cueMarks", () => {
  it("finds the second each part begins at where its first words fall in the captions", () => {
    const parts = [["Sourdough"], ["The starter", "Feeding it"]];
    const cues = [
      { start: 0, end: 2, text: "Sourdough." },
      { start: 2.5, end: 4, text: "The starter." },
      { start: 4, end: 6, text: "Feeding it." },
    ];
    expect(cueMarks(parts, cues)).toEqual([0, 2.5]);
  });

  it("falls within a caption that holds the end of one part and the start of the next", () => {
    const parts = [["aaaa"], ["bbbb"]];
    const cues = [{ start: 10, end: 18, text: "aaaa bbbb" }];
    expect(cueMarks(parts, cues)).toEqual([0, 14]);
  });

  it("never runs backwards, and gives none when the captions are not the lesson's words", () => {
    const parts = [["one"], ["two"], ["three"]];
    const marks = cueMarks(parts, [{ start: 0, end: 3, text: "one two three" }])!;
    expect(marks).toEqual([...marks].sort((a, b) => a - b));
    expect(cueMarks(parts, [{ start: 0, end: 3, text: "something else entirely, much longer than the lesson" }])).toBeNull();
    expect(cueMarks(parts, [])).toBeNull();
    expect(cueMarks([], [{ start: 0, end: 1, text: "x" }])).toBeNull();
  });
});
