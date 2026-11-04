/** Vim style: the cursor line shows its absolute number, every other line its distance from the cursor. */
export function relativeLineNumber(lineNumber: number, cursorLine: number): number {
  return lineNumber === cursorLine ? lineNumber : Math.abs(lineNumber - cursorLine);
}
