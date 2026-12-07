// One check for a newer release of the plugin: GitHub's latest release, or, with the pre-release
// option, the newest of its last thirty. The answer found is kept per channel, so a check made
// without the network still says what the last one found.
import type { EnvironmentPort, StoragePort, UpdateCheck } from "@deck-shelves/core";
import { numberOf } from "../client/values";
import { memberOf, methodOf } from "../ports/shape";
import { isNewer, keptRelease, newestOf, type Release, releaseOf } from "./release";

const RELEASES = "https://api.github.com/repos/santojon/Deck-Shelves/releases";
const ASK_MS = 5000;
// A check within this long of an answer from the network takes that answer.
const REUSE_MS = 60_000;

export interface UpdateAnswer extends UpdateCheck {
  readonly assetUrl: string | null;
  readonly assetName: string | null;
  readonly assetDigest: string | null;
}

export interface Checked {
  readonly answer: UpdateAnswer;
  /** False when the network gave no answer at all. */
  readonly reached: boolean;
}

export interface CheckReach {
  readonly version: string;
  /** The renderer's fetch; its answer is read for `ok` and `json()` alone. */
  readonly fetch: (address: string, init: RequestInit) => Promise<unknown>;
  readonly storage: StoragePort;
  readonly environment: Pick<EnvironmentPort, "clock" | "timers">;
}

interface Asked {
  readonly reached: boolean;
  readonly release?: Release;
}

const NOTHING = {
  latestVersion: null,
  releaseUrl: null,
  assetUrl: null,
  assetName: null,
  assetDigest: null,
};

const foundIn = (release: Release) => ({
  latestVersion: release.version,
  releaseUrl: release.page ?? null,
  assetUrl: release.asset?.address ?? null,
  assetName: release.asset?.name ?? null,
  assetDigest: release.asset?.digest ?? null,
});

/** What a release means for the version installed now. */
export function answerOf(current: string, release: Release | undefined, at: number): UpdateAnswer {
  return {
    ...(release ? foundIn(release) : NOTHING),
    hasUpdate: release !== undefined && isNewer(release.version, current),
    currentVersion: current,
    checkedAt: at,
  };
}

// A body that does not parse is no answer, though the network gave one.
async function bodyOf(response: unknown): Promise<unknown> {
  if (memberOf(response, "ok") !== true) return undefined;
  return Promise.resolve(methodOf(response, "json")?.()).catch(() => undefined);
}

// The answer, unless the network could not be reached or it did not come in time.
async function ask(reach: CheckReach, beta: boolean): Promise<Asked> {
  const controller = new AbortController();
  const stop = reach.environment.timers.set(ASK_MS, () => controller.abort());
  try {
    const response = await reach.fetch(beta ? `${RELEASES}?per_page=30` : `${RELEASES}/latest`, {
      headers: { Accept: "application/vnd.github+json" },
      cache: "no-store",
      signal: controller.signal,
    });
    const json = await bodyOf(response);
    return { reached: true, release: beta ? newestOf(json) : releaseOf(json) };
  } catch {
    return { reached: false };
  } finally {
    stop();
  }
}

/** The Storage keys of the kept answers, the stable channel's and the pre-releases'. */
export const KEPT_KEYS = ["update-check-v1", "update-check-beta-v1"] as const;

const keyOf = (beta: boolean) => KEPT_KEYS[Number(beta)];

async function kept(reach: CheckReach, beta: boolean) {
  const value: unknown = await reach.storage.read(keyOf(beta)).catch(() => undefined);
  const at = numberOf(memberOf(value, "at"));
  const release = keptRelease(memberOf(value, "release"));
  return at !== undefined && release ? { at, release } : undefined;
}

async function checked(reach: CheckReach, beta: boolean, offline: boolean): Promise<Checked> {
  const now = reach.environment.clock.now();
  const asked: Asked = offline ? { reached: true } : await ask(reach, beta);
  if (asked.release) {
    await reach.storage.write(keyOf(beta), { at: now, release: asked.release }).catch(() => {});
    return { answer: answerOf(reach.version, asked.release, now), reached: true };
  }
  const last = await kept(reach, beta);
  return { answer: answerOf(reach.version, last?.release, last?.at ?? now), reached: asked.reached };
}

interface Checks {
  readonly reach: CheckReach;
  running?: Promise<Checked>;
  fresh?: { readonly at: number; readonly beta: boolean; readonly checked: Checked };
}

// What the network said under a minute ago is also what was kept then.
function reusable(c: Checks, beta: boolean): Checked | undefined {
  const fresh = c.fresh;
  if (fresh?.beta !== beta) return undefined;
  return c.reach.environment.clock.now() - fresh.at < REUSE_MS ? fresh.checked : undefined;
}

async function run(c: Checks, beta: boolean, offline: boolean): Promise<Checked> {
  const reused = reusable(c, beta);
  if (reused) return reused;
  const result = await checked(c.reach, beta, offline);
  if (!offline && result.reached)
    c.fresh = { at: c.reach.environment.clock.now(), beta, checked: result };
  return result;
}

/** The checks, one at a time; with `offline`, the kept answer alone. */
export function releaseChecks(reach: CheckReach) {
  const c: Checks = { reach };
  return {
    check(beta: boolean, offline: boolean): Promise<Checked> {
      c.running ??= run(c, beta, offline).finally(() => {
        c.running = undefined;
      });
      return c.running;
    },
  };
}
