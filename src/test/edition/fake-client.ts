// A stand-in for the Steam client's shared context: its stores and its scripting object, holding
// what a test gives them and recording who registered for which notice.
type Listener = (...args: unknown[]) => void;

export interface FakeOverview {
  appid: number;
  display_name?: string;
  [field: string]: unknown;
}

export interface FakeCollection {
  id: string;
  displayName?: string;
  bIsDynamic?: boolean;
  /** The app ids it holds. */
  apps: number[];
}

export interface FakeClientOptions {
  apps?: FakeOverview[];
  collections?: FakeCollection[];
  /** The ids of the favorite apps. */
  favorites?: number[];
  hidden?: number[];
  /** False while the client has not built its own collections yet. */
  ready?: boolean;
  account?: string;
  /** The client's list of the user's friends. */
  friends?: unknown[];
  /** The ids of the recent games, newest first. */
  recent?: number[];
  /** The user's screenshots, as rows of the client. */
  screenshots?: unknown[];
  /** The client's texts by token, in the user's language. */
  texts?: Record<string, string>;
  /** The client's own settings. */
  settings?: Record<string, unknown>;
}

const EMPTY = {
  apps: [] as FakeOverview[],
  collections: [] as FakeCollection[],
  favorites: [] as number[],
  hidden: [] as number[],
  ready: true,
  friends: [] as unknown[],
  recent: [] as number[],
  screenshots: [] as unknown[],
  texts: {} as Record<string, string>,
  settings: {} as Record<string, unknown>,
};

export function fakeClient(options: FakeClientOptions = {}) {
  const given = { ...EMPTY, ...options };
  const apps = new Map(given.apps.map((app) => [app.appid, app] as const));
  const collections = new Map(given.collections.map((c) => [c.id, c] as const));
  const state = {
    ready: given.ready,
    account: given.account,
    favorites: given.favorites,
    hidden: new Set(given.hidden),
  };
  const registered = new Map<string, Set<Listener>>();
  const roaming = new Map<string, string>();
  const details = new Map<number, unknown>();
  const descriptions = new Map<number, unknown>();
  const tagNames = new Map<unknown, string>();
  const downloads: unknown[] = [];
  const shots = given.screenshots;
  /** What the client was asked to do, as `call argument…`. */
  const asked: string[] = [];
  const records =
    (name: string) =>
    (...args: unknown[]) =>
      void asked.push([name, ...args].join(" "));

  const register = (name: string) => (listener: Listener) => {
    const set = registered.get(name) ?? new Set<Listener>();
    registered.set(name, set.add(listener));
    return { unregister: () => set.delete(listener) };
  };
  const overviews = (ids: readonly number[]) => ids.flatMap((id) => apps.get(id) ?? []);
  const shown = (c: FakeCollection) => ({ ...c, allApps: overviews(c.apps), apps: new Set(c.apps) });
  const own = (id: string, ids: readonly number[]) => shown({ id, displayName: id, apps: [...ids] });
  // The client throws inside its store when its own collections are read too early.
  const built = <T>(value: () => T): T => {
    if (!state.ready) throw new Error("the collections are not built yet");
    return value();
  };
  const ownCollections: Record<string, () => unknown> = {
    favorite: () => own("favorite", state.favorites),
    recent: () => ({ id: "recent", visibleApps: overviews(given.recent) }),
  };

  const scope = {
    appStore: {
      m_mapApps: apps,
      GetAppOverviewByAppID: (id: number) => apps.get(id),
      GetLocalizationForStoreTag: (tag: unknown) => tagNames.get(tag),
    },
    collectionStore: {
      get m_mapCollectionsFromStorage() {
        return new Map([...collections].map(([id, c]) => [id, shown(c)]));
      },
      get allAppsCollection() {
        return built(() => own("all-apps", [...apps.keys()]));
      },
      get localGamesCollection() {
        return built(() =>
          own(
            "local-install",
            [...apps.values()].filter((a) => a.installed === true).map((a) => a.appid),
          ),
        );
      },
      GetCollection(id: string) {
        const made = ownCollections[id];
        if (made) return built(made);
        const found = collections.get(id);
        return found && shown(found);
      },
      BIsHidden: (id: number) => state.hidden.has(id),
    },
    appDetailsStore: {
      m_mapAppData: details,
      RequestDescriptionsData: records("RequestDescriptionsData"),
      GetDescriptions: (id: number) => descriptions.get(id),
    },
    downloadsStore: { m_DownloadItems: new Map([["0", downloads]]) },
    friendStore: { allFriends: given.friends },
    settingsStore: { clientSettings: given.settings },
    LocalizationManager: {
      LocalizeString: (token: string) => given.texts[token] ?? null,
      LocalizeStringFromFallback: () => null,
    },
    urlStore: { m_steamUrls: { userwishlist: { url: "https://store.example/wishlist/me" } } },
    App: { GetCurrentUser: () => ({ strSteamID: state.account }) },
    SteamClient: {
      Apps: {
        RegisterForAppOverviewChanges: register("overviews"),
        RunGame: records("RunGame"),
      },
      Downloads: {
        ResumeAppUpdate: records("ResumeAppUpdate"),
        EnableAllDownloads: records("EnableAllDownloads"),
        RegisterForDownloadItems: register("downloads"),
      },
      GameSessions: { RegisterForAppLifetimeNotifications: register("lifetime") },
      Screenshots: {
        GetAllAppsLocalScreenshotsCount: async () => shots.length,
        GetAllAppsLocalScreenshotsRange: async (start: number, end: number) =>
          shots.slice(start, end + 1),
      },
      URL: { ExecuteSteamURL: records("ExecuteSteamURL") },
      WebChat: { OpenURLInClient: records("OpenURLInClient") },
      System: {
        OpenInSystemBrowser: records("OpenInSystemBrowser"),
        RegisterForOnSuspendRequest: register("suspend"),
        RegisterForOnResumeFromSuspend: register("resume"),
      },
      RoamingStorage: {
        GetString: async (key: string) => roaming.get(key) ?? "",
        SetString: async (key: string, value: string) => void roaming.set(key, value),
        DeleteKey: async (key: string) => void roaming.delete(key),
      },
    },
  };

  return {
    scope,
    apps,
    collections,
    state,
    roaming,
    details,
    descriptions,
    tagNames,
    downloads,
    asked,
    /** Sends a notice to everyone registered for it. */
    send(name: string, ...args: unknown[]) {
      for (const listener of [...(registered.get(name) ?? [])]) listener(...args);
    },
    listening: (name: string) => registered.get(name)?.size ?? 0,
  };
}

type Answer = (args: Readonly<Record<string, unknown>>) => unknown;

/** A stand-in for the plugin's backend: each method answers what a test gives it. */
export function fakeBackend(methods: Record<string, Answer> = {}) {
  const calls: string[] = [];
  return {
    calls,
    methods,
    async call(method: string, args: Readonly<Record<string, unknown>> = {}): Promise<unknown> {
      calls.push(method);
      const answer = methods[method];
      if (!answer) throw new Error(`no method ${method}`);
      return answer(args);
    },
  };
}
