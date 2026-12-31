import { BackendError, NetworkError } from "@deck-shelves/core";
import { createAccountStore } from "@open-gaming-tools/steam";
import { describe, expect, it, vi } from "vitest";
import { backendPort } from "../../ports/backend";
import { allowed, countryOf, networkPort } from "../../ports/network";
import { cappedText, MAX_BYTES, USER_DATA } from "../../ports/session-wishlist";

const STORE = "https://store.steampowered.com/api/appdetails?appids=10";
const ACCOUNT = "76561198000000042";
// The longest time-out the core's backend takes for a request.
const LONGEST_MS = 10_000;

type Answer = (method: string, args?: Readonly<Record<string, unknown>>) => unknown;

// The account as the client's global object `scope` holds it, with `state` the client's own.
const accountIn = (scope: unknown, state?: unknown) =>
  createAccountStore({ global: { ...(scope as object), App: state } });

function bound(answer: Answer, given: { account?: string; scope?: unknown; state?: unknown } = {}) {
  const call = vi.fn(async (method: string, args?: Readonly<Record<string, unknown>>) =>
    answer(method, args),
  );
  const port = networkPort({
    call,
    account: () => given.account,
    scope: given.scope ?? {},
    clientAccount: accountIn(given.scope, given.state),
  });
  return { port, call };
}

const reasonOf = (asked: Promise<unknown>) =>
  asked.then(
    () => "answered",
    (error: unknown) => (error instanceof NetworkError ? error.reason : "not a network error"),
  );

describe("the network's requests", () => {
  it("send an address of the store's host through the backend's request, with its time-out alone", async () => {
    const answer = { status: 200, headers: { "Content-Type": "application/json" }, body: "{}" };
    const { port, call } = bound(() => answer);
    expect(await port.request({ address: STORE, timeoutMs: 8000 })).toEqual(answer);
    await port.request({ address: STORE });
    expect(call.mock.calls).toEqual([
      ["request", { address: STORE, timeout_ms: 8000 }],
      ["request", { address: STORE }],
    ]);
  });

  it("get the answer of a request that takes the longest time-out the backend allows", async () => {
    vi.useFakeTimers();
    try {
      const answer = { status: 200, headers: {}, body: "" };
      const slow = () => new Promise((done) => setTimeout(() => done(answer), LONGEST_MS));
      const port = networkPort({
        call: backendPort(slow).call,
        account: () => undefined,
        scope: {},
        clientAccount: accountIn({}),
      });
      const asked = reasonOf(port.request({ address: STORE, timeoutMs: LONGEST_MS }));
      await vi.advanceTimersByTimeAsync(LONGEST_MS);
      expect(await asked).toBe("answered");
    } finally {
      vi.useRealTimers();
    }
  });

  it("take a status that is not a success as an answer, and keep only the headers that are texts", async () => {
    const { port } = bound(() => ({ status: 404, headers: { a: "1", b: 2, c: null }, body: "" }));
    expect(await port.request({ address: STORE })).toEqual({ status: 404, headers: { a: "1" }, body: "" });
  });

  it("refuse, before the backend hears of it, any other host, any other port and plain HTTP", async () => {
    const { port, call } = bound(() => ({ status: 200, headers: {}, body: "" }));
    for (const address of [
      "https://port-kit.invalid/",
      "https://store.steampowered.com.example.com/",
      "https://store.steampowered.com:8443/",
      "http://store.steampowered.com/",
      "not an address",
    ])
      expect(await reasonOf(port.request({ address }))).toBe("refused");
    expect(call).not.toHaveBeenCalled();
    expect(allowed("https://store.steampowered.com:443/api")).toBe(true);
  });

  it("tell each failure the backend names, and any other as a failure", async () => {
    for (const failure of ["offline", "timed-out", "refused", "failed"]) {
      const { port } = bound(() => ({ failure, message: "why" }));
      expect(await reasonOf(port.request({ address: STORE }))).toBe(failure);
    }
    const { port } = bound(() => ({ failure: "broken" }));
    expect(await reasonOf(port.request({ address: STORE }))).toBe("failed");
  });

  it("keep the backend's message on a failure", async () => {
    const { port } = bound(() => ({ failure: "offline", message: "no route to host" }));
    await expect(port.request({ address: STORE })).rejects.toThrow("no route to host");
  });

  it("fail on an answer without a status or a body", async () => {
    for (const answer of [undefined, {}, { status: "200", body: "" }, { status: 200 }]) {
      const { port } = bound(() => answer);
      expect(await reasonOf(port.request({ address: STORE }))).toBe("failed");
    }
  });

  it("time out with the backend's call, and fail on any other trouble of it", async () => {
    const cases: [unknown, string][] = [
      [new BackendError("timed-out"), "timed-out"],
      [new BackendError("not-ready"), "failed"],
      [new BackendError("failed"), "failed"],
      [new Error("raised"), "failed"],
    ];
    for (const [error, reason] of cases) {
      const { port } = bound(() => Promise.reject(error));
      expect(await reasonOf(port.request({ address: STORE }))).toBe(reason);
    }
  });
});

describe("the network's wishlist", () => {
  it("asks the backend for the signed-in account's list and gives the app ids in its order", async () => {
    const { port, call } = bound(() => ({ ok: true, ids: [30, 10, "20", 0, -4, 1.5, 20] }), {
      account: ACCOUNT,
    });
    expect(await port.wishlist?.()).toEqual([30, 10, 20]);
    expect(call).toHaveBeenCalledWith("get_wishlist", { steamid: ACCOUNT });
  });

  it("asks without an account when the client names none, for the backend to find it", async () => {
    const { port, call } = bound(() => ({ ok: true, ids: [1] }));
    await port.wishlist?.();
    expect(call).toHaveBeenCalledWith("get_wishlist", {});
  });

  it("rejects an empty list, as a request that failed", async () => {
    const { port } = bound(() => ({ ok: true, ids: [] }));
    expect(await reasonOf(port.wishlist?.() ?? Promise.resolve())).toBe("failed");
  });

  it("rejects with the failure the backend tells, and its message", async () => {
    const offline = bound(() => ({ ok: false, error: "<urlopen error>", failure: "offline" }));
    expect(await reasonOf(offline.port.wishlist?.() ?? Promise.resolve())).toBe("offline");
    const privateList = bound(() => ({ ok: false, error: "wishlist empty or private (no auth)" }));
    await expect(privateList.port.wishlist?.()).rejects.toThrow("wishlist empty or private");
    expect(await reasonOf(privateList.port.wishlist?.() ?? Promise.resolve())).toBe("failed");
  });

  it("times out with the backend's call", async () => {
    const { port } = bound(() => Promise.reject(new BackendError("timed-out")));
    expect(await reasonOf(port.wishlist?.() ?? Promise.resolve())).toBe("timed-out");
  });
});

const record = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

function throughSession(fetch: unknown, backendIds: unknown[] = [7]) {
  const info = vi.fn();
  const call = vi.fn(async () => ({ ok: true, ids: backendIds }));
  const port = networkPort({
    call,
    account: () => ACCOUNT,
    scope: { fetch },
    clientAccount: accountIn({ fetch }),
    log: { debug: vi.fn(), info, warn: vi.fn(), error: vi.fn() },
  });
  return { port, call, info };
}

function stream(chunks: Uint8Array[]) {
  const cancel = vi.fn();
  const body = new ReadableStream<Uint8Array>({
    pull(controller) {
      const next = chunks.shift();
      if (next) controller.enqueue(next);
      else controller.close();
    },
    cancel,
  });
  return { body, cancel };
}

describe("the wishlist through the client's session", () => {
  it("reads the store's record of the session with its cookies, nothing of the account in the address", async () => {
    const fetch = vi.fn(async () => record({ rgWishlist: [30, 10, "20", 0, 1.5, 20], rgOwnedApps: [1] }));
    const { port, call } = throughSession(fetch);
    expect(await port.wishlist?.()).toEqual([30, 10, 20]);
    expect(call).not.toHaveBeenCalled();
    const [address, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(address).toBe(USER_DATA);
    expect(address).not.toContain(ACCOUNT);
    expect(init).toMatchObject({ credentials: "include", redirect: "error", cache: "no-store" });
  });

  it("leaves the list to the backend, and says why, when the session's read gives none", async () => {
    const cases: [unknown, string][] = [
      [async () => record({ rgWishlist: [] }), "no games in the session's record"],
      [async () => record({}, 401), "status 401"],
      [async () => new Response("<html>", { status: 200 }), "an answer that is not the store's record"],
      [async () => Promise.reject(new TypeError("redirect")), "no answer"],
      [undefined, "no fetch"],
    ];
    for (const [fetch, reason] of cases) {
      const { port, call, info } = throughSession(fetch, [40, 50]);
      expect(await port.wishlist?.()).toEqual([40, 50]);
      expect(call).toHaveBeenCalledWith("get_wishlist", { steamid: ACCOUNT });
      expect(info).toHaveBeenCalledWith("the wishlist is read by the backend", { reason });
    }
  });

  it("stops waiting for the store after ten seconds", async () => {
    vi.useFakeTimers();
    try {
      const hanging = (_: string, init: RequestInit) =>
        new Promise((_done, fail) => init.signal?.addEventListener("abort", () => fail(new Error("aborted"))));
      const { port, info } = throughSession(hanging);
      const asked = port.wishlist?.();
      await vi.advanceTimersByTimeAsync(10_000);
      expect(await asked).toEqual([7]);
      expect(info).toHaveBeenCalledWith("the wishlist is read by the backend", { reason: "no answer in time" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("reads a body in chunks and drops one past its size, unread", async () => {
    const text = new TextEncoder().encode('{"rgWishlist":[1]}');
    expect(await cappedText(stream([text.slice(0, 5), text.slice(5)]).body)).toBe('{"rgWishlist":[1]}');
    const large = stream([new Uint8Array(MAX_BYTES), new Uint8Array(1), new Uint8Array(1)]);
    expect(await cappedText(large.body)).toBeUndefined();
    expect(large.cancel).toHaveBeenCalled();
    expect(await cappedText(null)).toBeUndefined();
  });
});

describe("the store country", () => {
  const signedIn = (fields: object = {}) => ({
    GetCurrentUser: () => ({ strSteamID: ACCOUNT, ...fields }),
  });

  it("comes from the session's cookie first", async () => {
    const scope = { document: { cookie: "a=1; steamCountry=DE%7Cabc; b=2" } };
    const { port } = bound(() => undefined, { scope, state: signedIn({ strCountryCode: "NZ" }) });
    expect(await port.country?.()).toBe("de");
  });

  it("is the account's as the client places it, whichever place answers", async () => {
    expect(await countryOf({}, accountIn({}, signedIn({ strCountry: "fr" })))).toBe("fr");
    const own = { g_strCountryCode: "JP" };
    expect(await countryOf(own, accountIn(own, signedIn()))).toBe("jp");
    const connection = { SteamClient: { User: { GetIPCountry: async () => "NZ" } } };
    expect(await countryOf(connection, accountIn(connection, signedIn()))).toBe("nz");
  });

  it("then comes from the signed-in account, without a cookie", async () => {
    const scope = { document: { cookie: "a=1" } };
    expect(await countryOf(scope, accountIn(scope, signedIn({ strCountryCode: "NZ" })))).toBe("nz");
    expect(await countryOf(scope, accountIn(scope))).toBeUndefined();
    const refusing = { ...accountIn({}), country: () => Promise.reject(new Error("no country")) };
    expect(await countryOf(scope, refusing)).toBeUndefined();
  });

  it("is none for a value that is not two letters, or a read the client refuses", async () => {
    const refusing = {
      get document(): unknown {
        throw new Error("no cookies here");
      },
    };
    const throwing = {
      GetCurrentUser() {
        throw new Error("not signed in");
      },
    };
    expect(await countryOf(refusing, accountIn({}, throwing))).toBeUndefined();
    const long = { document: { cookie: "steamCountry=NZL" } };
    expect(await countryOf(long, accountIn(long, signedIn()))).toBeUndefined();
    const digits = { g_strCountryCode: "12" };
    expect(await countryOf(digits, accountIn(digits, signedIn()))).toBeUndefined();
  });
});
