import type { EnvironmentPort, HostPagePort, PagesPort, Toast, UpdateCheck } from "@deck-shelves/core";
import type { CoreStart } from "@deck-shelves/core/integrations";
import { translator } from "@deck-shelves/core/presentation";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { storagePort } from "../../ports/storage";
import { editionUpdates } from "../../updates";
import { answerOf, releaseChecks, type UpdateAnswer } from "../../updates/check";
import { updateDownload } from "../../updates/download";
import { isNewer, newestOf, releaseOf } from "../../updates/release";
import { placeTexts } from "../../places/texts";
import { quietLog } from "./fake-loader";

const REPO = "https://github.com/santojon/Deck-Shelves";
const LATEST = "https://api.github.com/repos/santojon/Deck-Shelves/releases/latest";
const LAST_THIRTY = "https://api.github.com/repos/santojon/Deck-Shelves/releases?per_page=30";
const DIGEST = `sha256:${"a".repeat(64)}`;

/** A release as GitHub's answer has it. */
const github = (tag: string, extra: object = {}) => ({
  tag_name: tag,
  html_url: `${REPO}/releases/tag/${tag}`,
  draft: false,
  assets: [
    {
      name: `deck-shelves-${tag}.zip`,
      browser_download_url: `${REPO}/releases/download/${tag}/deck-shelves-${tag}.zip`,
      digest: DIGEST,
    },
  ],
  ...extra,
});

/** A storage that keeps values in a map, as the renderer's does. */
function memory(): Storage {
  const values = new Map<string, string>();
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key) => values.get(key) ?? null,
    key: (at) => [...values.keys()][at] ?? null,
    removeItem: (key) => void values.delete(key),
    setItem: (key, value) => void values.set(key, value),
  };
}

const environment: EnvironmentPort = {
  clock: { now: () => Date.now() },
  timers: {
    set(ms, run) {
      const timer = setTimeout(run, ms);
      return () => clearTimeout(timer);
    },
  },
};

type Served = { ok: boolean; body?: unknown } | Error;

/** A scope whose fetch answers from `serve`, keeping what it was asked. */
function network(serve: (address: string) => Served) {
  const asked: { address: string; init: RequestInit }[] = [];
  const fetch = vi.fn(async (address: string, init: RequestInit) => {
    asked.push({ address, init });
    const served = serve(address);
    if (served instanceof Error) throw served;
    return { ok: served.ok, json: async () => served.body };
  });
  return { scope: { fetch }, asked };
}

const checksOver = (scope: { fetch: (a: string, i: RequestInit) => Promise<unknown> }, version = "3.4.2", storage = memory()) =>
  releaseChecks({ version, fetch: scope.fetch, storage: storagePort(storage), environment });

beforeEach(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] }));
afterEach(() => vi.useRealTimers());

describe("a release", () => {
  it.each([
    ["3.5.0", "3.4.2", true],
    ["v3.5.0", "3.4.2", true],
    ["3.4.10", "3.4.9", true],
    ["3.4.2", "3.4.2", false],
    ["3.4.1", "3.4.2", false],
    ["3.4.2+build.7", "3.4.2", false],
    ["3.5.0-beta.1", "3.4.2", true],
    ["3.5.0-beta.1", "3.5.0", false],
    ["3.5.0", "3.5.0-rc.1", true],
    ["3.5.0-beta.11", "3.5.0-beta.2", true],
    ["3.5.0-beta", "3.5.0-alpha.9", true],
    ["3.5.0-beta.1", "3.5.0-beta", true],
    ["3.5.0-1", "3.5.0-alpha", false],
    ["3.5.0-8a", "3.5.0-9", true],
    ["3.5", "3.4.2", false],
    ["nightly", "3.4.2", false],
    ["3.5.0", "unknown", false],
  ])("%s is newer than %s: %s", (candidate, current, newer) => {
    expect(isNewer(candidate, current)).toBe(newer);
  });

  it("is read off GitHub's answer with its page and its first package that has an address", () => {
    const release = releaseOf(
      github("v3.5.0", {
        assets: [
          { name: "notes.txt", browser_download_url: `${REPO}/notes.txt` },
          { name: "other.zip" },
          { name: "Deck-Shelves.ZIP", browser_download_url: `${REPO}/a.zip`, digest: DIGEST },
          { name: "second.zip", browser_download_url: `${REPO}/b.zip` },
        ],
      }),
    );
    expect(release).toEqual({
      version: "3.5.0",
      page: `${REPO}/releases/tag/v3.5.0`,
      asset: { address: `${REPO}/a.zip`, name: "Deck-Shelves.ZIP", digest: DIGEST },
    });
    expect(releaseOf(github("v3.5.0", { assets: [] }))?.asset).toBeUndefined();
  });

  it("is none for a draft, a tag that is not a version, or anything else", () => {
    for (const value of [github("v3.5.0", { draft: true }), github("latest"), { tag_name: 3 }, null, "v3.5.0"])
      expect(releaseOf(value)).toBeUndefined();
  });

  it("is the newest of a list, pre-releases among them", () => {
    const list = [github("v3.4.2"), github("v3.6.0", { draft: true }), github("v3.5.0-beta.2"), github("v3.5.0-beta.1")];
    expect(newestOf(list)?.version).toBe("3.5.0-beta.2");
    expect(newestOf({ message: "rate limited" })).toBeUndefined();
  });
});

describe("one check", () => {
  it("asks GitHub for the latest release and says what it means for the version installed", async () => {
    const { scope, asked } = network(() => ({ ok: true, body: github("v3.5.0") }));
    const { answer, reached } = await checksOver(scope).check(false, false);
    expect(reached).toBe(true);
    expect(answer).toMatchObject({
      hasUpdate: true,
      currentVersion: "3.4.2",
      latestVersion: "3.5.0",
      releaseUrl: `${REPO}/releases/tag/v3.5.0`,
      assetUrl: `${REPO}/releases/download/v3.5.0/deck-shelves-v3.5.0.zip`,
      assetName: "deck-shelves-v3.5.0.zip",
      assetDigest: DIGEST,
      checkedAt: Date.now(),
    });
    expect(asked).toHaveLength(1);
    expect(asked[0]?.address).toBe(LATEST);
    expect(asked[0]?.init).toMatchObject({ headers: { Accept: "application/vnd.github+json" }, cache: "no-store" });
  });

  it("with the pre-releases, asks for the last thirty and takes the newest", async () => {
    const { scope, asked } = network(() => ({ ok: true, body: [github("v3.4.2"), github("v3.5.0-beta.1")] }));
    const { answer } = await checksOver(scope).check(true, false);
    expect(asked[0]?.address).toBe(LAST_THIRTY);
    expect(answer).toMatchObject({ hasUpdate: true, latestVersion: "3.5.0-beta.1" });
  });

  it("finds no update in a release that is not newer", async () => {
    const { scope } = network(() => ({ ok: true, body: github("v3.4.2") }));
    expect((await checksOver(scope).check(false, false)).answer.hasUpdate).toBe(false);
  });

  it("keeps the answer per channel, and gives it back while the network is out", async () => {
    let out = false;
    const { scope } = network(() => (out ? new TypeError("Failed to fetch") : { ok: true, body: github("v3.5.0") }));
    const storage = memory();
    await checksOver(scope, "3.4.2", storage).check(false, false);
    out = true;
    const later = await checksOver(scope, "3.4.2", storage).check(false, false);
    expect(later.reached).toBe(false);
    expect(later.answer).toMatchObject({ hasUpdate: true, latestVersion: "3.5.0", assetDigest: DIGEST });
    const otherChannel = await checksOver(scope, "3.4.2", storage).check(true, false);
    expect(otherChannel.answer).toMatchObject({ hasUpdate: false, latestVersion: null });
  });

  it("in offline mode, asks nothing and gives the kept answer", async () => {
    const storage = memory();
    await checksOver(network(() => ({ ok: true, body: github("v3.5.0") })).scope, "3.4.2", storage).check(false, false);
    const { scope, asked } = network(() => ({ ok: true, body: github("v9.0.0") }));
    const checks = checksOver(scope, "3.4.2", storage);
    const { answer, reached } = await checks.check(false, true);
    expect(asked).toHaveLength(0);
    expect(reached).toBe(true);
    expect(answer.latestVersion).toBe("3.5.0");
    expect((await checks.check(false, false)).answer.latestVersion).toBe("9.0.0");
  });

  it("reached the network on an error status or a body that does not parse, and found nothing", async () => {
    for (const served of [{ ok: false }, { ok: true, body: undefined }]) {
      const { answer, reached } = await checksOver(network(() => served).scope).check(false, false);
      expect(reached).toBe(true);
      expect(answer).toMatchObject({ hasUpdate: false, latestVersion: null, assetUrl: null });
    }
  });

  it("gives up on an answer that takes more than five seconds", async () => {
    const asked: RequestInit[] = [];
    const scope = {
      fetch: (_: string, init: RequestInit) =>
        new Promise<unknown>((_resolve, reject) => {
          asked.push(init);
          init.signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    };
    const checked = checksOver(scope).check(false, false);
    await vi.advanceTimersByTimeAsync(5000);
    expect(asked[0]?.signal?.aborted).toBe(true);
    expect((await checked).reached).toBe(false);
  });

  it("is not reached where the scope has no fetch", async () => {
    const checks = releaseChecks({ version: "3.4.2", fetch: async () => { throw new TypeError("no fetch"); }, storage: storagePort(memory()), environment });
    expect((await checks.check(false, false)).reached).toBe(false);
  });

  it("runs one at a time, and takes an answer less than a minute old", async () => {
    const { scope, asked } = network(() => ({ ok: true, body: github("v3.5.0") }));
    const checks = checksOver(scope);
    const [first, second] = await Promise.all([checks.check(false, false), checks.check(false, false)]);
    expect(second).toBe(first);
    await checks.check(false, false);
    expect(asked).toHaveLength(1);
    await checks.check(true, false);
    expect(asked).toHaveLength(2);
    vi.advanceTimersByTime(60_000);
    await checks.check(true, false);
    expect(asked).toHaveLength(3);
  });

  it("gives the fields of an answer with no release as none", () => {
    expect(answerOf("3.4.2", undefined, 5)).toEqual({
      hasUpdate: false,
      currentVersion: "3.4.2",
      latestVersion: null,
      releaseUrl: null,
      assetUrl: null,
      assetName: null,
      assetDigest: null,
      checkedAt: 5,
    });
  });
});

type Settings = Record<string, unknown>;

/** The started core as the check reaches it: its settings and what it remembered. */
function fakeCore(initial: Settings = {}) {
  let settings: Settings | undefined = initial;
  const listeners = new Set<(doc: Settings) => void>();
  const remembered: UpdateCheck[] = [];
  const start = {
    features: {
      store: {
        current: () => settings,
        subscribe(listener: (doc: Settings) => void) {
          listeners.add(listener);
          if (settings) listener(settings);
          return () => listeners.delete(listener);
        },
      },
      updates: { remember: (result: UpdateCheck) => void remembered.push(result) },
    },
  } as unknown as CoreStart;
  const change = (next: Settings) => {
    settings = { ...settings, ...next };
    for (const listener of listeners) listener(settings);
  };
  return { start, remembered, change };
}

function started(given: { serve?: (address: string) => Served; settings?: Settings; call?: (method: string, args: unknown) => unknown } = {}) {
  const { scope, asked } = network(given.serve ?? (() => ({ ok: true, body: github("v3.5.0") })));
  const shown = new Set<(shown: boolean) => void>();
  const toasts: Toast[] = [];
  const opened: string[] = [];
  const pagesOpened: string[] = [];
  const calls: { method: string; args: unknown }[] = [];
  const hostPage: HostPagePort = {
    open: (page) => void opened.push(`page ${page}`),
    openAddress: (address) => void opened.push(address),
    pages: ["updates"],
  };
  const pages: PagesPort = { register: () => () => {}, open: (path) => void pagesOpened.push(path), back: () => {} };
  const updates = editionUpdates({
    version: "3.4.2",
    ports: {
      environment,
      storage: storagePort(memory()),
      hostPage,
      pages,
      notifications: { toast: (toast) => void toasts.push(toast), log: quietLog },
      backend: {
        call: async (method, args) => {
          calls.push({ method, args });
          return given.call?.(method, args);
        },
      },
      quickAccess: {
        panel: () => () => {},
        subscribeShown(listener) {
          shown.add(listener);
          return () => shown.delete(listener);
        },
      },
    },
    texts: () => translator("en-US"),
    releases: `${REPO}/releases`,
    log: quietLog,
    scope,
  });
  const core = fakeCore(given.settings);
  const stop = updates.follow(core.start);
  const show = (value: boolean) => {
    for (const listener of shown) listener(value);
  };
  return { updates, core, stop, asked, toasts, opened, pagesOpened, calls, show };
}

describe("the update check over the core", () => {
  it("runs three seconds after the start and the core hears what it found", async () => {
    const run = started();
    await vi.advanceTimersByTimeAsync(2999);
    expect(run.asked).toHaveLength(0);
    await vi.advanceTimersByTimeAsync(1);
    expect(run.asked).toHaveLength(1);
    expect(run.core.remembered).toEqual([expect.objectContaining({ hasUpdate: true, latestVersion: "3.5.0" })]);
    await vi.advanceTimersByTimeAsync(15 * 60_000);
    expect(run.asked).toHaveLength(1);
    run.stop();
  });

  it("tries again further apart while the network is out, twelve times at most", async () => {
    const run = started({ serve: () => new TypeError("Failed to fetch") });
    const at = [3000, 10_000, 20_000, 40_000, 60_000];
    for (const [step, wait] of at.entries()) {
      await vi.advanceTimersByTimeAsync(wait);
      expect(run.asked).toHaveLength(step + 1);
    }
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(run.asked).toHaveLength(12);
    expect(run.core.remembered).toEqual([]);
    run.stop();
  });

  it("asks nothing with the notices off, and asks when they are turned on, telling the core again", async () => {
    const run = started({ settings: { updateNotifyEnabled: false } });
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(run.asked).toHaveLength(0);
    run.core.change({ updateNotifyEnabled: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(run.core.remembered).toHaveLength(1);
    run.core.change({ updateNotifyEnabled: false });
    run.core.change({ updateNotifyEnabled: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(run.core.remembered).toHaveLength(2);
    run.stop();
  });

  it("checks when the panel shows and when a page opens, and the core hears only a change", async () => {
    let tag = "v3.5.0";
    const run = started({ serve: () => ({ ok: true, body: github(tag) }) });
    await vi.advanceTimersByTimeAsync(3000);
    expect(run.core.remembered).toHaveLength(1);
    vi.advanceTimersByTime(60_000);
    run.show(true);
    await vi.advanceTimersByTimeAsync(0);
    expect(run.asked).toHaveLength(2);
    expect(run.core.remembered).toHaveLength(1);
    tag = "v3.5.1";
    vi.advanceTimersByTime(60_000);
    run.updates.ports.pages?.open("/deck-shelves/settings");
    expect(run.pagesOpened).toEqual(["/deck-shelves/settings"]);
    await vi.advanceTimersByTimeAsync(0);
    expect(run.core.remembered.at(-1)).toMatchObject({ latestVersion: "3.5.1" });
    run.show(false);
    await vi.advanceTimersByTimeAsync(0);
    expect(run.asked).toHaveLength(3);
    run.stop();
  });

  it("asks nothing after it stops", async () => {
    const run = started();
    run.stop();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    run.show(true);
    expect(run.asked).toHaveLength(0);
  });

  it("leaves the other host pages to the binding", () => {
    const run = started();
    run.updates.ports.hostPage?.open("logs");
    expect(run.opened).toEqual(["page logs"]);
    run.stop();
  });
});

describe("the updates page", () => {
  const found = (extra: Partial<UpdateAnswer> = {}): UpdateAnswer => ({
    ...answerOf("3.4.2", releaseOf(github("v3.5.0")), 1),
    ...extra,
  });

  function download(call: (method: string, args: unknown) => unknown = () => ({ ok: true, path: "/home/deck/Downloads/deck-shelves-v3.5.0.zip" })) {
    const told: [string, string][] = [];
    const opened: string[] = [];
    const calls: unknown[] = [];
    const run = updateDownload({
      call: async (method, args) => {
        calls.push([method, args]);
        return call(method, args);
      },
      tell: (kind, body) => void told.push([kind, body]),
      texts: placeTexts(undefined).current,
      browse: (address) => void opened.push(address),
      releases: `${REPO}/releases`,
      log: quietLog,
    });
    return { run, told, opened, calls };
  }

  it("saves the release's package through the backend, with its digest, and says where", async () => {
    const d = download();
    await d.run(found());
    expect(d.calls).toEqual([
      ["download_release", { url: `${REPO}/releases/download/v3.5.0/deck-shelves-v3.5.0.zip`, filename: "deck-shelves-v3.5.0.zip", sha256: DIGEST }],
    ]);
    expect(d.told).toEqual([
      ["update", "Downloading update 3.5.0…"],
      ["success", "Saved to /home/deck/Downloads/deck-shelves-v3.5.0.zip — install it manually."],
    ]);
    expect(d.opened).toEqual([]);
  });

  it("fetches nothing without the release's digest", async () => {
    const d = download();
    await d.run(found({ assetDigest: null }));
    expect(d.calls).toEqual([]);
    expect(d.told).toEqual([["error", "The update couldn't be verified against the release, so it wasn't saved."]]);
  });

  it("says the package was not verified when the backend refuses its digest, and opens nothing", async () => {
    const d = download(() => ({ ok: false, error: "digest_mismatch" }));
    await d.run(found());
    expect(d.told.at(-1)?.[1]).toBe("The update couldn't be verified against the release, so it wasn't saved.");
    expect(d.opened).toEqual([]);
  });

  it("says why a download failed in a sentence of its own, and opens nothing", async () => {
    const cases: [() => unknown, string][] = [
      [() => ({ ok: false, error: "version_not_newer" }), "This version isn't newer than the installed one. Nothing was saved."],
      [() => ({ ok: false, error: "version_unknown" }), "The installed version couldn't be read. Nothing was saved."],
      [() => ({ ok: false, error: "pre_release_off" }), "This is a pre-release, and pre-releases are turned off. Nothing was saved."],
      [() => ({ ok: false, error: "bad filename" }), "The download's address isn't one of Deck Shelves' releases. Nothing was saved."],
      [() => ({ ok: false, error: "no download folder" }), "There's no Downloads or Desktop folder to save to. Nothing was saved."],
      [() => ({ ok: false, error: "download exceeds the size cap" }), "The package is larger than any Deck Shelves release. Nothing was saved."],
      [() => ({ ok: false, error: "timed-out" }), "The download took too long. Nothing was saved."],
      [() => ({ ok: false, error: "offline" }), "The package couldn't be fetched from GitHub. Nothing was saved."],
      [() => ({ ok: false, error: "not_saved" }), "The file couldn't be written. Nothing was saved."],
      [() => ({ ok: false, error: "something else" }), "Download failed. Nothing was saved."],
      [() => Promise.reject(new Error("no answer")), "The download didn't answer in time. Check Downloads before trying again."],
      [() => undefined, "The download didn't answer in time. Check Downloads before trying again."],
    ];
    for (const [call, sentence] of cases) {
      const d = download(call);
      await d.run(found());
      expect(d.told.at(-1)).toEqual(["error", sentence]);
      expect(d.opened).toEqual([]);
    }
  });

  it("opens the release's page only for a release with no package", async () => {
    const d = download();
    await d.run(found({ assetUrl: null }));
    expect(d.calls).toEqual([]);
    expect(d.opened).toEqual([`${REPO}/releases/tag/v3.5.0`]);
  });

  it("says when there is no newer version, or no answer, and fetches nothing", async () => {
    const d = download();
    await d.run(found({ hasUpdate: false }));
    await d.run(undefined);
    await d.run(found({ hasUpdate: false }), async () => undefined);
    expect(d.told).toEqual([
      ["success", "Already on the latest version."],
      ["error", "No answer from GitHub. Try again later."],
      ["error", "No answer from GitHub. Try again later."],
    ]);
    expect([d.calls, d.opened]).toEqual([[], []]);
  });

  it("opens only a page under the releases', whatever the answer names", async () => {
    const d = download();
    await d.run(found({ assetUrl: null, releaseUrl: "https://example.com/releases/tag/v3.5.0" }));
    await d.run(found({ assetUrl: null, releaseUrl: `${REPO}/releases-elsewhere` }));
    expect(d.opened).toEqual([`${REPO}/releases`, `${REPO}/releases`]);
  });

  it("takes a fresh answer where the one at hand offers nothing to download", async () => {
    const d = download();
    await d.run(undefined, async () => found());
    await d.run(found({ hasUpdate: false }), async () => found());
    expect(d.calls).toHaveLength(2);
    expect(d.opened).toEqual([]);
  });

  it("does nothing on a second press while a download runs", async () => {
    let finish: (value: unknown) => void = () => {};
    const d = download(() => new Promise((resolve) => { finish = resolve; }));
    const first = d.run(found());
    await d.run(found());
    finish({ ok: true, path: "/a.zip" });
    await first;
    expect(d.calls).toHaveLength(1);
  });

  it("runs for the answer the core last heard, with the update area's toasts unless the user silenced them", async () => {
    const run = started({ call: () => ({ ok: true, path: "/a.zip" }) });
    await vi.advanceTimersByTimeAsync(3000);
    run.updates.ports.hostPage?.open("updates");
    await vi.advanceTimersByTimeAsync(0);
    expect(run.calls).toEqual([{ method: "download_release", args: expect.objectContaining({ sha256: DIGEST }) }]);
    expect(run.toasts.map((toast) => [toast.kind, toast.title])).toEqual([
      ["update", "Deck Shelves"],
      ["success", "Deck Shelves"],
    ]);
    run.core.change({ notificationsDisabled: true, notificationsDisabledAreas: ["update"] });
    run.updates.ports.hostPage?.open("updates");
    await vi.advanceTimersByTimeAsync(0);
    expect(run.calls).toHaveLength(2);
    expect(run.toasts).toHaveLength(2);
    run.stop();
  });

  it("checks on a press the core heard no answer for, and downloads what it finds", async () => {
    const run = started({ settings: { updateNotifyEnabled: false }, call: () => ({ ok: true, path: "/a.zip" }) });
    await vi.advanceTimersByTimeAsync(3000);
    expect(run.asked).toEqual([]);
    run.updates.ports.hostPage?.open("updates");
    await vi.advanceTimersByTimeAsync(0);
    expect(run.asked.map((one) => one.address)).toEqual([LATEST]);
    expect(run.calls).toEqual([{ method: "download_release", args: expect.objectContaining({ sha256: DIGEST }) }]);
    expect(run.opened).toEqual([]);
    run.stop();
  });
});
