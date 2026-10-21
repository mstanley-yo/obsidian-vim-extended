import { StateEffect, StateField, type EditorState, type Extension } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";
import { FindTargetFinder } from "./find_target_finder";

export interface CharSearch {
  char: string;
  /** Document offset of the Vim cursor. */
  cursor: number;
}

export const setCharSearch = StateEffect.define<CharSearch | null>();

interface FindMarks {
  decorations: DecorationSet;
  /** Line the marks were built for; they are dropped when the selection leaves it. */
  lineNumber: number;
}

const NO_MARKS: FindMarks = { decorations: Decoration.none, lineNumber: -1 };
const finder = new FindTargetFinder();
const targetMark = Decoration.mark({ class: "vim-ext-find-target" });

function buildMarks(state: EditorState, search: CharSearch): FindMarks {
  if (search.cursor < 0 || search.cursor > state.doc.length) return NO_MARKS;
  const line = state.doc.lineAt(search.cursor);
  const ranges = finder.find(line.text, search.cursor - line.from, search.char);
  return {
    decorations: Decoration.set(ranges.map((r) => targetMark.range(line.from + r.from, line.from + r.to))),
    lineNumber: line.number,
  };
}

const findTargetField = StateField.define<FindMarks>({
  create: () => NO_MARKS,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setCharSearch)) return effect.value ? buildMarks(tr.state, effect.value) : NO_MARKS;
    }
    if (tr.docChanged) return NO_MARKS;
    if (tr.selection && tr.state.doc.lineAt(tr.state.selection.main.head).number !== value.lineNumber) {
      return NO_MARKS;
    }
    return value;
  },
  provide: (field) => [
    EditorView.decorations.from(field, (marks) => marks.decorations),
    // Lets styles.css stop the cursor blinking while the marks are showing.
    EditorView.editorAttributes.from(field, (marks): Record<string, string> =>
      marks.lineNumber === NO_MARKS.lineNumber ? {} : { class: "vim-ext-find-active" },
    ),
  ],
});

export function findHighlightExtension(): Extension {
  return findTargetField;
}
