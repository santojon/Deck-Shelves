// What one press does for an app in the state its overview shows now: the first action the client
// itself would offer for it.
import type { QuickAction, QuickActionKind } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { flagOf, itemsOf, numberOf, tried } from "../../client/values";
import { memberOf, methodOf } from "../shape";

// The client's display statuses.
const LAUNCHING = 1;
const UNINSTALLING = 2;
const INSTALLING = 3;
const RUNNING = 4;
const VALIDATING = 5;
const UPDATING = 6;
const DOWNLOADING = 7;
const READY_TO_INSTALL = 9;
const READY_TO_LAUNCH = 11;
// Paused, queued, required or failed, for an update or a download: all resume it.
const RESUMES = new Set([18, 19, 20, 22, 23, 24, 38, 39]);

const statusOf = (copy: unknown) => numberOf(memberOf(copy, "display_status")) ?? 0;

// While the client works on an app: bytes are moving only once it reports progress above zero,
// and an install that has not started is still waiting.
const IN_PROGRESS: Readonly<Record<number, (progress?: number) => QuickActionKind>> = {
  [UPDATING]: () => "pause",
  [DOWNLOADING]: () => "pause",
  [VALIDATING]: (progress) => (progress !== undefined && progress > 0 ? "pause" : "update"),
  [INSTALLING]: (progress) => (progress === 0 ? "update" : "pause"),
};

/** The action for a copy that is installed, by its status and its progress. */
export function installedAction(status: number, progress?: number): QuickActionKind {
  if (status === LAUNCHING || status === RUNNING) return "resume";
  if (RESUMES.has(status)) return "update";
  if (status === UNINSTALLING) return "uninstall";
  return IN_PROGRESS[status]?.(progress) ?? "play";
}

interface Choice {
  readonly kind: QuickActionKind;
  /** The client the action runs on: this device's, or the one that holds the copy. */
  readonly on: unknown;
}

const progressOf = (copy: unknown) => numberOf(memberOf(copy, "status_percentage"));

// A copy on another device: its update first, else it can be streamed.
function remoteChoice(copy: unknown): Choice {
  const kind = installedAction(statusOf(copy), progressOf(copy));
  const waits = kind === "update" || kind === "pause";
  return { kind: waits ? kind : "stream", on: memberOf(copy, "clientid") };
}

const ready = (copy: unknown) =>
  memberOf(copy, "installed") === true || statusOf(copy) === READY_TO_LAUNCH;

const runsHere = (local: unknown) =>
  memberOf(local, "is_invalid_os_type") !== true &&
  memberOf(local, "is_available_on_current_platform") !== false;

function notInstalledChoice(local: unknown, others: readonly unknown[]): Choice | undefined {
  if (statusOf(local) === READY_TO_INSTALL && runsHere(local)) return { kind: "install", on: "0" };
  const remote = others.find(ready);
  if (remote !== undefined) return remoteChoice(remote);
  return local === undefined ? { kind: "install", on: "0" } : undefined;
}

// With copies listed, only this device's says whether the app is installed here.
const installedHere = (overview: unknown, copies: readonly unknown[], local: unknown) =>
  copies.length > 0
    ? memberOf(local, "installed") === true
    : flagOf(memberOf(overview, "installed")) === true;

function othersOf(overview: unknown, copies: readonly unknown[], local: unknown): unknown[] {
  const remote = itemsOf(memberOf(overview, "remote_per_client_data"));
  return remote.length > 0 ? remote : copies.filter((copy) => copy !== local);
}

function installedChoice(overview: unknown, shown: unknown, local: unknown): Choice {
  const status = numberOf(memberOf(overview, "display_status")) ?? statusOf(shown);
  const progress = numberOf(memberOf(overview, "status_percentage")) ?? progressOf(shown);
  return { kind: installedAction(status, progress), on: memberOf(local, "clientid") ?? "0" };
}

function choiceOf(overview: unknown): Choice | undefined {
  const copies = itemsOf(memberOf(overview, "per_client_data"));
  const local = copies.find((copy) => String(memberOf(copy, "clientid")) === "0");
  return installedHere(overview, copies, local)
    ? installedChoice(overview, local ?? copies[0], local)
    : notInstalledChoice(local, othersOf(overview, copies, local));
}

/** The reader of an app's quick action; `openApp` opens the app's own page. */
export function quickActionOf(client: Client, openApp: ((appId: number) => void) | undefined) {
  const apps = memberOf(client.steam, "Apps");
  const downloads = memberOf(client.steam, "Downloads");
  // Play, update and pause are calls of the client; for the rest the app's page holds the button.
  const runs: Partial<Record<QuickActionKind, (appId: number, on: unknown) => unknown>> = {
    play: (appId) => methodOf(apps, "RunGame")?.(String(appId), "", -1, 1),
    update: (appId, on) => methodOf(downloads, "ResumeAppUpdate")?.(appId, on),
    pause: (_appId, on) => methodOf(downloads, "EnableAllDownloads")?.(false, on),
  };
  return (appId: number): QuickAction | undefined => {
    const overview = tried(() => methodOf(client.apps, "GetAppOverviewByAppID")?.(appId));
    const choice = overview === undefined ? undefined : tried(() => choiceOf(overview));
    if (!choice) return undefined;
    const direct = runs[choice.kind];
    return {
      kind: choice.kind,
      run: () => void tried(() => (direct ? direct(appId, choice.on) : openApp?.(appId))),
    };
  };
}
