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
  type ClientScreens,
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
  createClientScreens,
  createClientSettings,
  createClientTexts,
  createCollectionEditor,
  createCollectionStore,
  createControllers,
  createDownloadQueue,
  createFriendStore,
  createInstallFolders,
  createMainWindow,
  createReducedMotion,
  createRoamingStorage,
  createScheduledUpdates,
  createScreenshots,
  createStoreLanguages,
  createSystemInfo,
  createThemePresence,
  type DownloadQueue,
  type FriendStore,
  type InstallFolders,
  type MainWindow,
  type ReducedMotion,
  type RoamingStorage,
  type ScheduledUpdates,
  type Screenshots,
  type StoreLanguages,
  type SystemInfoReader,
  type ThemePresence,
} from "@open-gaming-tools/steam";
import { launchApp } from "@open-gaming-tools/steam/engine";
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
  readonly scheduledUpdates: ScheduledUpdates;
  readonly friends: FriendStore;
  readonly screenshots: Screenshots;
  /** The folders the client installs into, with the space on their drives. */
  readonly installFolders: InstallFolders;
  /** The client's own screens, by name. */
  readonly screens: ClientScreens;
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
  /** Whether another party's theme is on in the client's main window. */
  readonly theme: ThemePresence;
  /** Whether the user asked for less motion, in the client or in the system. */
  readonly motion: ReducedMotion;
  readonly controllers: Controllers;
  readonly roaming: RoamingStorage;
  /** The window the client draws its controller interface in. */
  readonly main: MainWindow;
  /** A reader of that window of its own, for a listener that has to follow the window the
   *  client has now: the client's notice stays with the window it was taken on. */
  mainWindow(): MainWindow;
  /** Starts an app, or a shortcut, as the client's own play button does. */
  launch(appId: number): void;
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
    scheduledUpdates: createScheduledUpdates(global),
    friends: createFriendStore(global),
    screenshots: createScreenshots(global),
    installFolders: createInstallFolders(global),
    screens: createClientScreens(global),
    settings: createClientSettings(global),
    texts: createClientTexts(global),
    locale: createClientLocale(global),
    addresses: createClientAddresses(global),
    account: createAccountStore(global),
    battery: createBattery(global),
    system: createSystemInfo(global),
    theme: createThemePresence(global),
    motion: createReducedMotion(global),
    controllers: createControllers(global),
    roaming: createRoamingStorage(global),
    main: createMainWindow(global),
    mainWindow: () => createMainWindow(global),
    launch: (appId) => void launchApp(scope, appId),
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
