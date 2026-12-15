import { afterEach, describe, expect, it, vi } from "vitest";
import { consoleLog, notificationsPort, type ToastSources } from "../../ports/notifications";
import { lentToast } from "../../shims/host-api";
import { fakeLoader, quietLog } from "./fake-loader";

afterEach(() => {
  vi.restoreAllMocks();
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

  it("take a toast the core lists in the client's tab out of the client's list once shown, twice", () => {
    vi.useFakeTimers();
    const dismiss = vi.fn();
    const shown: unknown[] = [];
    const toast = (made: unknown) => {
      shown.push(made);
      return { data: { duration: 3000 }, dismiss };
    };
    const port = notificationsPort({ lent: { toast } }, quietLog);
    port.toast(TOAST);
    port.toast({ ...TOAST, listedInClientTab: true });
    vi.advanceTimersByTime(3999);
    expect(dismiss).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(dismiss).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(5000);
    expect(dismiss).toHaveBeenCalledTimes(2);
    expect(shown).toHaveLength(2);
    vi.useRealTimers();
  });

  it("leave the entry where the toaster gives no way to take it out", () => {
    const { from, toasts } = sources();
    expect(() => notificationsPort(from, quietLog).toast({ ...TOAST, listedInClientTab: true })).not.toThrow();
    expect(toasts).toHaveLength(1);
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
    expect(debug).toHaveBeenCalledWith("a toast was shown", { ms: 3000, listed: false });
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
