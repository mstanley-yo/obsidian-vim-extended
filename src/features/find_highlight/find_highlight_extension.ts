import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import type { CharMotion } from "../../core/char_motion";
import { FindTargetFinder } from "./find_target_finder";

export interface PendingFind {
  motion: CharMotion;
  /** Document offset of the Vim cursor. */
  cursor: number;
}

export const setPendingFind = StateEffect.define<PendingFind | null>();

const finder = new FindTargetFinder();
const targetMark = Decoration.mark({ class: "vim-ext-find-target" });

function buildDecorations(doc: EditorView["state"]["doc"], pending: PendingFind): DecorationSet {
  if (pending.cursor < 0 || pending.cursor > doc.length) return Decoration.none;
  const line = doc.lineAt(pending.cursor);
  const ranges = finder.find(line.text, pending.cursor - line.from, pending.motion);
  return Decoration.set(ranges.map((r) => targetMark.range(line.from + r.from, line.from + r.to)));
}

const findTargetField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setPendingFind)) {
        return effect.value ? buildDecorations(tr.state.doc, effect.value) : Decoration.none;
      }
    }
    // Marks are only valid for the cursor/document they were computed for.
    return tr.docChanged || tr.selection ? Decoration.none : value;
  },
  provide: (field) => EditorView.decorations.from(field),
});

export function findHighlightExtension(): Extension {
  return findTargetField;
}
