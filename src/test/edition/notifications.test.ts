import { afterEach, describe, expect, it, vi } from "vitest";
import { consoleLog, notificationsPort, type ToastSources } from "../../ports/notifications";
import { lentToast } from "../../shims/host-api";
import { fakeLoader, quietLog } from "./fake-loader";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const TOAST = { title: "Deck Shelves", body: "Saved", kind: "success" as const, durationMs: 3000 };

function sources(over: Partial<ToastSources> = {}) {
  const fake = fakeLoader();
  const from: ToastSources = { lent: fake.loader.lent, ...over };
  return { from, toasts: fake.toasts };
}

describe("the notifications", () => {
  it("send every toast to the loader, with its texts, its time and the logo", () => {
    const { from, toasts } = sources();
    notificationsPort(from, quietLog).toast(TOAST);
    expect(toasts[0]).toMatchObject({ title: "Deck Shelves", body: "Saved", duration: 3000 });
    expect((toasts[0] as { logo: unknown }).logo).toBeTruthy();
  });

  it("send the toast's own picture in place of the logo, as for the Rewind's new edition", () => {
    const { from, toasts } = sources();
    notificationsPort(from, quietLog).toast({ ...TOAST, kind: "rewind", picture: "picture" });
    expect(toasts[0]).toMatchObject({ logo: "picture" });
  });

  it("send the loader a toast's icon and action", () => {
    const { from, toasts } = sources();
    const onActivate = () => {};
    notificationsPort(from, quietLog).toast({ ...TOAST, icon: "icon", onActivate });
    expect(toasts[0]).toMatchObject({ icon: "icon", onClick: onActivate });
  });

  it("leave every toast's entry in the client's list", () => {
    vi.useFakeTimers();
    const dismiss = vi.fn();
    const toast = () => ({ data: { duration: 3000 }, dismiss });
    notificationsPort({ lent: { toast } }, quietLog).toast(TOAST);
    vi.advanceTimersByTime(20_000);
    expect(dismiss).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("throw nothing when the loader's toaster fails", () => {
    const warn = vi.fn();
    const failing = () => {
      throw new Error("no toasts");
    };
    const { from } = sources({ lent: { toast: failing } });
    expect(() => notificationsPort(from, { ...quietLog, warn }).toast(TOAST)).not.toThrow();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("say a toast was shown only once the toaster took it", () => {
    const debug = vi.fn();
    const failing = () => {
      throw new Error("no toasts");
    };
    notificationsPort(sources({ lent: { toast: failing } }).from, { ...quietLog, debug }).toast(TOAST);
    expect(debug).not.toHaveBeenCalled();
    notificationsPort(sources().from, { ...quietLog, debug }).toast(TOAST);
    expect(debug).toHaveBeenCalledWith("a toast was shown", { ms: 3000 });
  });

  it("warn, and say nothing was shown, where the loader has no toaster", () => {
    const debug = vi.fn();
    const warn = vi.fn();
    notificationsPort({ lent: { toast: lentToast } }, { ...quietLog, debug, warn }).toast(TOAST);
    expect(warn).toHaveBeenCalledWith("the toast was not shown", { error: "Error: the loader has no toaster" });
    expect(debug).not.toHaveBeenCalled();
  });

  it("log under the plugin's name, the debug level only when asked", () => {
    const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const quiet = consoleLog(false);
    quiet.debug("a detail");
    quiet.info("started");
    quiet.error("failed", { reason: "x" });
    consoleLog(true).debug("a detail");
    expect(debug).toHaveBeenCalledTimes(1);
    expect(info).toHaveBeenCalledWith("Deck Shelves", "started");
    expect(error).toHaveBeenCalledWith("Deck Shelves", "failed", { reason: "x" });
  });
});

describe("the lender of the toaster", () => {
  const CONNECTION = "__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit";

  // A copy of the seam on a page whose entry, connection and library lend what a test gives them.
  async function seam(entry: object, connection: object) {
    vi.resetModules();
    const connect = vi.fn(() => connection);
    const toast = vi.fn(() => "the library's");
    const library = vi.fn(() => ({ toast }));
    vi.stubGlobal(CONNECTION, { connect });
    vi.stubGlobal("DFL", Object.defineProperty({}, "toaster", { get: library }));
    const { definePlugin, lentToast: show } = await import("../../shims/host-api");
    definePlugin(() => undefined)(entry);
    return { show, connect, library };
  }
  const lending = (answer: string) => ({ toaster: { toast: () => answer } });

  it("is the entry's object where it has one, with neither of the others asked", async () => {
    const connection = lending("the connection's");
    const { show, connect, library } = await seam(lending("the entry's"), connection);
    expect(show(TOAST)).toBe("the entry's");
    expect(connect).not.toHaveBeenCalled();
    expect(library).not.toHaveBeenCalled();
  });

  it("is the connection next, and the library only where neither has one", async () => {
    const connected = await seam({}, lending("the connection's"));
    expect(connected.show(TOAST)).toBe("the connection's");
    expect(connected.library).not.toHaveBeenCalled();
    const alone = await seam({ toaster: {} }, {});
    expect(alone.show(TOAST)).toBe("the library's");
    expect(alone.library).toHaveBeenCalledTimes(1);
  });
});
