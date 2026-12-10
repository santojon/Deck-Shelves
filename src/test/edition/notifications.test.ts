// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { consoleLog, notificationsPort, type ToastSources } from "../../ports/notifications";
import { fakeLoader, quietLog } from "./fake-loader";

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.replaceChildren();
});

const TOAST = { title: "Deck Shelves", body: "Saved", kind: "success" as const, durationMs: 3000 };

// A root that writes what it is given as text, as a stand-in for the client's React DOM.
function textRoot(host: Element) {
  return {
    render: (element: { props: { look: { body: string } } }) => {
      host.textContent = element.props.look.body;
    },
    unmount: () => {
      host.textContent = "";
    },
  };
}

function sources(over: Partial<ToastSources> = {}) {
  const fake = fakeLoader();
  const from: ToastSources = {
    page: () => document,
    rootIn: textRoot,
    gameRunning: () => false,
    lent: fake.loader.lent,
    ...over,
  };
  return { from, toasts: fake.toasts };
}

describe("the notifications", () => {
  it("draw the plugin's own toast on the page, gone after its time", () => {
    vi.useFakeTimers();
    const { from, toasts } = sources();
    notificationsPort(from, quietLog).port.toast(TOAST);
    expect(document.querySelector("[data-ds-toast]")?.textContent).toBe("Saved");
    expect(toasts).toHaveLength(0);
    vi.advanceTimersByTime(3000);
    expect(document.querySelector("[data-ds-toast]")).toBeNull();
  });

  it("show one toast at a time, and take it away when the bindings stop", () => {
    const { from } = sources();
    const notifications = notificationsPort(from, quietLog);
    notifications.port.toast(TOAST);
    notifications.port.toast({ ...TOAST, body: "Exported" });
    expect(document.querySelectorAll("[data-ds-toast]")).toHaveLength(1);
    expect(document.querySelector("[data-ds-toast]")?.textContent).toBe("Exported");
    notifications.stop();
    expect(document.querySelector("[data-ds-toast]")).toBeNull();
  });

  it("send the loader a toast with an action, its texts, its icon and the logo", () => {
    const { from, toasts } = sources();
    const onActivate = () => {};
    notificationsPort(from, quietLog).port.toast({ ...TOAST, icon: "icon", onActivate });
    expect(document.querySelector("[data-ds-toast]")).toBeNull();
    expect(toasts[0]).toMatchObject({
      title: "Deck Shelves",
      body: "Saved",
      duration: 3000,
      icon: "icon",
      onClick: onActivate,
    });
    expect((toasts[0] as { logo: unknown }).logo).toBeTruthy();
  });

  it("send the loader the toasts of a game running or of a page with no root to draw in", () => {
    const running = sources({ gameRunning: () => true });
    notificationsPort(running.from, quietLog).port.toast(TOAST);
    const rootless = sources({ rootIn: () => undefined });
    notificationsPort(rootless.from, quietLog).port.toast(TOAST);
    expect([running.toasts.length, rootless.toasts.length]).toEqual([1, 1]);
    expect(document.querySelector("[data-ds-toast]")).toBeNull();
  });

  it("throw nothing when the loader's toaster fails", () => {
    const warn = vi.fn();
    const failing = () => {
      throw new Error("no toasts");
    };
    const { from } = sources({ page: () => undefined, lent: { toast: failing } });
    expect(() => notificationsPort(from, { ...quietLog, warn }).port.toast(TOAST)).not.toThrow();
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
