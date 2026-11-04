// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { YankNotice } from "../src/features/yank_highlight/yank_notice";

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

// Mirrors Obsidian's showConfirm: the dialog is appended first, then the message is added to it.
function showNotice(text: string): { dialog: HTMLElement } {
  const dialog = document.createElement("div");
  dialog.className = "CodeMirror-dialog CodeMirror-dialog-bottom";
  document.body.appendChild(dialog);
  const message = document.createElement("div");
  message.className = "cm-vim-message";
  message.textContent = text;
  dialog.appendChild(message);
  return { dialog };
}

const notice = new YankNotice();
afterEach(() => {
  notice.stop();
  document.body.innerHTML = "";
});

describe("YankNotice", () => {
  it("hides a yank notice that is added while watching, with or without a register", async () => {
    notice.start();
    const first = showNotice("3 lines yanked");
    const second = showNotice('12 lines yanked into "a');
    await tick();
    expect(first.dialog.style.display).toBe("none");
    expect(second.dialog.style.display).toBe("none");
  });

  it("leaves other Vim messages alone", async () => {
    notice.start();
    const search = showNotice("Pattern not found: foo");
    await tick();
    expect(search.dialog.style.display).toBe("");
  });

  it("does nothing after stop", async () => {
    notice.start();
    notice.stop();
    const late = showNotice("3 lines yanked");
    await tick();
    expect(late.dialog.style.display).toBe("");
  });
});
