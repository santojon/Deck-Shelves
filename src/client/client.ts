// The Steam client as the edition reads it, through the readers of `@open-gaming-tools/steam`, and
// as it acts on it, through the client's own objects. Those are looked up at each use: a client
// that is still starting has not made all of them yet.
import {
  type AccountStore,
  type AppArtReader,
  type AppDetailsStore,
  type AppLanguages,
  type AppStore,
  type Battery,
  type ClientAddresses,
  type ClientLocale,
  type ClientSettings,
  type ClientTexts,
  type CollectionEditor,
  type CollectionStore,
  type Controllers,
  createAccountStore,
  createAppArt,
  createAppDetailsStore,
  createAppLanguages,
  createAppStore,
  createBattery,
  createClientAddresses,
  createClientLocale,
  createClientSettings,
  createClientTexts,
  createCollectionEditor,
  createCollectionStore,
  createControllers,
  createDownloadQueue,
  createFriendStore,
  createMainWindow,
  createRoamingStorage,
  createScreenshots,
  createStoreLanguages,
  createSystemInfo,
  type DownloadQueue,
  type FriendStore,
  type MainWindow,
  type RoamingStorage,
  type Screenshots,
  type StoreLanguages,
  type SystemInfoReader,
} from "@open-gaming-tools/steam";
import { ASKED } from "../ports/library/store";
import { memberOf } from "../ports/shape";

export interface Client {
  readonly apps: AppStore;
  readonly collections: CollectionStore;
  readonly collectionEditor: CollectionEditor;
  readonly appDetails: AppDetailsStore;
  /** The languages each app comes in, from what the client has loaded of the library. */
  readonly languages: AppLanguages;
  /** The languages the store lists for a game. A single reader, so an app two shelves ask for at
   *  the same time is asked for once. */
  readonly storeLanguages: StoreLanguages;
  /** Where each app's art loads from, and the notice that one app's art changed. */
  readonly art: AppArtReader;
  readonly downloads: DownloadQueue;
  readonly friends: FriendStore;
  readonly screenshots: Screenshots;
  readonly settings: ClientSettings;
  /** The client's texts, by token, in the user's language. */
  readonly texts: ClientTexts;
  /** The language the client's interface is in. */
  readonly locale: ClientLocale;
  /** The addresses the client opens for its own pages. */
  readonly addresses: ClientAddresses;
  readonly account: AccountStore;
  readonly battery: Battery;
  readonly system: SystemInfoReader;
  readonly controllers: Controllers;
  readonly roaming: RoamingStorage;
  /** The window the client draws its controller interface in. */
  readonly main: MainWindow;
  /** A reader of that window of its own, for a listener that has to follow the window the
   *  client has now: the client's notice stays with the window it was taken on. */
  mainWindow(): MainWindow;
  /** The scripting object the client gives its own pages, for the calls that act. */
  readonly steam: unknown;
  /** The client's windows, for the moves that act on the controller interface's one. */
  readonly windows: unknown;
  /** The client's own store of apps, whose overview its own game menu takes. */
  readonly appStore: unknown;
}

/** The client as `scope`, its global object, holds it. */
export function clientOf(scope: object): Client {
  const global = { global: scope };
  return {
    apps: createAppStore({ ...global, storeCategories: ASKED }),
    collections: createCollectionStore(global),
    collectionEditor: createCollectionEditor(global),
    appDetails: createAppDetailsStore(global),
    languages: createAppLanguages(global),
    storeLanguages: createStoreLanguages(global),
    art: createAppArt(global),
    downloads: createDownloadQueue(global),
    friends: createFriendStore(global),
    screenshots: createScreenshots(global),
    settings: createClientSettings(global),
    texts: createClientTexts(global),
    locale: createClientLocale(global),
    addresses: createClientAddresses(global),
    account: createAccountStore(global),
    battery: createBattery(global),
    system: createSystemInfo(global),
    controllers: createControllers(global),
    roaming: createRoamingStorage(global),
    main: createMainWindow(global),
    mainWindow: () => createMainWindow(global),
    get steam() {
      return memberOf(scope, "SteamClient");
    },
    get windows() {
      return memberOf(scope, "SteamUIStore");
    },
    get appStore() {
      return memberOf(scope, "appStore");
    },
  };
}
