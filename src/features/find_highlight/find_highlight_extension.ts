import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { CharOccurrenceFinder, type TextSegment } from "../../core/char_occurrence_finder";

export interface CharSearch {
  char: string;
  /** Document offset of the Vim cursor. */
  cursor: number;
}

export const setCharSearch = StateEffect.define<CharSearch | null>();

interface ActiveSearch {
  char: string;
  cursor: number;
  /** Line of the cursor when the search ran; the marks go when the selection leaves it. */
  line: number;
}

const searchField = StateField.define<ActiveSearch | null>({
  create: () => null,
  update(value, tr) {
    for (const effect of tr.effects) {
      if (effect.is(setCharSearch)) return effect.value ? activate(tr.state, effect.value) : null;
    }
    if (tr.docChanged) return null;
    if (tr.selection && value && tr.state.doc.lineAt(tr.state.selection.main.head).number !== value.line) {
      return null;
    }
    return value;
  },
  provide: (field) =>
    // Lets styles.css stop the cursor blinking while the marks are showing.
    EditorView.editorAttributes.from(field, (search): Record<string, string> =>
      search ? { class: "vim-ext-find-active" } : {},
    ),
});

function activate(state: EditorView["state"], search: CharSearch): ActiveSearch | null {
  if (search.cursor < 0 || search.cursor > state.doc.length) return null;
  return { char: search.char, cursor: search.cursor, line: state.doc.lineAt(search.cursor).number };
}

const finder = new CharOccurrenceFinder();
const targetMark = Decoration.mark({ class: "vim-ext-find-target" });

/** Marks every occurrence on screen (the visible ranges) except the cursor cell. */
function buildMarks(view: EditorView): DecorationSet {
  const search = view.state.field(searchField);
  if (!search) return Decoration.none;
  const segments: TextSegment[] = view.visibleRanges.map((range) => ({
    from: range.from,
    text: view.state.sliceDoc(range.from, range.to),
  }));
  const marks = finder
    .find(segments, search.char)
    .filter((offset) => offset !== search.cursor)
    .map((offset) => targetMark.range(offset, offset + search.char.length));
  return Decoration.set(marks);
}

const marksPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildMarks(view);
    }

    update(update: ViewUpdate) {
      const changed =
        update.docChanged ||
        update.viewportChanged ||
        update.startState.field(searchField) !== update.state.field(searchField);
      if (changed) this.decorations = buildMarks(update.view);
    }
  },
  { decorations: (plugin) => plugin.decorations },
);

export function findHighlightExtension(): Extension {
  return [searchField, marksPlugin];
}
