import type { EditorLike } from "./editor_like";

/** Moves the cursor `repeat` lines up or down with Obsidian's own goUp/goDown, so folded lines are skipped. Stops at the document end. */
export function moveSkippingFolds(editor: EditorLike, repeat: number, direction: "up" | "down"): void {
  const command = direction === "up" ? "goUp" : "goDown";
  let { line: oldLine, ch: oldCh } = editor.getCursor();
  for (let i = 0; i < repeat; i++) {
    editor.exec(command);
    const { line, ch } = editor.getCursor();
    if (line === oldLine && ch === oldCh) return;
    oldLine = line;
    oldCh = ch;
  }
}
