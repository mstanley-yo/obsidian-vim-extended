import type { TFile, MarkdownView } from "obsidian";
import { describe, expect, it, vi } from "vitest";
import type { VimEngine } from "../src/core/vim_engine";
import type { InlineTitleLocator } from "../src/title/inline_title_locator";
import { NoteTitleFeature, type NoteTitleDeps, type TitleSessionLike } from "../src/title/note_title_feature";
import type { TitleSessionOptions } from "../src/title/title_session";

const file = { path: "old.md" } as unknown as TFile;
const element = {} as HTMLElement;

function fakeSession(options: TitleSessionOptions, startError?: Error) {
  const session: TitleSessionLike & { options: TitleSessionOptions } = {
    options,
    start: vi.fn(() => {
      if (startError) throw startError;
    }),
    focus: vi.fn(),
    close: vi.fn(),
  };
  return session;
}

function setup(overrides: Partial<NoteTitleDeps> & { shown?: boolean; hasElement?: boolean; startError?: Error } = {}) {
  const focus = vi.fn();
  const view = { file, editor: { focus } } as unknown as MarkdownView;
  const sessions: ReturnType<typeof fakeSession>[] = [];
  const notify = vi.fn();
  const locator = {
    find: vi.fn(() => (overrides.hasElement === false ? null : element)),
    isShown: vi.fn(() => overrides.shown !== false),
  } as unknown as InlineTitleLocator;
  const feature = new NoteTitleFeature({
    activeNote: () => ({ file, view }),
    locator,
    vim: {} as never,
    rename: vi.fn(async () => ({ ok: true as const })),
    notify,
    createSession: (options) => {
      const s = fakeSession(options, overrides.startError);
      sessions.push(s);
      return s;
    },
    ...overrides,
  });
  let action: (() => void) | undefined;
  feature.install({
    defineAction: (_name: string, fn: () => void, keys: string) => {
      expect(keys).toBe("gt");
      action = fn;
    },
  } as unknown as VimEngine);
  feature.enable();
  return { feature, go: () => action!(), notify, sessions, focus, view };
}

describe("NoteTitleFeature", () => {
  it("does nothing while the toggle is off", () => {
    const { feature, go, sessions } = setup();
    feature.disable();
    go();
    expect(sessions).toHaveLength(0);
  });

  it("shows a notice and starts nothing when there is no inline title", () => {
    const { go, notify, sessions } = setup({ hasElement: false });
    go();
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("Show inline title"));
    expect(sessions).toHaveLength(0);
  });

  it("shows a notice when Obsidian hides the inline title", () => {
    const { go, notify, sessions } = setup({ shown: false });
    go();
    expect(notify).toHaveBeenCalledTimes(1);
    expect(sessions).toHaveLength(0);
  });

  it("starts one session, and a second gt focuses it instead of starting another", () => {
    const { go, sessions } = setup();
    go();
    go();
    expect(sessions).toHaveLength(1);
    expect(sessions[0]!.start).toHaveBeenCalledTimes(1);
    expect(sessions[0]!.focus).toHaveBeenCalledTimes(1);
  });

  it("refocuses the note body after a commit, but not after a blur", () => {
    const { go, sessions, focus } = setup();
    go();
    sessions[0]!.options.onEnd({ kind: "cancelled" });
    expect(focus).not.toHaveBeenCalled();
    go();
    sessions[1]!.options.onEnd({ kind: "committed", title: "new" });
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it("ends an open session when the feature is disabled", () => {
    const { feature, go, sessions } = setup();
    go();
    feature.disable();
    expect(sessions[0]!.close).toHaveBeenCalledTimes(1);
  });

  it("reports a session that fails to start and allows the next gt", () => {
    const { go, notify, sessions } = setup({ startError: new Error("no editor") });
    go();
    expect(notify).toHaveBeenCalledWith(expect.stringContaining("no editor"));
    go();
    expect(sessions).toHaveLength(2);
  });
});
