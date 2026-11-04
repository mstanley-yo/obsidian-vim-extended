/** One visual surround key: its delimiter pair and how a linewise or multi-line selection is wrapped. */
export interface Surround {
  /** The visual-mode key, e.g. g" */
  key: string;
  open: string;
  close: string;
  /** region: one pair around the region. lines: each line gets its own pair. block: fence lines above and below. */
  multiline: "region" | "lines" | "block";
  /** block only: the lines put above the first and below the last selected line. */
  block?: { open: string; close: string };
}
