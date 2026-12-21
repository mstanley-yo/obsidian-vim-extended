import type { TFile } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import { NoteRename, type RenameHost } from "../src/title/note_rename";

function fakeFile(path: string): TFile {
  const name = path.split("/").pop()!;
  return { path, name, extension: "md" } as unknown as TFile;
}

function fakeHost(existing: string[] = [], failure?: Error) {
  const renameFile = vi.fn<(file: TFile, path: string) => Promise<void>>(async () => {
    if (failure) throw failure;
  });
  const host: RenameHost = {
    vault: { getAbstractFileByPath: (path) => (existing.includes(path) ? {} : null) },
    fileManager: { renameFile },
  };
  return { host, renameFile };
}

describe("NoteRename", () => {
  it("renames to the trimmed title, keeping the folder and extension", async () => {
    const { host, renameFile } = fakeHost();
    const result = await new NoteRename(host).rename(fakeFile("Projects/old.md"), "  new name  ");
    expect(result).toEqual({ ok: true });
    expect(renameFile).toHaveBeenCalledTimes(1);
    expect(renameFile.mock.calls[0]![1]).toBe("Projects/new name.md");
  });

  it("keeps a root-level note at the root", async () => {
    const { host, renameFile } = fakeHost();
    await new NoteRename(host).rename(fakeFile("old.md"), "new");
    expect(renameFile.mock.calls[0]![1]).toBe("new.md");
  });

  it("rejects an empty or whitespace-only title without renaming", async () => {
    for (const title of ["", "   "]) {
      const { host, renameFile } = fakeHost();
      const result = await new NoteRename(host).rename(fakeFile("old.md"), title);
      expect(result.ok).toBe(false);
      expect(renameFile).not.toHaveBeenCalled();
    }
  });

  it("rejects each character a file name cannot contain", async () => {
    for (const ch of ['*', '"', "\\", "/", "<", ">", ":", "|", "?"]) {
      const { host, renameFile } = fakeHost();
      const result = await new NoteRename(host).rename(fakeFile("old.md"), `a${ch}b`);
      expect(result.ok).toBe(false);
      expect(renameFile).not.toHaveBeenCalled();
    }
  });

  it("does nothing and reports ok when the title is unchanged", async () => {
    const { host, renameFile } = fakeHost();
    expect(await new NoteRename(host).rename(fakeFile("Projects/old.md"), "old")).toEqual({ ok: true });
    expect(renameFile).not.toHaveBeenCalled();
  });

  it("refuses a title whose note already exists", async () => {
    const { host, renameFile } = fakeHost(["Projects/taken.md"]);
    const result = await new NoteRename(host).rename(fakeFile("Projects/old.md"), "taken");
    expect(result.ok).toBe(false);
    expect(renameFile).not.toHaveBeenCalled();
  });

  it("returns the reason when the file manager throws", async () => {
    const { host } = fakeHost([], new Error("permission denied"));
    expect(await new NoteRename(host).rename(fakeFile("old.md"), "new")).toEqual({
      ok: false,
      reason: "permission denied",
    });
  });
});
