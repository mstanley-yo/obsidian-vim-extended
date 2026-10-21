import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import type { TextRange } from "../../core/text_range";

export const setYankRange = StateEffect.define<TextRange | null>();

const yankMark = Decoration.mark({ class: "yank-highlight" });

const yankField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (!effect.is(setYankRange)) continue;
      const range = effect.value;
      return range && range.from < range.to
        ? Decoration.set([yankMark.range(range.from, range.to)])
        : Decoration.none;
    }
    return tr.docChanged ? value.map(tr.changes) : value;
  },
  provide: (field) => EditorView.decorations.from(field),
});

export function yankHighlightExtension(): Extension {
  return yankField;
}
