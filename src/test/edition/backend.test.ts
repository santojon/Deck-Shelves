import { BackendError } from "@deck-shelves/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { backendPort, CEILING_MS, CORE_VERSION_METHOD, checkedBackend } from "../../ports/backend";
import { call as seamCall } from "../../shims/host-api";
import { fakeLoader, quietLog } from "./fake-loader";

afterEach(() => vi.useRealTimers());

const reasonOf = async (call: Promise<unknown>) =>
  call.then(
    () => "answered",
    (error: unknown) => (error instanceof BackendError ? error.reason : "not a backend error"),
  );

describe("the backend", () => {
  it("sends one object of named arguments, and none when the core gives none", async () => {
    const { loader, calls } = fakeLoader({ answer: (method) => `${method} done` });
    const backend = backendPort(loader.call);
    expect(await backend.call("set_settings", { settings: { enabled: true } })).toBe(
      "set_settings done",
    );
    await backend.call("pictures_folder");
    expect(calls).toEqual([
      { method: "set_settings", args: { settings: { enabled: true } } },
      { method: "pictures_folder", args: undefined },
    ]);
  });

  it("says not ready while the loader offers no call", async () => {
    const backend = backendPort((method) => seamCall(method));
    expect(await reasonOf(backend.call("get_settings", {}))).toBe("not-ready");
  });

  it("says failed when the call rejects for any other reason", async () => {
    const backend = backendPort(async () => {
      throw new Error("method raised");
    });
    expect(await reasonOf(backend.call("get_settings", {}))).toBe("failed");
  });

  it("says timed out when no answer comes within the ceiling", async () => {
    vi.useFakeTimers();
    const backend = backendPort(() => new Promise(() => {}));
    const reason = reasonOf(backend.call("get_settings", {}));
    await vi.advanceTimersByTimeAsync(CEILING_MS);
    expect(await reason).toBe("timed-out");
  });

  it("leaves no timer behind an answered call", async () => {
    vi.useFakeTimers();
    await backendPort(async () => 1).call("get_settings", {});
    expect(vi.getTimerCount()).toBe(0);
  });

  it("offers no event subscription, the loader's backend sending none", () => {
    expect(backendPort(fakeLoader().loader.call).on).toBeUndefined();
  });
});

/** A backend whose core answer is given, recording the methods it is asked. */
function backendSaying(core: () => Promise<unknown>) {
  const asked: string[] = [];
  const port = {
    call: async (method: string) => {
      asked.push(method);
      return method === CORE_VERSION_METHOD ? core() : `${method} done`;
    },
  };
  return { asked, port };
}

describe("the backend checked against the bundle's core", () => {
  it("asks for the backend's core once, then passes every call through", async () => {
    const { asked, port } = backendSaying(async () => "1.2.0");
    const checked = checkedBackend(port, "1.2.0", quietLog);
    expect(checked.versions()).toEqual({ bundle: "1.2.0", backend: undefined });
    expect(await checked.port.call("get_settings")).toBe("get_settings done");
    expect(await checked.port.call("list_backups")).toBe("list_backups done");
    expect(asked).toEqual([CORE_VERSION_METHOD, "get_settings", "list_backups"]);
    expect(checked.versions()).toEqual({ bundle: "1.2.0", backend: "1.2.0" });
  });

  it("asks once for the calls made before the answer comes", async () => {
    const { asked, port } = backendSaying(async () => "1.2.0");
    const checked = checkedBackend(port, "1.2.0", quietLog);
    await Promise.all([checked.port.call("a"), checked.port.call("b"), checked.port.call("c")]);
    expect(asked.filter((method) => method === CORE_VERSION_METHOD)).toHaveLength(1);
  });

  it("holds every call at not ready, with the reason, when the backend runs another core", async () => {
    const warn = vi.fn();
    const { asked, port } = backendSaying(async () => "1.1.0");
    const checked = checkedBackend(port, "1.2.0", { ...quietLog, warn });
    const held = await checked.port.call("get_settings").catch((error: unknown) => error);
    expect(held).toBeInstanceOf(BackendError);
    expect((held as BackendError).reason).toBe("not-ready");
    expect((held as BackendError).message).toBe(
      "the backend runs core 1.1.0, the plugin core 1.2.0",
    );
    expect(await reasonOf(checked.port.call("list_backups"))).toBe("not-ready");
    expect(asked).toEqual([CORE_VERSION_METHOD]);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(checked.versions()).toEqual({ bundle: "1.2.0", backend: "1.1.0" });
  });

  it("holds the calls of a backend that cannot name its core", async () => {
    const failing = backendSaying(async () => {
      throw new BackendError("failed", "no such method");
    });
    const checked = checkedBackend(failing.port, "1.2.0", quietLog);
    expect(await reasonOf(checked.port.call("get_settings"))).toBe("not-ready");
    expect(checked.versions()).toEqual({ bundle: "1.2.0", backend: null });
    const silent = checkedBackend(backendSaying(async () => undefined).port, "1.2.0", quietLog);
    expect(await reasonOf(silent.port.call("get_settings"))).toBe("not-ready");
  });

  it("asks again on the next call when the backend was not up to say", async () => {
    let up = false;
    const { asked, port } = backendSaying(async () => {
      if (!up) throw new BackendError("timed-out");
      return "1.2.0";
    });
    const checked = checkedBackend(port, "1.2.0", quietLog);
    expect(await reasonOf(checked.port.call("get_settings"))).toBe("timed-out");
    expect(checked.versions().backend).toBeUndefined();
    up = true;
    expect(await checked.port.call("get_settings")).toBe("get_settings done");
    expect(asked).toEqual([CORE_VERSION_METHOD, CORE_VERSION_METHOD, "get_settings"]);
  });

  it("asks the loader's backend through the seam like any call", async () => {
    const { loader, calls } = fakeLoader({ coreVersion: "0.9.0" });
    const checked = checkedBackend(backendPort(loader.call), "1.2.0", quietLog);
    expect(await reasonOf(checked.port.call("get_settings"))).toBe("not-ready");
    expect(calls).toEqual([]);
  });
});
