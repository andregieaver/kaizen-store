/* eslint-disable */
// @ts-nocheck: a list tried in a browser by shaders.mjs; it goes with the trial, and is never in the store.
import * as S from "../../../src/lib/showroom/photo-shaders";
const head = "#version 300 es\n";
const all: [string, string, string, string][] = [
  ["room", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, ""], ["work", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define WORK 1\n"], ["dull", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define DULL 1\n#define LAID 1\n"],
  ["near", S.PHOTO_VERTEX, S.NEAR_FRAGMENT, ""], ["letters", S.LETTERS_VERTEX, S.LETTERS_FRAGMENT, ""], ["stickers", S.LETTERS_VERTEX, S.LETTERS_FRAGMENT, "#define MANY 1\n"],
  ["film", S.FLAT_VERTEX, S.FILM_FRAGMENT, ""], ["half", S.FLAT_VERTEX, S.HALF_FRAGMENT, ""], ["mix", S.MIX_VERTEX, S.MIX_FRAGMENT, ""], ["sign", S.MIX_VERTEX, S.SIGN_FRAGMENT, ""], ["flanks", S.FLANK_VERTEX, S.FLANK_FRAGMENT, ""], ["average", S.FLAT_VERTEX, S.AVERAGE_FRAGMENT, ""], ["worn", S.WORN_VERTEX, S.WORN_FRAGMENT, ""], ["gather", S.FLAT_VERTEX, S.GATHER_FRAGMENT, ""],
  ["room, garden", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define GARDEN 1\n"], ["work, garden", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define GARDEN 1\n#define WORK 1\n"], ["dull, garden", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define GARDEN 1\n#define DULL 1\n#define LAID 1\n"], ["letters, garden", S.LETTERS_VERTEX, S.LETTERS_FRAGMENT, "#define GARDEN 1\n"],
  ["room, both", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define GARDEN 1\n#define MIRRORS 1\n"], ["work, mirrors", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define MIRRORS 1\n#define WORK 1\n"], ["dull, both", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define GARDEN 1\n#define MIRRORS 1\n#define DULL 1\n#define LAID 1\n"], ["stickers, mirrors", S.LETTERS_VERTEX, S.LETTERS_FRAGMENT, "#define MANY 1\n#define MIRRORS 1\n"],
  // A program for each floor (LAID), and for what only some rooms have.
  ...[0, 1, 2, 3, 4, 5, 6].flatMap((laid) => [["room, floor " + laid, S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define LAID " + laid + "\n#define BENCHES 1\n#define " + (laid % 2 ? "SLATS" : "LACQUER") + " 1\n"], ["dull, floor " + laid, S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define DULL 1\n#define BENCHES 1\n#define SLATS 1\n#define LAID " + laid + "\n"]]) as [string, string, string, string][],
  ["room at rest, all", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define STILL 1\n#define LAID 6\n#define GARDEN 1\n#define MIRRORS 1\n#define SLATS 1\n#define BLINDS 1\n#define BENCHES 1\n"], ["work at rest, all", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define STILL 1\n#define WORK 1\n#define LAID 1\n#define GARDEN 1\n#define MIRRORS 1\n#define LACQUER 1\n#define BLINDS 1\n#define BENCHES 1\n"], ["room at rest, lacquer", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define STILL 1\n#define LAID 0\n#define LACQUER 1\n#define BENCHES 1\n"],
  ["room, all", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define LAID 6\n#define GARDEN 1\n#define MIRRORS 1\n#define SLATS 1\n#define BLINDS 1\n#define BENCHES 1\n"], ["work, all", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define WORK 1\n#define LAID 1\n#define GARDEN 1\n#define MIRRORS 1\n#define SLATS 1\n#define BLINDS 1\n#define BENCHES 1\n"],
  ["dull, all", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define DULL 1\n#define LAID 5\n#define GARDEN 1\n#define MIRRORS 1\n#define LACQUER 1\n#define BLINDS 1\n#define BENCHES 1\n"], ["letters, all", S.LETTERS_VERTEX, S.LETTERS_FRAGMENT, "#define LAID 2\n#define GARDEN 1\n#define MIRRORS 1\n#define BLINDS 1\n"],
  // Frames that suit each work: two programs for a work.
  ...["SHEETS", "BARS"].flatMap((part) => ["", "#define MATT 1\n", "#define STILL 1\n#define LAID 6\n#define GARDEN 1\n#define MIRRORS 1\n"].map((more, i) => ["work, own frames, " + part.toLowerCase() + " " + i, S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define WORK 1\n#define SUITED 1\n#define " + part + " 1\n" + more] as [string, string, string, string])),
  // The benches: a program of its own for each kind, on a walk and at rest.
  ["bench", S.BENCH_VERTEX, S.BENCH_FRAGMENT, "#define BENCHES 1\n#define LAID 1\n"], ["bench at rest", S.BENCH_VERTEX, S.BENCH_FRAGMENT, "#define STILL 1\n#define BENCHES 1\n#define LAID 0\n#define LACQUER 1\n"],
  ...["", "#define STILL 1\n"].map((still) => ["bench, all" + (still && " at rest"), S.BENCH_VERTEX, S.BENCH_FRAGMENT, still + "#define BENCHES 1\n#define LAID 6\n#define GARDEN 1\n#define MIRRORS 1\n#define SLATS 1\n#define BLINDS 1\n"]) as [string, string, string, string][],
  ["oak bench", S.OAK_VERTEX, S.OAK_FRAGMENT, "#define BENCHES 1\n#define OAKEN 1\n#define LAID 1\n"], ["oak bench at rest", S.OAK_VERTEX, S.OAK_FRAGMENT, "#define STILL 1\n#define BENCHES 1\n#define OAKEN 1\n#define LAID 0\n#define LACQUER 1\n"],
  ...["", "#define STILL 1\n"].map((still) => ["oak bench, all" + (still && " at rest"), S.OAK_VERTEX, S.OAK_FRAGMENT, still + "#define BENCHES 1\n#define OAKEN 1\n#define LAID 6\n#define GARDEN 1\n#define MIRRORS 1\n#define SLATS 1\n#define BLINDS 1\n"]) as [string, string, string, string][],
  ["dull, oak bench", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define DULL 1\n#define LAID 5\n#define BENCHES 1\n#define OAKEN 1\n"], ["room, oak bench", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define LAID 6\n#define MIRRORS 1\n#define BENCHES 1\n#define OAKEN 1\n"], ["room at rest, oak bench", S.PHOTO_VERTEX, S.PHOTO_FRAGMENT, "#define STILL 1\n#define LAID 1\n#define BENCHES 1\n#define OAKEN 1\n"],
  ...((S as any).CLOUDS_FRAGMENT ? [["cloudy", S.FLAT_VERTEX, (S as any).CLOUDS_FRAGMENT, ""]] : []) as [string, string, string, string][],

  ...((S as any).SPREAD_FRAGMENT ? [["spread", S.FLAT_VERTEX, (S as any).SPREAD_FRAGMENT, ""]] : []) as [string, string, string, string][],
  ...((S as any).WIDER_FRAGMENT ? [["wider", S.FLAT_VERTEX, (S as any).WIDER_FRAGMENT, ""], ["glare", (S as any).GLARE_VERTEX, (S as any).GLARE_FRAGMENT, ""], ["edge", (S as any).EDGE_VERTEX, (S as any).EDGE_FRAGMENT, ""]] : []) as [string, string, string, string][],
];
(window as any).tried = () => {
  const gl = document.createElement("canvas").getContext("webgl2")!; const told: string[] = [];
  for (const [name, v, f, define] of all) {
    const made = [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]].map(([kind, text]) => { const s = gl.createShader(kind as number)!; const whole = head + define + "precision highp float;\n" + text; gl.shaderSource(s, whole); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(s) ?? ""; const line = Number(/0:(\d+)/.exec(log)?.[1] ?? 0); told.push(name + ": " + log.slice(0, 700) + "\n   > " + whole.split("\n").slice(line - 2, line + 1).join("\n   > ").slice(0, 900)); } return s; });
    const p = gl.createProgram()!; made.forEach((s) => gl.attachShader(p, s)); gl.linkProgram(p);
    const ok = gl.getProgramParameter(p, gl.LINK_STATUS); const count = ok ? gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) : 0; let maps = 0;
    for (let i = 0; i < count; i++) { const u = gl.getActiveUniform(p, i)!; if ([gl.SAMPLER_2D, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_CUBE].includes(u.type as any)) maps += 1; }
    told.push(name + (ok ? ": ok, " + maps + " pictures" : ": does not link " + (gl.getProgramInfoLog(p) ?? "").slice(0, 300)));
  }
  return told.join("\n");
};
