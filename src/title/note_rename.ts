import type { TFile } from "obsidian";
import type { RenameResult } from "./title_result";

/** The parts of the vault and the file manager that a rename uses. */
export interface RenameHost {
  vault: { getAbstractFileByPath(path: string): unknown };
  fileManager: { renameFile(file: TFile, newPath: string): Promise<void> };
}

/** Characters Obsidian does not allow in a file name. */
const FORBIDDEN = /[*"\\/<>:|?]/;

/**
 * Renames a note to a new title. The note keeps its folder and extension; Obsidian's file manager updates the
 * links. This is the only class that renames a note.
 */
export class NoteRename {
  constructor(private readonly host: RenameHost) {}

  async rename(file: TFile, title: string): Promise<RenameResult> {
    const name = title.trim();
    if (name === "") return { ok: false, reason: "The title is empty; the note keeps its name." };
    if (FORBIDDEN.test(name)) {
      return { ok: false, reason: `The title has a character a file name cannot contain: * " \\ / < > : | ?` };
    }
    // file.path ends with file.name, so the part before it is the folder with its trailing slash (or "").
    const folder = file.path.slice(0, file.path.length - file.name.length);
    const target = `${folder}${name}.${file.extension}`;
    if (target === file.path) return { ok: true };
    if (this.host.vault.getAbstractFileByPath(target) !== null) {
      return { ok: false, reason: `A note named "${name}" already exists here.` };
    }
    try {
      await this.host.fileManager.renameFile(file, target);
      return { ok: true };
    } catch (e) {
      return { ok: false, reason: e instanceof Error ? e.message : String(e) };
    }
  }
}
