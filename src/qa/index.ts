// A development build on QA flags: the plugin over the real client and the real library, with
// fixture settings, and nothing it changes written anywhere. Only `edition.tsx` calls this, and
// only under `__QA_ON__`, so a production build drops it.
import type { Logger } from "@deck-shelves/core";
import type { CoreBindings } from "@deck-shelves/core/integrations";
import type { ScreensOptions } from "@deck-shelves/core/presentation";
import { sampleYear, sampleYearOfUses } from "@deck-shelves/core/reference";
import { deviceStorage, storagePort } from "../ports/storage";
import { QA_FLAGS, type QaFlags } from "./flags";
import { longRowCount, longRowLibrary } from "./long-row";
import {
  failingRecents,
  heldLocale,
  movedClock,
  playlessLibrary,
  pressedUntilShown,
  qaBackend,
  quickShowcase,
  releasedScope,
  styledHome,
} from "./ports";
import { keptCaches, keptCollections, keptDownloads } from "./refused";
import { largeText, widgetSets } from "./widgets";

export { qaRead } from "./reads";
export { widgetStreams } from "./streams";

type Ports = CoreBindings;

const playOf = (ports: Ports, flags: QaFlags) =>
  flags.REWIND_EMPTY && ports.library ? playlessLibrary(ports.library) : ports.library;

const libraryOf = (ports: Ports, flags: QaFlags) => {
  const played = playOf(ports, flags);
  const library = played && keptDownloads(played);
  return flags.LONG_ROW && library ? longRowLibrary(library, longRowCount(flags.LONG_ROW)) : library;
};

const recentsOf = (ports: Ports, flags: QaFlags) =>
  flags.FORCE_REPLACE_FAILED && ports.recents ? failingRecents(ports.recents) : ports.recents;

const clockOf = (ports: Ports, flags: QaFlags) =>
  flags.REWIND_DAY && ports.environment ? movedClock(ports.environment, flags.REWIND_DAY) : ports.environment;

const localeOf = (ports: Ports, flags: QaFlags) => {
  const environment = clockOf(ports, flags);
  return flags.LOCALE && environment ? heldLocale(environment, flags.LOCALE) : environment;
};

const environmentOf = (ports: Ports, flags: QaFlags) => {
  const environment = localeOf(ports, flags);
  return flags.OVERLAY === "showcase" && environment ? quickShowcase(environment) : environment;
};

const homeOf = (ports: Ports, flags: QaFlags) => {
  const css = largeText(flags.WIDGETS);
  return css && ports.home ? styledHome(ports.home, css) : ports.home;
};

// Search and the side nav open by their combination, which the Home hears on the input.
function openingOf(ports: Ports, flags: QaFlags): Partial<Ports> {
  const { input, home, environment } = ports;
  if (!flags.OVERLAY || !input || !home || !environment) return {};
  return pressedUntilShown({ input, home }, flags.OVERLAY, environment.timers);
}

// The client's idle times and its cloud storage are the user's too: neither is written.
const clientSettingsOf = (ports: Ports): Ports["clientSettings"] =>
  ports.clientSettings && { ...ports.clientSettings, writeIdle: async () => {} };

/** The bindings with fixture settings, memory storage and the forced failures, and with
 *  the user's collections and downloads out of reach. */
export function qaPorts(ports: Ports, flags: QaFlags = QA_FLAGS): Ports {
  // A value that names no set stops the start here, not the first read of the settings.
  if (flags.WIDGETS) widgetSets(flags.WIDGETS);
  return {
    ...ports,
    backend: ports.backend && qaBackend(ports.backend, flags),
    storage: storagePort(deviceStorage()),
    library: libraryOf(ports, flags),
    recents: recentsOf(ports, flags),
    environment: environmentOf(ports, flags),
    home: homeOf(ports, flags),
    ...openingOf(ports, flags),
    clientSettings: clientSettingsOf(ports),
    roamingStorage: undefined,
    steamCollections: ports.steamCollections && keptCollections(ports.steamCollections),
  };
}

const wantsYear = (flags: QaFlags) => Boolean(flags.SAMPLE_YEAR || flags.REWIND_DAY);

// A year of uses alone has no game in it, so the Rewind has nothing to show.
function sampleOf(flags: QaFlags) {
  if (flags.REWIND_EMPTY) return sampleYearOfUses();
  return wantsYear(flags) ? sampleYear() : undefined;
}

/** What the start takes on fixture data: nothing stored, and the invented year when asked. */
export const qaStart = (flags: QaFlags = QA_FLAGS) => ({
  fixtureBuild: true,
  sampleHistory: sampleOf(flags),
});

const failing = (flags: QaFlags) => [
  ...(flags.FORCE_QAM_ERROR ? (["panel"] as const) : []),
  ...(flags.FORCE_SHELF_ERROR || flags.FORCE_HOME_CRASH ? (["home"] as const) : []),
];

/** The screens with the places the flags make fail. */
export const qaScreens = (options: ScreensOptions, flags: QaFlags = QA_FLAGS): ScreensOptions => ({
  ...options,
  caches: keptCaches(options.caches),
  failing: failing(flags),
});

/** The scope the update check asks: one that always answers 99.0.0 under its flag. */
export const qaReleases = (scope: unknown, flags: QaFlags = QA_FLAGS): unknown =>
  flags.UPDATE_AVAILABLE ? releasedScope : scope;

const LEVELS = ["info", "warn", "error"] as const;

/** Says the build is on fixture data, then the sample lines `LOG_LINES` asks for. */
export function qaLog(log: Logger, flags: QaFlags = QA_FLAGS): void {
  log.warn("QA flags on: nothing is written", { flags: Object.keys(flags) });
  const lines = flags.LOG_LINES ? Math.max(Number(flags.LOG_LINES) || 0, 40) : 0;
  for (let i = 1; i <= lines; i++) {
    log[LEVELS[i % LEVELS.length] ?? "info"](`qa: sample line ${i} of ${lines}`, { line: i });
  }
}
