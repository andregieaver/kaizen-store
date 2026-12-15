/**
 * The JSON object in a model's answer, which may wrap it in words or a code fence: from its first `{` to its last `}`, parsed; null when
 * there is none or it does not parse. Pure: the model's writers check what it holds themselves.
 */
export function jsonIn(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1));
  } catch {
    return null;
  }
}
