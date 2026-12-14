// Where an app's art loads from: the user's own image first, then the client's copy, then the
// store's. The core tries each kind's addresses in the order given.
import type { AppArt } from "@deck-shelves/core";
import type { AppAssets } from "@open-gaming-tools/steam";
import type { Client } from "../../client/client";
import { textOf } from "../../client/values";
import { STEAM_CDN_AKAMAI, STEAM_CDN_CLOUDFLARE } from "../../constants";

const CLIENT = "https://steamloopback.host";

/** What the client says of one app's art files. */
interface Files {
  readonly appId: number;
  /** The client's cache version of the app's files, which changes when it downloads them again. */
  readonly version: string | undefined;
  /** The file names the client's details give, maybe in a folder of the app's, and the whole
   *  address of the art behind its page. */
  readonly named: AppAssets | undefined;
  readonly portrait: string;
  readonly iconHash: string | undefined;
}

function filesOf(client: Client, appId: number): Files {
  const overview = client.apps.overview(appId);
  return {
    appId,
    version: textOf(overview?.cacheVersion),
    named: client.appDetails.details(appId)?.assets,
    portrait: textOf(overview?.capsuleFile) ?? "library_600x900.jpg",
    iconHash: textOf(overview?.iconHash),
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

type Named = "header" | "hero" | "logo";

// The client's copies of a file under the name its details give and under the usual one; none
// without a cache version, which an app the client never downloaded art for lacks.
function copies(files: Files, key: Named, usual: string, revision: number): string[] {
  if (files.version === undefined) return [];
  const named = textOf(files.named?.[key]) ?? usual;
  return [cached(files, named, revision), cached(files, usual, revision)];
}

// The art behind the page: a file the details name, then the whole address the client gives,
// then the usual file, which only an app of the older layout keeps.
function heroes(files: Files, revision: number): string[] {
  const local = copies(files, "hero", "library_hero.jpg", revision);
  const given = textOf(files.named?.hero) === undefined ? [] : local.slice(0, 1);
  const address = textOf(files.named?.heroAddress);
  return [...given, ...(address === undefined ? [] : [address]), ...local.slice(-1)];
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
  const local = copies(files, "header", "library_header.jpg", revision);
  return [
    own(`${appId}.png`, revision),
    own(`${appId}.jpg`, revision),
    ...local,
    ...(local.length > 0 ? [cached(files, "header.jpg", revision)] : []),
    ...heroes(files, revision).slice(0, 1),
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
    ...heroes(files, revision),
    store(appId, "library_hero.jpg"),
    mirror(appId, "library_hero.jpg"),
  ];
}

function logo(files: Files, revision: number): string[] {
  const { appId } = files;
  return [
    own(`${appId}_logo.png`, revision),
    ...copies(files, "logo", "logo.png", revision),
    store(appId, "logo.png"),
  ];
}

// The client keeps an icon under its hash. An icon by its hash never changes, so the
// community's copy needs no revision.
function icon(files: Files, revision: number): string[] {
  const { appId, iconHash } = files;
  const community = `${STEAM_CDN_AKAMAI}/steamcommunity/public/images/apps/${appId}/${iconHash}`;
  const hashed = iconHash !== undefined && files.version !== undefined;
  return [
    own(`${appId}_icon.png`, revision),
    own(`${appId}_icon.jpg`, revision),
    ...(hashed ? [cached(files, `${iconHash}.jpg`, revision)] : []),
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
