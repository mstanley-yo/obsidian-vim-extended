import { RangeSetBuilder, type Extension } from "@codemirror/state";
import { EditorView, gutter } from "@codemirror/view";
import { relativeLineNumber } from "./relative_line_number";
import { RelativeLineNumberMarker } from "./relative_line_number_marker";

function markers(view: EditorView) {
  const builder = new RangeSetBuilder<RelativeLineNumberMarker>();
  const doc = view.state.doc;
  const cursorLine = doc.lineAt(view.state.selection.main.head).number;
  for (const { from, to } of view.visibleRanges) {
    for (let pos = from; pos <= to; ) {
      const line = doc.lineAt(pos);
      builder.add(
        line.from,
        line.from,
        new RelativeLineNumberMarker(relativeLineNumber(line.number, cursorLine), line.number === cursorLine),
      );
      pos = line.to + 1;
    }
  }
  return builder.finish();
}

export function relativeLineNumberGutter(): Extension {
  return [
    gutter({
      class: "cm-relative-gutter",
      markers,
      lineMarkerChange: (update) => update.selectionSet || update.viewportChanged,
      initialSpacer: () => new RelativeLineNumberMarker(99999, false),
    }),
    EditorView.baseTheme({
      ".cm-lineNumbers": { display: "none !important" },
      ".cm-relative-gutter": {
        backgroundColor: "var(--background-primary)",
        borderRight: "1px solid var(--background-modifier-border)",
        minWidth: "3.5ch",
        paddingRight: "8px",
      },
      ".cm-relative-gutter .cm-gutterElement": {
        display: "flex",
        alignItems: "center",
        justifyContent: "flex-end",
        minHeight: "var(--line-height-normal)",
        padding: "0",
      },
      ".cm-relative-lineNumber": {
        color: "var(--text-faint)",
        fontFamily: "var(--font-monospace)",
        fontSize: "1.2em",
        textAlign: "right",
        userSelect: "none",
        width: "100%",
      },
      ".cm-relative-lineNumber.current": {
        color: "var(--text-normal)",
        fontWeight: "bold",
      },
    }),
  ];
}
