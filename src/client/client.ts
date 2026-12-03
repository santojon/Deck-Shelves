// The Steam client's own objects, under the names its shared context gives them. None of them is
// trusted to have a shape: each binding checks what it reads. Each is looked up when it is read,
// since a client that is still starting has not made all of them yet.
import { memberOf } from "../ports/shape";

export interface Client {
  /** The scripting object the client gives its own pages. */
  readonly steam: unknown;
  readonly apps: unknown;
  readonly collections: unknown;
  readonly appDetails: unknown;
  readonly downloads: unknown;
  readonly friends: unknown;
  /** The client's own settings, as it stores them. */
  readonly settings: unknown;
  /** The client's texts, by token, in the user's language. */
  readonly texts: unknown;
  /** The addresses the client opens for its own pages. */
  readonly addresses: unknown;
  /** The client's own state, which holds the signed-in user. */
  readonly session: unknown;
  /** The client's windows, the one it draws its controller interface in among them. */
  readonly windows: unknown;
  /** The controllers the client knows. */
  readonly controllers: unknown;
}

const NAMES: Readonly<Record<keyof Client, string>> = {
  steam: "SteamClient",
  apps: "appStore",
  collections: "collectionStore",
  appDetails: "appDetailsStore",
  downloads: "downloadsStore",
  friends: "friendStore",
  settings: "settingsStore",
  texts: "LocalizationManager",
  addresses: "urlStore",
  session: "App",
  windows: "SteamUIStore",
  controllers: "ControllerStore",
};

/** The client as `scope`, its global object, holds it. */
export function clientOf(scope: unknown): Client {
  const read = Object.entries(NAMES).map(
    ([member, name]) => [member, { get: () => memberOf(scope, name), enumerable: true }] as const,
  );
  return Object.defineProperties({}, Object.fromEntries(read)) as Client;
}
