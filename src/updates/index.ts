// The plugin's own update check, run when the earlier line ran it: a few seconds after the start
// (and later while the network is out), when the notices are turned on, when the panel shows and
// when a page opens. The core shows what it finds; its updates page runs the download.
import type {
  EnvironmentPort,
  HostPagePort,
  Logger,
  PagesPort,
  StoragePort,
} from "@deck-shelves/core";
import type { CoreBindings, CoreStart } from "@deck-shelves/core/integrations";
import type { Translate } from "@deck-shelves/core/presentation";
import { createElement } from "react";
import { BanIcon, CheckIcon, DownloadIcon } from "../components/icons";
import { environmentPort } from "../ports/environment";
import { methodOf } from "../ports/shape";
import { type CheckReach, type Checked, releaseChecks, type UpdateAnswer } from "./check";
import { type DownloadTell, updateDownload } from "./download";

// The earlier line's tries at the start: until one reaches the network, twelve at most.
const TRIES_MS = [3000, 10_000, 20_000, 40_000, ...Array<number>(8).fill(60_000)];

const ICONS = { update: DownloadIcon, success: CheckIcon, error: BanIcon };

// Without the Storage port a check keeps nothing.
const UNKEPT: StoragePort = {
  read: async () => undefined,
  write: async () => {},
  remove: async () => {},
};

export interface UpdatesReach {
  readonly version: string;
  readonly ports: CoreBindings;
  readonly texts: () => Translate;
  /** The releases' page. */
  readonly releases: string;
  readonly log: Logger;
  /** The client's global object, whose fetch asks GitHub. */
  readonly scope: unknown;
}

type Doc = Readonly<Record<string, unknown>> | undefined;

interface State {
  readonly reach: UpdatesReach;
  readonly checks: ReturnType<typeof releaseChecks>;
  readonly timers: EnvironmentPort["timers"];
  core?: CoreStart;
  /** The answer the core heard last. */
  told?: UpdateAnswer;
  stopTry?: () => void;
}

const settingsOf = (s: State): Doc => s.core?.features?.store.current();
const notifying = (doc: Doc) => doc?.updateNotifyEnabled !== false;

// A scope without a fetch of its own answers as a network that is out.
function fetchIn(scope: unknown): CheckReach["fetch"] {
  return async (address, init) => {
    const send = methodOf(scope, "fetch");
    if (!send) throw new TypeError("no fetch");
    return send(address, init);
  };
}

// The update area's toasts, unless the user silenced it.
function silenced(doc: Doc): boolean {
  if (doc?.notificationsDisabled !== true) return false;
  const areas = doc.notificationsDisabledAreas;
  return Array.isArray(areas) && areas.includes("update");
}

function toastOf(s: State) {
  return (kind: DownloadTell, body: string) => {
    if (silenced(settingsOf(s))) return;
    s.reach.ports.notifications?.toast({
      title: s.reach.texts()("plugin_name"),
      body,
      kind,
      icon: createElement(ICONS[kind], { size: 18, style: { color: "var(--ds-text, #fff)" } }),
    });
  };
}

function check(s: State): Promise<Checked> {
  const doc = settingsOf(s);
  return s.checks.check(doc?.betaChannelEnabled === true, doc?.offlineModeEnabled === true);
}

const same = (a: UpdateAnswer, b: UpdateAnswer) =>
  a.hasUpdate === b.hasUpdate &&
  a.latestVersion === b.latestVersion &&
  a.releaseUrl === b.releaseUrl &&
  a.assetUrl === b.assetUrl &&
  a.assetDigest === b.assetDigest;

function tell(s: State, answer: UpdateAnswer, always: boolean): void {
  if (!always && s.told && same(s.told, answer)) return;
  s.told = answer;
  s.core?.features?.updates.remember(answer);
}

// The core hears an answer that changed. When the notices are turned on it hears it again, so its
// toast shows then, as the earlier line's did. False while the network is out.
async function announce(s: State, again: boolean): Promise<boolean> {
  if (!notifying(settingsOf(s))) return true;
  const { answer, reached } = await check(s);
  if (reached) tell(s, answer, again);
  return reached;
}

// When the panel shows or a page opens, the kept answer counts too while the network is out.
async function refresh(s: State): Promise<void> {
  if (notifying(settingsOf(s))) tell(s, (await check(s)).answer, false);
}

function tryAtStart(s: State, step: number): void {
  const wait = TRIES_MS[step];
  if (wait === undefined || !s.core) return;
  s.stopTry = s.timers.set(wait, () => void nextTry(s, step));
}

async function nextTry(s: State, step: number): Promise<void> {
  if (!(await announce(s, false))) tryAtStart(s, step + 1);
}

function heardToggle(s: State): () => void {
  let on = notifying(settingsOf(s));
  const stop = s.core?.features?.store.subscribe((doc) => {
    if (notifying(doc) && !on) void announce(s, true);
    on = notifying(doc);
  });
  return stop ?? (() => {});
}

type Download = (
  answer: UpdateAnswer | undefined,
  fresh: () => Promise<UpdateAnswer | undefined>,
) => Promise<void>;

// A check made for the press itself, whatever the notices' switch says: the core hears what it
// found, and the download takes it.
async function pressed(s: State): Promise<UpdateAnswer | undefined> {
  const { answer, reached } = await check(s);
  if (reached) tell(s, answer, false);
  return reached ? answer : undefined;
}

// The updates page runs the download for the answer the core heard, else for a check made then;
// a page's opening checks first.
function portsWith(s: State, open: Download): CoreBindings {
  const { hostPage, pages } = s.reach.ports;
  const updatesPage: HostPagePort | undefined = hostPage && {
    ...hostPage,
    open: (page) =>
      page === "updates" ? void open(s.told, () => pressed(s)) : hostPage.open(page),
  };
  const checkedPages: PagesPort | undefined = pages && {
    ...pages,
    open(path) {
      void refresh(s);
      pages.open(path);
    },
  };
  return { ...s.reach.ports, hostPage: updatesPage, pages: checkedPages };
}

export function editionUpdates(reach: UpdatesReach) {
  const environment = reach.ports.environment ?? environmentPort();
  const s: State = {
    reach,
    timers: environment.timers,
    checks: releaseChecks({
      version: reach.version,
      fetch: fetchIn(reach.scope),
      storage: reach.ports.storage ?? UNKEPT,
      environment,
    }),
  };
  const { hostPage, backend } = reach.ports;
  const download = updateDownload({
    call: (method, args) => backend?.call(method, args) ?? Promise.reject(new Error("no backend")),
    tell: toastOf(s),
    texts: reach.texts,
    browse: (address) => hostPage?.openAddress?.(address),
    releases: reach.releases,
    log: reach.log,
  });
  return {
    ports: portsWith(s, download),
    /** Starts the checks over the started core; the answer stops them. */
    follow(start: CoreStart): () => void {
      s.core = start;
      const stops = [
        heardToggle(s),
        reach.ports.quickAccess?.subscribeShown((shown) => shown && void refresh(s)),
      ];
      tryAtStart(s, 0);
      return () => {
        s.core = undefined;
        s.stopTry?.();
        for (const stop of stops) stop?.();
      };
    },
  };
}
