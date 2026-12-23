// How long a graphics program becomes (D1080). Direct3D and Metal write every function out in each place it is called from before they make a
// program, and a visitor waits for that: so this counts the words (names, numbers and signs) that are left when the same is done here, without
// what the program's own defines and constants rule out. It knows only the GLSL the look is written in.

type Known = Map<string, string>;

/** The text as the defines leave it, with every name they stand for put in its place. */
function told(text: string, defines: Record<string, number>): string {
  const names: Known = new Map(Object.entries(defines).map(([name, value]) => [name, `${value}`]));
  const holds = (e: string) => truth(e.replace(/\/\/.*/, "").replace(/defined\s*\(?\s*(\w+)\s*\)?/g, (_, name: string) => `${names.has(name)}`), names) === true;
  const open: { now: boolean; done: boolean }[] = [];
  const kept: string[] = [];
  for (const line of text.split("\n")) {
    const [, word, rest = ""] = /^\s*#\s*(\w+)\s*(.*)/.exec(line) ?? [];
    const top = open.at(-1);
    if (!word) {
      if (open.every(({ now }) => now)) kept.push(line);
    } else if (word.startsWith("if")) {
      const now = word === "if" ? holds(rest) : names.has(rest.split(/\s/)[0]) === (word === "ifdef");
      open.push({ now, done: now });
    } else if (word === "endif") open.pop();
    else if (word === "define" && open.every(({ now }) => now)) {
      const [, name, value] = /^(\w+)\s*(.*)/.exec(rest) ?? [];
      names.set(name, value);
    } else if (top && (word === "else" || word === "elif")) {
      top.now = !top.done && (word === "else" || holds(rest));
      top.done ||= top.now;
    }
  }
  let left = kept.join("\n").replace(/\/\/.*/g, "").replace(/\/\*[^]*?\*\//g, "");
  for (let round = 0; round < 3; round++) for (const [name, value] of names) left = left.replaceAll(new RegExp(`\\b${name}\\b`, "g"), () => value);
  return left;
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
/** Whether a condition always holds or never does; null where only the running program can say. */
function truth(whole: string, known: Known): boolean | null {
  const e = known.get(whole.trim()) ?? whole.trim();
  for (const [sign, decides] of [["||", true], ["&&", false]] as const) {
    const each = parts(e, sign);
    if (each.length === 1) continue;
    const held = each.map((part) => truth(part, known));
    return held.includes(decides) ? decides : held.includes(null) ? null : !decides;
  }
  if (e.startsWith("!") && e[1] !== "=") {
    const held = truth(e.slice(1), known);
    return held === null ? null : !held;
  }
  if (e.startsWith("(") && closed(e, 1, "()") === e.length) return truth(e.slice(1, -1), known);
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
  if (!head) return parts(text.slice(i), ";")[0].length + i + 1;
  const end = statement(text, closed(text, i + head[0].length, "()"));
  const other = head[1] === "if" ? /^\s*else\b/.exec(text.slice(end, end + 200)) : null;
  return other ? statement(text, end + other[0].length) : end;
}
/** The text without the branches its constants rule out. */
function pruned(text: string, known: Known): string {
  const find = /\bif\s*\(/g;
  let left = text;
  for (let found = find.exec(left); found; found = find.exec(left)) {
    const from = found.index + found[0].length;
    const body = closed(left, from, "()");
    const held = truth(left.slice(from, body - 1), known);
    if (held === null) continue;
    const end = statement(left, body);
    const other = /^\s*else\b/.exec(left.slice(end, end + 200));
    const last = other ? statement(left, end + other[0].length) : end;
    left = `${left.slice(0, found.index)} ${held ? left.slice(body, end) : other ? left.slice(end + other[0].length, last) : ";"} ${left.slice(last)}`;
    find.lastIndex = found.index;
  }
  return left;
}

/** How many words a program has with every function written out in each place it is called from. */
export function wordsInPlace(text: string, defines: Record<string, number>): number {
  let left = told(text, defines);
  const known: Known = new Map();
  for (const [, , list] of left.matchAll(/const (bool|int|float) ([^;]*);/g)) {
    for (const [name, value] of parts(list, ",").map((one) => one.split(/=(.*)/).map((side) => side.trim()))) {
      const held = /^\d+(\.\d+)?$/.test(value) ? value : truth(value, known);
      if (held !== null) known.set(name, `${held}`);
    }
  }
  left = pruned(left, known);
  const bodies = new Map<string, string>();
  for (const found of left.matchAll(/(?:^|[\n}])\s*(\w+)\s+(\w+)\s*\([^;{}]*\)\s*\{/g)) {
    if (found[1] === "else" || found[1] === "return") continue;
    const from = found.index + found[0].length;
    bodies.set(found[2], `${bodies.get(found[2]) ?? ""} ${left.slice(from, closed(left, from, "{}") - 1)}`);
  }
  const sizes = new Map<string, number>();
  const size = (name: string): number => {
    const held = sizes.get(name);
    if (held !== undefined) return held;
    const body = bodies.get(name)!;
    let words = body.match(/[A-Za-z_]\w*|\d[\w.]*|[^\s\w]/g)?.length ?? 0;
    for (const [, called] of body.matchAll(/\b(\w+)\s*\(/g)) if (called !== name && bodies.has(called)) words += size(called);
    sizes.set(name, words);
    return words;
  };
  return size("main");
}
