// What the edition adds to the core's screens: its rows in their named places, in its own texts,
// the links, the problem report's form and fields, the cache groups whose records are its own,
// and the Diagnostics' lines about the place.
import type { BackendPort, EnvironmentPort, Logger } from "@deck-shelves/core";
import type { CoreStart } from "@deck-shelves/core/integrations";
import type { PanelPlaces, ScreensOptions } from "@deck-shelves/core/presentation";
import { clientOf } from "../client/client";
import { mainWindowOf } from "../client/windows";
import {
  DISCORD_INVITE,
  GITHUB_ISSUES_NEW,
  GITHUB_RELEASES,
  GITHUB_REPO,
  KOFI_URL,
  REDDIT_COMMUNITY,
} from "../constants";
import type { BackendVersions } from "../ports/backend";
import { catalogOf } from "../texts";
import { BadgeRow, badgeSwitches, ShelfBadge } from "./badge";
import { cacheGroups, shelfIds } from "./caches";
import { Parties, SoftwareLines } from "./diagnostics";
import { overviewItems, tourText } from "./docs";
import { Experimental, restartPrompt } from "./experimental";
import { badgesShown, seenIn } from "./parties";
import { linesOf, readingsOf } from "./readings";
import { reportOf } from "./report";
import { placeTexts } from "./texts";

const LINKS: ScreensOptions["links"] = {
  repository: GITHUB_REPO,
  releases: GITHUB_RELEASES,
  releaseNotes: (of) => `${GITHUB_RELEASES}/tag/v${of}`,
  donation: { address: KOFI_URL, label: "Ko-fi" },
  chat: DISCORD_INVITE,
  forum: REDDIT_COMMUNITY,
};

export interface PlacesReach {
  /** The client's global object: the client's objects and the loader's are on it. */
  readonly scope: object;
  /** The loader's UI library, for its own confirmation where the screen asks none. */
  readonly library: unknown;
  readonly backend: BackendPort | undefined;
  /** The core in the bundle, and the one the backend runs. */
  readonly versions: () => BackendVersions;
  readonly locale: EnvironmentPort["locale"] | undefined;
  readonly storage: Storage | undefined;
  readonly version: string;
  readonly log: Logger;
}

type Settings = Readonly<Record<string, unknown>> | undefined;

export function editionScreens(reach: PlacesReach) {
  const client = clientOf(reach.scope);
  const texts = placeTexts(reach.locale);
  // The controller interface's page and the plugin's own, where the parties draw.
  const seen = () => seenIn(reach.scope, [mainWindowOf(client)?.view.document, document]);
  const readings = readingsOf({
    seen,
    steam: () => client.steam,
    call: (method) => reach.backend?.call(method),
    versions: reach.versions,
  });
  const askRestart = restartPrompt({ ...reach, steam: () => client.steam, texts });
  const badges = () => badgesShown(seen());
  let settings: () => Settings = () => undefined;
  let shownVersion = () => reach.version;

  const places: PanelPlaces = {
    experimental: (facade, rows) => (
      <Experimental
        facade={facade}
        rows={rows}
        texts={texts}
        askRestart={askRestart}
      />
    ),
    afterCompatIcons: (facade, rows) => (
      <BadgeRow facade={facade} rows={rows} texts={texts} shown={badges} />
    ),
    shelfDisplay: (_, draft) => <ShelfBadge draft={draft} texts={texts} shown={badges} />,
    shelfMenuDisplay: () => badgeSwitches(texts, badges),
    diagnosticsSoftware: (_, refreshes) => (
      <SoftwareLines readings={readings} texts={texts} refreshes={refreshes} />
    ),
    diagnostics: (_, refreshes) => (
      <Parties readings={readings} texts={texts} refreshes={refreshes} />
    ),
    overviewFeatures: (_, group) => overviewItems(texts, group),
    tourText: (_, step) => tourText(texts, step),
  };

  const options: ScreensOptions = {
    catalogs: catalogOf,
    places,
    links: LINKS,
    report: reportOf(GITHUB_ISSUES_NEW, {
      version: () => shownVersion(),
      beta: () => settings()?.betaChannelEnabled === true,
      client: () => readings.last()?.version,
    }),
    caches: cacheGroups(reach.storage, { shelves: () => shelfIds(settings()) }),
    diagnosticLines: async () => linesOf(await readings.read()),
  };

  return {
    options,
    /** The edition's texts over the core's, in the client's language now. */
    texts: texts.current,
    /** The started core, whose settings say whether the user takes the pre-releases, and the
     *  version it shows. */
    follow(start: CoreStart): void {
      settings = () => start.features?.store.current();
      shownVersion = () => start.version.current();
    },
    stop: texts.stop,
  };
}
