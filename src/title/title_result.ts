/** Outcome of renaming a note to a new title. `reason` is shown to the user as it is. */
export type RenameResult = { ok: true } | { ok: false; reason: string };
