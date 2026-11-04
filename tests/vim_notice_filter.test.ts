import { describe, expect, it } from "vitest";
import { VimNoticeFilter } from "../src/core/vim_notice_filter";
import type { VimAdapter } from "../src/core/vim_types";

const YANK = /^\d+ lines? yanked/;

function fakeAdapter() {
  const shown: Array<{ text: string; color?: string }> = [];
  const adapter = {
    openNotification(template: string | { textContent: string | null; style: { color: string } }) {
      if (typeof template === "string") shown.push({ text: template });
      else shown.push({ text: template.textContent ?? "", color: template.style.color });
      return () => {};
    },
  } as unknown as VimAdapter;
  return { adapter, shown };
}

const element = (text: string, color: string) => ({ textContent: text, style: { color } });

describe("VimNoticeFilter", () => {
  it("hides a notice that matches a hidden rule, whether it is a string or an element", () => {
    const { adapter, shown } = fakeAdapter();
    const filter = new VimNoticeFilter();
    filter.add(YANK, "hidden");
    filter.wrap(adapter);
    adapter.openNotification!("3 lines yanked");
    adapter.openNotification!(element('12 lines yanked into "a', "red") as never);
    expect(shown).toEqual([]);
  });

  it("keeps a matching notice but sets its colour to normal text", () => {
    const { adapter, shown } = fakeAdapter();
    const filter = new VimNoticeFilter();
    filter.add(YANK, "plain");
    filter.wrap(adapter);
    adapter.openNotification!(element("3 lines yanked", "red") as never);
    expect(shown).toEqual([{ text: "3 lines yanked", color: "var(--text-normal)" }]);
  });

  it("leaves other notices untouched, including their red", () => {
    const { adapter, shown } = fakeAdapter();
    const filter = new VimNoticeFilter();
    filter.add(YANK, "plain");
    filter.add(YANK, "hidden");
    filter.wrap(adapter);
    adapter.openNotification!(element("Pattern not found: foo", "red") as never);
    expect(shown).toEqual([{ text: "Pattern not found: foo", color: "red" }]);
  });

  it("stops applying a rule after it is removed and after unwrapping", () => {
    const { adapter, shown } = fakeAdapter();
    const filter = new VimNoticeFilter();
    const unsubscribe = filter.add(YANK, "hidden");
    const unwrap = filter.wrap(adapter);
    unsubscribe();
    adapter.openNotification!("3 lines yanked");
    expect(shown).toEqual([{ text: "3 lines yanked" }]);
    unwrap();
    adapter.openNotification!("3 lines yanked");
    expect(shown).toEqual([{ text: "3 lines yanked" }, { text: "3 lines yanked" }]);
  });
});
