// Formulas in a text, for the server too: `MathText`, which draws them, is a client component.
export type MathSegment = { kind: "text" | "inline" | "display"; value: string };

// Only \( … \) and \[ … \]: `$` is common in prices (011 FR-001).
const MATH = /\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]/g;

export function splitMath(text: string): MathSegment[] {
  const segments: MathSegment[] = [];
  let last = 0;
  for (const match of text.matchAll(MATH)) {
    if (match.index > last) segments.push({ kind: "text", value: text.slice(last, match.index) });
    segments.push(
      match[1] !== undefined ? { kind: "inline", value: match[1] } : { kind: "display", value: match[2] }
    );
    last = match.index + match[0].length;
  }
  if (last < text.length) segments.push({ kind: "text", value: text.slice(last) });
  return segments;
}

/** A text for where formulas cannot be drawn, such as an option of a select: without their delimiters. */
export function plainMath(text: string): string {
  return splitMath(text)
    .map((segment) => segment.value)
    .join("");
}
