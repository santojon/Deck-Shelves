// One activation of the plugin under the loader: the core started over the edition's bindings,
// and what the loader takes back for its menu.
import type { Logger } from "@deck-shelves/core";
import { type CoreBindings, type CoreStart, type Host, startCore } from "@deck-shelves/core/integrations";
import { type ScreensOptions, screens } from "@deck-shelves/core/presentation";
import type { ReactElement } from "react";
import { version } from "../package.json";
import { GITHUB_RELEASES } from "./constants";
import { editionScreens } from "./places";
import { earlierImages } from "./places/earlier-images";
import { tabsListed } from "./places/parties";
import { bindings } from "./ports";
import { instanceRecord } from "./ports/instances";
import type { Loader } from "./ports/loader";
import { consoleLog } from "./ports/notifications";
import { enteredOnceRead, followedStart, stagedHome, startLog } from "./ports/start-log";
import { deviceStorage } from "./ports/storage";
import { qaLog, qaPorts, qaRead, qaReleases, qaScreens, qaStart, widgetStreams } from "./qa";
import { tabImport } from "./tab-import";
import { editionUpdates } from "./updates";

/** What the loader takes from a plugin's entry. */
export interface LoaderPlugin {
  readonly name: string;
  readonly title: ReactElement;
  readonly titleView: ReactElement;
  readonly content: ReactElement;
  readonly icon: ReactElement;
  onDismount(): void;
}

// How the other copies of the plugin in this client, of either edition, name this one.
const EDITION = "standalone";

// A development build on QA flags runs on fixture settings and writes nothing; a production build
// has `__QA_ON__` false, and these keep none of the harness.
const fixtureBound = <T extends { ports: CoreBindings }>(made: T): T =>
  __QA_ON__ ? { ...made, ports: qaPorts(made.ports) } : made;
const releasesScope = (scope: Host) => (__QA_ON__ ? qaReleases(scope) : scope);
const screensOptions = (options: ScreensOptions) => (__QA_ON__ ? qaScreens(options) : options);
const fixtureStart = () => (__QA_ON__ ? qaStart() : {});
// The earlier release's copies of the art go at the start; a test build changes nothing on disk.
function letEarlierArtGo(scope: Host, log: Logger): void {
  if (__QA_ON__) return;
  void earlierImages(scope)
    .clear()
    .then((went) => went && log.info("the earlier release's kept art was let go"));
}
const fixtureLog = (log: Logger) => {
  if (__QA_ON__) qaLog(log);
};
// The core's own timings and counts, for a tool that measures a test build to read.
function fixtureReads(scope: Host, core: CoreStart): () => void {
  if (!__QA_ON__) return () => {};
  const unread = [
    qaRead(scope, "measures", () => core.measures.snapshot()),
    qaRead(scope, "streams", widgetStreams(core.activation?.registry)),
  ];
  return () => {
    for (const stop of unread) stop();
  };
}

/** Starts the plugin; `scope` is the client's global object. */
export function startEdition(loader: Loader, scope: Host = globalThis): LoaderPlugin {
  const start = startLog(consoleLog(__DEV__));
  const log = start.log;
  const entered = start.later("the plugin's entry ran");
  const record = instanceRecord(scope);
  // The copy loaded before goes first, whichever line it is of: it would hold the client otherwise.
  record.disposeEarlier(log);
  const bound = fixtureBound(bindings(loader, log, scope, record, (name) => start.stage(name)));
  const { backend, environment, library, account, quickAccess, home } = bound.ports;
  if (backend) start.through((method, args) => backend.call(method, args));
  start.stage("the bindings were made");
  const shown = editionScreens({
    scope,
    backend: bound.ports.backend,
    versions: bound.versions,
    locale: bound.ports.environment?.locale,
    storage: deviceStorage(),
    version,
    log,
  });
  const updates = editionUpdates({
    version,
    ports: bound.ports,
    texts: shown.texts,
    releases: GITHUB_RELEASES,
    log,
    scope: releasesScope(scope),
  });
  const tabs = tabImport({
    version,
    call: backend && ((method, args) => backend.call(method, args)),
    account: () => account?.current(),
    collections: () => library?.collections() ?? [],
    now: () => environment?.clock.now() ?? Date.now(),
    random: environment?.random ?? Math.random,
    texts: shown.texts,
    listed: () => tabsListed(scope),
    subscribeShown: quickAccess && ((listener) => quickAccess.subscribeShown(listener)),
    log,
  });
  const ports = home ? { ...updates.ports, home: stagedHome(home, start.stage) } : updates.ports;
  const core = startCore(ports, {
    host: scope,
    pluginVersion: version,
    edition: EDITION,
    log: start.forCore,
    screens: screens(screensOptions(shown.options)),
    ...fixtureStart(),
  });
  start.into(core.log.logger(), core.logger);
  start.stage("the core started");
  fixtureLog(log);
  const unread = fixtureReads(scope, core);
  letEarlierArtGo(scope, log);
  const unentered = enteredOnceRead(core.features?.store, backend, version, (said) => {
    core.version.refine(said);
    record.refine(said);
    entered({ version: said });
  });
  const unstaged = followedStart({ ...core.features, library }, start.stage);
  const unfollow = bound.follow(core);
  shown.follow(core);
  const unchecked = updates.follow(core);
  const untabbed = tabs.follow(core);
  let disposed = false;
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    unentered();
    unstaged();
    untabbed();
    unchecked();
    unfollow();
    unread();
    void core.teardown();
    bound.stop();
    shown.stop();
  };
  // A copy of either line loaded after this one, without a client restart, disposes it here.
  record.keep(dispose, version);
  return { name: "Deck Shelves", title: <></>, ...bound.panel, onDismount: dispose };
}
