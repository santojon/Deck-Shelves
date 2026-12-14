import { afterEach, describe, expect, it, vi } from "vitest";
import { consoleLog, notificationsPort, type ToastSources } from "../../ports/notifications";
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

  it("send the loader a toast's icon and action", () => {
    const { from, toasts } = sources();
    const onActivate = () => {};
    notificationsPort(from, quietLog).toast({ ...TOAST, icon: "icon", onActivate });
    expect(toasts[0]).toMatchObject({ icon: "icon", onClick: onActivate });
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
