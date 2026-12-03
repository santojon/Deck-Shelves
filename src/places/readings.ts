// What the Diagnostics says of the place the plugin runs in: the client's version and channel, the
// themes, the loader's plugins, which parties run and the backend's core. Read when the section
// opens or is refreshed, when its text is copied and when a report is made, never on a timer.
import english from "../../texts/en-US.json";
import { itemsOf, numberOf, textOf } from "../client/values";
import type { BackendVersions } from "../ports/backend";
import { memberOf, methodOf } from "../ports/shape";
import {
  PARTIES,
  PARTY_TEXTS,
  type PartyId,
  partiesRunning,
  type Seen,
  themeLoaderListed,
  themeSheets,
} from "./parties";

export const DASH = "—";

export interface Readings {
  /** The client's version, as it gives it. */
  readonly version?: string;
  /** The client's update channel: stable, or the beta it joined. */
  readonly channel?: string;
  /** The active themes, or the count of the theme loader's sheets; a dash without them. */
  readonly theme: string;
  readonly plugins: readonly string[];
  readonly parties: Readonly<Record<PartyId, boolean>>;
  readonly versions: BackendVersions;
}

export interface ReadingsReach {
  readonly seen: () => Seen;
  /** The client's scripting object. */
  readonly steam: () => unknown;
  readonly call: (method: string) => Promise<unknown> | undefined;
  readonly versions: () => BackendVersions;
}

// A call into the client or the backend may throw, reject or answer anything.
const answer = (ask: (() => unknown) | undefined): Promise<unknown> =>
  Promise.resolve()
    .then(() => ask?.())
    .catch(() => undefined);

// The client names its version one of these ways, by build.
const VERSIONS = ["sSteamUIVersion", "nSteamVersion", "sClientVersion"];
const shown = (value: unknown) => textOf(value) ?? numberOf(value)?.toString();
const versionIn = (info: unknown) =>
  VERSIONS.map((name) => shown(memberOf(info, name))).find((value) => value !== undefined);

// The backend reads the beta the client joined from its install; none means the stable client.
// The system's own branch says nothing of the client's.
function channelOf(found: unknown): string | undefined {
  if (memberOf(found, "supported") !== true) return undefined;
  const beta = textOf(memberOf(found, "beta"));
  return beta ? `Beta: ${beta}` : "Stable";
}

async function themeNames(reach: ReadingsReach, seen: Seen): Promise<string[]> {
  if (!themeLoaderListed(seen)) return [];
  const found = await answer(() => reach.call("get_css_loader_themes"));
  return itemsOf(memberOf(found, "active")).flatMap((name) => textOf(name) ?? []);
}

async function themeLine(reach: ReadingsReach, seen: Seen): Promise<string> {
  const sheets = themeSheets(seen);
  if (sheets === 0) return DASH;
  const names = await themeNames(reach, seen);
  return names.length > 0 ? names.join(", ") : `${english.diag_css_loader} (${sheets})`;
}

async function read(reach: ReadingsReach): Promise<Readings> {
  const seen = reach.seen();
  const steam = reach.steam();
  const [info, channel, theme] = await Promise.all([
    answer(methodOf(memberOf(steam, "System"), "GetSystemInfo")),
    answer(() => reach.call("get_client_channel")),
    themeLine(reach, seen),
  ]);
  return {
    version: versionIn(info),
    channel: channelOf(channel),
    theme,
    plugins: seen.plugins,
    parties: partiesRunning(seen),
    versions: reach.versions(),
  };
}

/** The client's version with its channel, or a dash. */
export function steamText(readings: Readings): string {
  if (readings.version === undefined) return DASH;
  return readings.channel ? `${readings.version} (${readings.channel})` : readings.version;
}

export const listText = (names: readonly string[]): string =>
  names.length > 0 ? names.join(", ") : DASH;

type Mismatch = (versions: { backend: string; bundle: string }) => string;

/** The backend's core; when it is not the bundle's, why every backend call is held. */
export function backendText({ backend, bundle }: BackendVersions, mismatch: Mismatch): string {
  if (backend === undefined) return DASH;
  return backend === bundle ? backend : mismatch({ backend: backend ?? DASH, bundle });
}

const englishMismatch: Mismatch = ({ backend, bundle }) =>
  english.diag_backend_mismatch.replace("{{backend}}", backend).replace("{{bundle}}", bundle);

/** The lines the copied diagnostics and the report get, in English like every report. */
export function linesOf(readings: Readings): string[] {
  const yes = (id: PartyId) => (readings.parties[id] ? "yes" : "no");
  return [
    `Steam: ${steamText(readings)}`,
    `Theme: ${readings.theme}`,
    ...PARTIES.map((id) => `${english[PARTY_TEXTS[id]]}: ${yes(id)}`),
    `Plugins: ${listText(readings.plugins)}`,
    `${english.diag_backend}: ${backendText(readings.versions, englishMismatch)}`,
  ];
}

export function readingsOf(reach: ReadingsReach) {
  let last: Readings | undefined;
  let pending: Promise<Readings> | undefined;
  return {
    /** A read; the parts drawn together share the one under way. */
    read(): Promise<Readings> {
      pending ??= read(reach)
        .then((next) => {
          last = next;
          return next;
        })
        .finally(() => {
          pending = undefined;
        });
      return pending;
    },
    /** The last read, for what cannot wait for one. */
    last: () => last,
  };
}

export type DiagnosticReadings = ReturnType<typeof readingsOf>;
