/**
 * Saves text the browser already holds as a file (recovery codes, the AI manager's memory, a replica report, a theme's tokens): no
 * request, nothing kept. Browser only: call it from a press.
 */
export function downloadText(text: string, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}
