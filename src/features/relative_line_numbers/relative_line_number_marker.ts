import { GutterMarker } from "@codemirror/view";

export class RelativeLineNumberMarker extends GutterMarker {
  constructor(
    private readonly number: number,
    private readonly isCurrent: boolean,
  ) {
    super();
  }

  override eq(other: GutterMarker): boolean {
    return (
      other instanceof RelativeLineNumberMarker &&
      other.number === this.number &&
      other.isCurrent === this.isCurrent
    );
  }

  override toDOM(): Node {
    const div = document.createElement("div");
    div.className = "cm-relative-lineNumber" + (this.isCurrent ? " current" : "");
    div.textContent = String(this.number);
    return div;
  }
}
