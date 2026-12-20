import type { Editor } from "obsidian";

/** The Editor members used here, plus `exec`, which Obsidian runs internally but does not type. */
export type EditorLike = Pick<Editor, "getCursor" | "getRange"> & { exec(command: string): void };
