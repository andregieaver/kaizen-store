// How long a graphics program becomes (D1080). Direct3D and Metal write every function out in each place it is called from before they make a
// program, and a visitor waits for that: so this counts the words (names, numbers and signs) that are left when the same is done here, without
// what the program's own defines and constants rule out. It knows only the GLSL the look is written in.

type Known = Map<string, string>;

interface Line { text: string; word: string; rest: string }
const lined = new Map<string, Line[]>();
/** A shader's lines without its comments, each with the word and the rest of what it tells the compiler, if it does. */
function linesOf(text: string): Line[] {
  if (!lined.has(text)) {
    const bare = text.replace(/\/\*[^]*?\*\//g, "").replace(/\/\/.*/g, "");
    lined.set(text, bare.split("\n").map((text) => {
      const [, word = "", rest = ""] = /^\s*#\s*(\w+)\s*(.*)/.exec(text) ?? [];
      return { text, word, rest };
    }));
  }
  return lined.get(text)!;
}
/** The text as the defines leave it, and what every name they give stands for. */
function told(text: string, defines: Record<string, number>): { left: string; names: Known } {
  const names: Known = new Map(Object.entries(defines).map(([name, value]) => [name, `${value}`]));
  const holds = (e: string) => truth(e.replace(/defined\s*\(?\s*(\w+)\s*\)?/g, (_, name: string) => `${names.has(name)}`), names) === true;
  const open: { now: boolean; done: boolean }[] = [];
  const kept: string[] = [];
  for (const { text: line, word, rest } of linesOf(text)) {
    const top = open.at(-1);
    const now = open.every((one) => one.now);
    if (!word) {
      if (now) kept.push(line);
    } else if (word.startsWith("if")) {
      const held = word === "if" ? holds(rest) : names.has(rest.split(/\s/)[0]) === (word === "ifdef");
      open.push({ now: held, done: held });
    } else if (word === "endif") open.pop();
    else if (word === "define" && now) {
      const [, name, value] = /^(\w+)\s*(.*)/.exec(rest) ?? [];
      names.set(name, value);
    } else if (top && (word === "else" || word === "elif")) {
      top.now = !top.done && (word === "else" || holds(rest));
      top.done ||= top.now;
    }
  }
  return { left: kept.join("\n"), names };
}

/** The place after the bracket that closes the one opened before `from`. */
function closed(text: string, from: number, [on, off]: "()" | "{}"): number {
  let i = from;
  for (let deep = 1; deep > 0; i++) deep += text[i] === on ? 1 : text[i] === off ? -1 : 0;
  return i;
}
/** What a sign stands between, outside of all brackets. */
function parts(e: string, sign: string): string[] {
  const found: string[] = [];
  let [deep, last] = [0, 0];
  for (let i = 0; i < e.length; i++) {
    if ("([".includes(e[i])) deep++;
    else if (")]".includes(e[i])) deep--;
    else if (deep === 0 && e.startsWith(sign, i)) {
      found.push(e.slice(last, i));
      last = i + sign.length;
      i = last - 1;
    }
  }
  return [...found, e.slice(last)];
}
/**
 * Whether a condition always holds or never does; null where only the running program can say. `whole`: as a browser has it, which goes through a program before the graphics card's own compiler does. It says so only
 * where every part of the condition is known: of `false && lit` it does not.
 */
function truth(asked: string, known: Known, whole = false): boolean | null {
  const e = known.get(asked.trim()) ?? asked.trim();
  for (const [sign, decides] of [["||", true], ["&&", false]] as const) {
    const each = parts(e, sign);
    if (each.length === 1) continue;
    const held = each.map((part) => truth(part, known, whole));
    return held.includes(null) && (whole || !held.includes(decides)) ? null : held.includes(decides) ? decides : !decides;
  }
  if (e.startsWith("!") && e[1] !== "=") {
    const held = truth(e.slice(1), known, whole);
    return held === null ? null : !held;
  }
  if (e.startsWith("(") && closed(e, 1, "()") === e.length) return truth(e.slice(1, -1), known, whole);
  const number = (side: string) => (/^\d+(\.\d+)?$/.test(known.get(side) ?? side) ? Number(known.get(side) ?? side) : null);
  const [, a, sign, b] = /^([\w.]+)\s*(==|!=|<|>)\s*([\w.]+)$/.exec(e) ?? [];
  const [left, right] = [a, b].map((side) => (side ? number(side) : null));
  if (left !== null && right !== null) return { "==": left === right, "!=": left !== right, "<": left < right, ">": left > right }[sign] ?? null;
  return e === "true" || e === "1" ? true : e === "false" || e === "0" ? false : null;
}
/** The end of the statement that begins here. */
function statement(text: string, from: number): number {
  const i = from + /^\s*/.exec(text.slice(from))![0].length;
  if (text[i] === "{") return closed(text, i + 1, "{}");
  const head = /^(if|for|while)\s*\(/.exec(text.slice(i, i + 12));
  if (!head) {
    let end = i;
    for (let deep = 0; end < text.length && (deep > 0 || text[end] !== ";"); end++) deep += "([".includes(text[end]) ? 1 : ")]".includes(text[end]) ? -1 : 0;
    return end + 1;
  }
  const end = statement(text, closed(text, i + head[0].length, "()"));
  const other = head[1] === "if" ? /^\s*else\b/.exec(text.slice(end, end + 200)) : null;
  return other ? statement(text, end + other[0].length) : end;
}
/** The text without the branches its constants rule out. */
function pruned(text: string, known: Known, whole = false): string {
  const find = /\bif\s*\(/g;
  let left = text;
  for (let found = find.exec(left); found; found = find.exec(left)) {
    const from = found.index + found[0].length;
    const body = closed(left, from, "()");
    const held = truth(left.slice(from, body - 1), known, whole);
    if (held === null) continue;
    const end = statement(left, body);
    const other = /^\s*else\b/.exec(left.slice(end, end + 200));
    const last = other ? statement(left, end + other[0].length) : end;
    left = `${left.slice(0, found.index)} ${held ? left.slice(body, end) : other ? left.slice(end + other[0].length, last) : ";"} ${left.slice(last)}`;
    find.lastIndex = found.index;
  }
  return left;
}

const cut = new Map<string, Map<string, string>>();
/** The functions of a program by name, and how to have each without the branches the program's constants rule out. `names`: more that is known. Most stand in many programs alike, so each is cut once. */
function bodiesOf(left: string, names?: Known, whole = false): { bodies: Map<string, string>; of: (name: string) => string } {
  const known: Known = new Map(names);
  for (const [, , list] of left.matchAll(/const (bool|int|float) ([^;]*);/g)) {
    for (const [name, value] of parts(list, ",").map((one) => one.split(/=(.*)/).map((side) => side.trim()))) {
      const held = /^\d+(\.\d+)?$/.test(value) ? value : truth(value, known);
      if (held !== null) known.set(name, `${held}`);
    }
  }
  const bodies = new Map<string, string>();
  for (const found of left.matchAll(/(?:^|[\n}])\s*(\w+)\s+(\w+)\s*\([^;{}]*\)\s*\{/g)) {
    if (found[1] === "else" || found[1] === "return") continue;
    const from = found.index + found[0].length;
    bodies.set(found[2], `${bodies.get(found[2]) ?? ""} ${left.slice(from, closed(left, from, "{}") - 1)}`);
  }
  const settled = JSON.stringify([whole, ...known]);
  const done = cut.get(settled) ?? cut.set(settled, new Map()).get(settled)!;
  return { bodies, of: (name) => done.get(bodies.get(name)!) ?? done.set(bodies.get(name)!, pruned(bodies.get(name)!, known, whole)).get(bodies.get(name)!)! };
}

/** Which pictures a program reads by a browser's count, which refuses it for one too many: those named in its main part, and in all that this calls. */
export function picturesRead(text: string, defines: Record<string, number>): string[] {
  const { left, names } = told(text, defines);
  const { bodies, of } = bodiesOf(left, names, true);
  const pictures = new Set([...left.matchAll(/^uniform (?:\w+ )?[iu]?sampler\w+ ([^;]+);/gm)].flatMap(([, list]) => list.split(",").map((name) => name.trim())));
  const [found, asked] = [new Set<string>(), new Set(["main"])];
  for (const name of asked) for (const word of new Set((bodies.has(name) ? of(name) : names.get(name)!).match(/[A-Za-z_]\w*/g))) {
    if (pictures.has(word)) found.add(word);
    else if (bodies.has(word) || names.has(word)) asked.add(word);
  }
  return [...found].sort();
}

/** How many words a program has with every function written out in each place it is called from. */
export function wordsInPlace(text: string, defines: Record<string, number>): number {
  const { left: said, names } = told(text, defines);
  let left = said;
  for (let round = 0; round < 3; round++) left = left.replace(/[A-Za-z_]\w*/g, (word) => names.get(word) ?? word);
  const { bodies, of } = bodiesOf(left);
  const sizes = new Map<string, number>();
  const size = (name: string): number => {
    const held = sizes.get(name);
    if (held !== undefined) return held;
    const body = of(name);
    let words = body.match(/[A-Za-z_]\w*|\d[\w.]*|[^\s\w]/g)?.length ?? 0;
    for (const [, called] of body.matchAll(/\b(\w+)\s*\(/g)) if (called !== name && bodies.has(called)) words += size(called);
    sizes.set(name, words);
    return words;
  };
  return size("main");
}
