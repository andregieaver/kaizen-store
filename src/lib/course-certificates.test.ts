import { describe, expect, it } from "vitest";

import { CERTIFICATE_NAME_MAX, certificateDue, certificateName, isCertificateToken, newCertificateToken } from "./course-certificates";

describe("a certificate's token (D1019)", () => {
  it("is crt_ and 22 base64url characters, never the same twice, and nothing else passes", () => {
    const made = new Set(Array.from({ length: 200 }, () => newCertificateToken()));
    expect(made.size).toBe(200);
    for (const token of made) expect(isCertificateToken(token)).toBe(true);
    expect(isCertificateToken("crt_" + "a".repeat(21))).toBe(false);
    expect(isCertificateToken("crt_" + "a".repeat(23))).toBe(false);
    expect(isCertificateToken("crt_" + "a".repeat(21) + "/")).toBe(false);
    expect(isCertificateToken("doc_" + "a".repeat(22))).toBe(false);
    expect(isCertificateToken(null)).toBe(false);
  });
});

describe("the name on a certificate", () => {
  it("tidies spaces and control characters, and refuses nothing or too much", () => {
    expect(certificateName("  Ada   Lovelace ")).toBe("Ada Lovelace");
    expect(certificateName("Ada\u0000\nLovelace")).toBe("Ada Lovelace");
    expect(certificateName("Åse Ødegård")).toBe("Åse Ødegård");
    expect(certificateName("   ")).toBeNull();
    expect(certificateName(null)).toBeNull();
    expect(certificateName(42)).toBeNull();
    expect(certificateName("x".repeat(CERTIFICATE_NAME_MAX))).toHaveLength(CERTIFICATE_NAME_MAX);
    expect(certificateName("x".repeat(CERTIFICATE_NAME_MAX + 1))).toBeNull();
  });
});

describe("when a certificate is due", () => {
  const course = {
    certificates: true,
    lessonList: [
      { id: "a", quiz: null },
      { id: "b", quiz: "practice" as const },
      { id: "c", quiz: "step" as const },
    ],
  };
  const all = new Set(["a", "b", "c"]);

  it("needs every lesson done and every quiz passed, practice ones too", () => {
    expect(certificateDue(course, all, new Set(["b", "c"]))).toEqual({ due: true, finished: true, quizzesLeft: [] });
    expect(certificateDue(course, all, new Set(["c"]))).toEqual({ due: false, finished: true, quizzesLeft: ["b"] });
    expect(certificateDue(course, new Set(["a", "b"]), new Set(["b", "c"]))).toEqual({ due: false, finished: false, quizzesLeft: [] });
  });

  it("is never due for a course that gives none, or one with no lessons", () => {
    expect(certificateDue({ ...course, certificates: false }, all, all).due).toBe(false);
    expect(certificateDue({ certificates: true, lessonList: [] }, new Set(), new Set())).toEqual({ due: false, finished: false, quizzesLeft: [] });
  });
});
