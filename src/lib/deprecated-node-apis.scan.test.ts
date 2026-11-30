import { existsSync, readdirSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { describe, expect, it } from "vitest";

import pkg from "../../package.json";

/**
 * No package bundled into the server calls an API Node deprecates (incident 14e4ba3d). Node keeps quiet about `new Buffer()` (DEP0005)
 * and `url.parse()` (DEP0169) in code under node_modules, but Next bundles most packages into its server chunks, where the call reads as
 * our own and writes a warning in production: web-push's url.parse() (incident 1d8e0e66) and seek-bzip's new Buffer() (incident
 * 0229864f) were each found only there. This walks every package the production dependencies bring, leaves out those the server loads
 * from node_modules (Next itself, Next's own external list and `serverExternalPackages` in next.config.ts, with what they bring), and
 * fails on a call in any other. Fix one with a patch (patches/, pnpm-workspace.yaml says why), or name the file below with why it never
 * runs on the server.
 */
const ROOT = process.cwd();
const CALLS: { api: string; pattern: RegExp }[] = [
  { api: "new Buffer() (DEP0005)", pattern: /(?<![.\w])new\s+Buffer\s*\(/ },
  { api: "url.parse() (DEP0169)", pattern: /(?<![.\w])url\.parse\s*\(/ },
];

/** Files with a call that the server never runs, each with why. A file that no longer calls one fails until its line goes. */
const NEVER_RUN: Record<string, string> = {
  "jszip/dist/jszip.js": "jszip's browser build; the server loads lib/ (its main), patched in patches/jszip.patch.",
  "mammoth/lib/docx/files.js":
    "url.parse() in uriToPath(), reached only for a linked image with externalFileAccess on, which mammoth leaves off and knowledge.ts never sets.",
};

function externalPackages(): Set<string> {
  const next = readFileSync(path.join(realpathSync(path.join(ROOT, "node_modules/next")), "dist/lib/server-external-packages.jsonc"), "utf8");
  const listed = [...next.replace(/^\s*\/\/.*$/gm, "").matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  const config = readFileSync(path.join(ROOT, "next.config.ts"), "utf8").match(/serverExternalPackages:\s*\[([^\]]*)\]/);
  const own = [...(config?.[1] ?? "").matchAll(/["']([^"']+)["']/g)].map((m) => m[1]);
  return new Set(["next", ...listed, ...own]);
}

function packageDir(name: string, from: string): string | null {
  for (let dir = from; ; dir = path.dirname(dir)) {
    const candidate = path.join(dir, "node_modules", name);
    if (existsSync(path.join(candidate, "package.json"))) return realpathSync(candidate);
    if (path.dirname(dir) === dir) return null;
  }
}

/** Every bundled package's folder, by its name, from the production dependencies down. */
function bundledPackages(): Map<string, string> {
  const external = externalPackages();
  const found = new Map<string, string>();
  const visit = (name: string, from: string) => {
    if (external.has(name)) return;
    const dir = packageDir(name, from);
    if (!dir || found.has(dir)) return;
    found.set(dir, name);
    const manifest = JSON.parse(readFileSync(path.join(dir, "package.json"), "utf8"));
    for (const dep of Object.keys({ ...manifest.dependencies, ...manifest.optionalDependencies })) visit(dep, dir);
  };
  for (const name of Object.keys(pkg.dependencies)) visit(name, ROOT);
  return found;
}

const SKIPPED_DIRS = new Set(["node_modules", "test", "tests", "__tests__", "example", "examples"]);
const SKIPPED_FILE = /(^test\.js$|\.tests?\.[cm]?js$|\.browser\.js$|\.min\.js$)/;

function codeFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name.startsWith(".")) return [];
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return SKIPPED_DIRS.has(entry.name) ? [] : codeFiles(full);
    return /\.[cm]?js$/.test(entry.name) && !SKIPPED_FILE.test(entry.name) ? [full] : [];
  });
}

/** Each call in the bundled packages, as `package/file: api`, comment lines left out. */
function deprecatedCalls(): { file: string; api: string }[] {
  const calls: { file: string; api: string }[] = [];
  for (const [dir, name] of bundledPackages()) {
    for (const file of codeFiles(dir)) {
      const code = readFileSync(file, "utf8")
        .split("\n")
        .filter((line) => !/^\s*(\/\/|\*|\/\*)/.test(line))
        .join("\n");
      for (const { api, pattern } of CALLS) {
        if (pattern.test(code)) calls.push({ file: `${name}/${path.relative(dir, file).split(path.sep).join("/")}`, api });
      }
    }
  }
  return calls;
}

describe("bundled server packages call no deprecated Node API (incident 14e4ba3d)", () => {
  const calls = deprecatedCalls();

  it("finds the bundled packages", () => {
    // A walk that found nothing (no install, a moved list) would pass for the wrong reason.
    expect(bundledPackages().size).toBeGreaterThan(50);
  });

  it("has no new Buffer() or url.parse() the server could run", () => {
    expect(calls.filter((call) => !(call.file in NEVER_RUN)).map((call) => `${call.file}: ${call.api}`)).toEqual([]);
  });

  it("keeps no line for a file that no longer calls one", () => {
    const calling = new Set(calls.map((call) => call.file));
    expect(Object.keys(NEVER_RUN).filter((file) => !calling.has(file))).toEqual([]);
  });

  it("jszip still packs and unpacks a file with its patch (patches/jszip.patch)", async () => {
    const mammoth = packageDir("mammoth", ROOT);
    const JSZip = createRequire(path.join(mammoth ?? ROOT, "package.json"))("jszip") as {
      new (): { file(name: string, data: string): void; generateAsync(o: { type: "nodebuffer" }): Promise<Buffer> };
      loadAsync(data: Buffer): Promise<{ file(name: string): { async(type: "string"): Promise<string> } | null }>;
    };
    const zip = new JSZip();
    zip.file("word/document.xml", "Lov om angrerett");
    const packed = await zip.generateAsync({ type: "nodebuffer" });
    expect(Buffer.isBuffer(packed)).toBe(true);
    expect(await (await JSZip.loadAsync(packed)).file("word/document.xml")?.async("string")).toBe("Lov om angrerett");
  });

  it("catches the calls it is for", () => {
    expect(CALLS[0].pattern.test("var buf = new Buffer(6);")).toBe(true);
    expect(CALLS[0].pattern.test("Buffer.alloc(6); x.new Buffer(1)")).toBe(false);
    expect(CALLS[1].pattern.test("const p = url.parse(endpoint);")).toBe(true);
    expect(CALLS[1].pattern.test("const p = urlParse(endpoint);")).toBe(false);
  });
});
