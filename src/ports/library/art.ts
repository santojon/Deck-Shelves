// Where an app's art loads from: the user's own image first, then the client's copy, then the
// store's. The core tries each kind's addresses in the order given.
import type { AppArt } from "@deck-shelves/core";
import type { Client } from "../../client/client";
import { numberOf, textOf, tried } from "../../client/values";
import { STEAM_CDN_AKAMAI, STEAM_CDN_CLOUDFLARE } from "../../constants";
import { memberOf, methodOf } from "../shape";

const CLIENT = "https://steamloopback.host";

/** What the client says of one app's art files. */
interface Files {
  readonly appId: number;
  /** The client's cache version of the app's files, which changes when it downloads them again. */
  readonly version: string | undefined;
  /** The file names the client's details give, where they differ from the usual ones. */
  readonly named: unknown;
  readonly portrait: string;
  readonly iconHash: string | undefined;
}

// The client keeps the version as a text or as a number.
const versionOf = (value: unknown) => textOf(value) ?? numberOf(value)?.toString();

function filesOf(client: Client, appId: number): Files {
  const overview = tried(() => methodOf(client.apps, "GetAppOverviewByAppID")?.(appId));
  const details = tried(() => methodOf(client.appDetails, "GetAppDetails")?.(appId));
  return {
    appId,
    version: versionOf(memberOf(overview, "local_cache_version")),
    named: memberOf(details, "libraryAssets"),
    portrait: textOf(memberOf(overview, "library_capsule_filename")) ?? "library_600x900.jpg",
    iconHash: textOf(memberOf(overview, "icon_hash")),
  };
}

// The client rewrites a custom image in place, so its address carries the art's revision.
const own = (name: string, revision: number) => `/customimages/${name}?c=${revision}`;

const cached = (files: Files, file: string, revision: number) => {
  const version = files.version === undefined ? "" : `c=${files.version}&`;
  return `${CLIENT}/assets/${files.appId}/${file}?${version}r=${revision}`;
};

const store = (appId: number, file: string) =>
  `${STEAM_CDN_CLOUDFLARE}/store_item_assets/steam/apps/${appId}/${file}`;

const mirror = (appId: number, file: string) => `${STEAM_CDN_AKAMAI}/steam/apps/${appId}/${file}`;

const unique = (addresses: readonly string[]) => Array.from(new Set(addresses));

// The client's copies of a file under the name its details give and under the usual one; none
// without a cache version, which an app the client never downloaded art for lacks.
function copies(files: Files, key: string, usual: string, revision: number): string[] {
  if (files.version === undefined) return [];
  const named = textOf(memberOf(files.named, key)) ?? usual;
  return [cached(files, named, revision), cached(files, usual, revision)];
}

function portrait(files: Files, revision: number): string[] {
  const { appId } = files;
  return [
    own(`${appId}p.png`, revision),
    own(`${appId}p.jpg`, revision),
    cached(files, files.portrait, revision),
    cached(files, "library_600x900.jpg", revision),
    ...["library_600x900.jpg", "library_600x900_2x.jpg", "capsule_616x353.jpg", "header.jpg"].flatMap(
      (file) => [store(appId, file), mirror(appId, file)],
    ),
    ...["capsule_467x181.jpg", "capsule_231x87.jpg", "capsule_184x69.jpg", "capsule_sm_120.jpg"].map(
      (file) => store(appId, file),
    ),
  ];
}

function header(files: Files, revision: number): string[] {
  const { appId } = files;
  const local = copies(files, "strHeaderImage", "library_header.jpg", revision);
  return [
    own(`${appId}.png`, revision),
    own(`${appId}.jpg`, revision),
    ...local,
    ...(local.length > 0 ? [cached(files, "header.jpg", revision)] : []),
    ...copies(files, "strHeroImage", "library_hero.jpg", revision).slice(0, 1),
    store(appId, "header.jpg"),
    store(appId, "library_header.jpg"),
    mirror(appId, "header.jpg"),
    store(appId, "library_hero.jpg"),
  ];
}

function hero(files: Files, revision: number): string[] {
  const { appId } = files;
  return [
    own(`${appId}_hero.png`, revision),
    own(`${appId}_hero.jpg`, revision),
    ...copies(files, "strHeroImage", "library_hero.jpg", revision).slice(0, 1),
    store(appId, "library_hero.jpg"),
    mirror(appId, "library_hero.jpg"),
  ];
}

function logo(files: Files, revision: number): string[] {
  const { appId } = files;
  return [
    own(`${appId}_logo.png`, revision),
    ...copies(files, "strLogoImage", "logo.png", revision),
    store(appId, "logo.png"),
  ];
}

// An icon by its hash never changes, so it needs no revision.
function icon(files: Files, revision: number): string[] {
  const { appId, iconHash } = files;
  const community = `${STEAM_CDN_AKAMAI}/steamcommunity/public/images/apps/${appId}/${iconHash}`;
  return [
    own(`${appId}_icon.png`, revision),
    own(`${appId}_icon.jpg`, revision),
    ...(files.version === undefined ? [] : [cached(files, "icon.jpg", revision)]),
    ...(iconHash === undefined ? [] : [`${community}.jpg`, `${community}.png`]),
    store(appId, "icon.jpg"),
  ];
}

/** The art of an app, whether the client lists it or only the store has it. */
export function artOf(client: Client, appId: number, revision: number): AppArt {
  const files = filesOf(client, appId);
  return {
    portrait: unique(portrait(files, revision)),
    header: unique(header(files, revision)),
    hero: unique(hero(files, revision)),
    logo: unique(logo(files, revision)),
    icon: unique(icon(files, revision)),
  };
}
