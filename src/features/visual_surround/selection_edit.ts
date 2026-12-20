/** The text changes for a fence/wrap, and where the caret goes afterwards (in the new document). */
export interface SelectionEdit {
  changes: Array<{ from: number; insert: string }>;
  caret: number;
}
