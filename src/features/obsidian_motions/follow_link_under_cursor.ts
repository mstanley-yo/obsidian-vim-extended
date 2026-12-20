import type { EditorLike } from "./editor_like";

/**
 * Follows the link under the cursor. On a leading "[" the cursor steps past it first (Obsidian's follow-link
 * needs the cursor inside the link), then steps back so the cursor ends where it started.
 */
export function followLinkUnderCursor(editor: EditorLike, followLink: () => void): void {
  const { line, ch } = editor.getCursor();
  const firstTwo = editor.getRange({ line, ch }, { line, ch: ch + 2 });
  let moved = 0;
  for (const char of firstTwo) {
    if (char === "[") {
      editor.exec("goRight");
      moved++;
    }
  }
  followLink();
  for (let i = 0; i < moved; i++) editor.exec("goLeft");
}
