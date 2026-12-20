/**
 * The keys typed since the last command finished, shown as " g o-" in the status bar. Esc, a finished
 * command, or a key sequence that a vimrc mapping completes all clear it (mapped keys do not always fire
 * "command done", which is why the mapping check exists).
 */
export class ChordBuffer {
  private keys: string[] = [];

  constructor(private readonly isMappedChord: (chord: string) => boolean) {}

  press(key: string): void {
    if (key === "<Esc>") {
      this.clear();
      return;
    }
    this.keys.push(key);
    if (this.isMappedChord(this.keys.join(""))) this.clear();
  }

  clear(): void {
    this.keys = [];
  }

  /** The status text: "" when empty, otherwise each key preceded by a space and a trailing dash. */
  text(): string {
    if (this.keys.length === 0) return "";
    return this.keys.map((key) => ` ${key}`).join("") + "-";
  }
}
