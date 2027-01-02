// @vitest-environment jsdom
import {
  kitPassed,
  PORTS_VERSION as CORE_PORTS,
  runPortKit,
  unavailable,
} from "@deck-shelves/core/integrations";
import { APP_ART_ORIGINS } from "@open-gaming-tools/steam";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { bindings, PORTS_VERSION } from "../../ports";
import { artPorts } from "../../ports/library/art";
import { bindDom } from "./client-dom";
import { fakeClient } from "./fake-client";
import { fakeHome, TEXTS } from "./fake-home";
import { fakeLoader, quietLog } from "./fake-loader";

// A small world, so each of the kit's checks on the library has something to read; a client
// with its on-screen keyboard, whose modules export and that keeps and writes its idle timeouts.
function client() {
  const { scope } = fakeClient({
    account: "76561198000000042",
    apps: [
      {
        appid: 10,
        display_name: "Aurora Drift",
        app_type: 1,
        local_cache_version: 7,
        bitfield_supported_languages: "1",
      },
    ],
    recent: [10],
    screenshots: [{ nAppID: 10, strUrl: "screenshots/10/1.jpg" }],
    texts: { "#AppDetails_Feature_SinglePlayer": "Single-player", ...TEXTS },
    settings: { system_idle_screensaver_ac_sec: 300, system_idle_screensaver_battery_sec: 120 },
  });
  const Input = { ShowGamepadKeyboard: () => true, HideGamepadKeyboard: () => true };
  const Settings = { SetSetting: () => undefined };
  return { ...scope, SteamClient: { ...scope.SteamClient, Input, Settings }, webpackChunksteamui: [] };
}
const library = { findModule: () => undefined };

const FOLDERS = {
  supported: true,
  libraries: [{ id: "1001", label: "steam", category: "internal", mounted: true }],
  appLibrary: { "10": "1001" },
};
const ANSWERS: Readonly<Record<string, unknown>> = {
  get_library_locations: FOLDERS,
  get_wishlist: { ok: true, ids: [10, 20] },
};
const backend = (method: string) => ANSWERS[method];

// The members of the loader's library that are read only where nothing before them serves.
const RESERVES = [
  "Navigation",
  "DialogButton",
  "ToggleField",
  "SliderField",
  "TextField",
  "afterPatch",
];

describe("the edition's bindings", () => {
  it("pass the core's port kit at the version they state", async () => {
    const { loader } = fakeLoader({ answer: backend, library });
    const scope = client();
    const results = await runPortKit(bindings(loader, quietLog, scope).ports, {
      statedVersion: PORTS_VERSION,
      again: () => bindings(loader, quietLog, scope).ports,
    });
    expect(results.filter((result) => !result.ok)).toEqual([]);
    expect(kitPassed(results)).toBe(true);
    expect(results.map((result) => result.check)).toEqual(
      expect.arrayContaining([
        "roaming storage keeps a text",
        "roaming storage reads a missing key as nothing",
        "earlier records cannot write",
        "steam collections report what they offer",
        "account keeps its id across two starts",
        "account subscription stops",
        "library subscription stops",
        "appEvents subscription stops",
        "home subscription stops",
        "home card appearance subscription stops",
        "home recents row lists app ids",
        "art cache gives origins alone or a whole cache",
        "library art lists each kind's addresses",
        "library folders are named",
        "library feature names are texts",
        "library recent games are app ids",
        "library screenshots have an app and an address",
        "library friends count by app",
        "library friends in an app are a list",
        "library quick action has a kind and a run",
        "library descriptions are texts",
        "recents holder reads and its subscription stops",
        "recents subscription stops",
        "coexistence never lists this copy among the others",
        "coexistence subscription stops",
        "sidecar subscription stops",
        "network refuses a host off its list",
        "network wishlist gives app ids",
        "app menu entries are taken back",
        "input subscription stops",
        "input keyboard shows and hides",
        "library takes the fields in use",
        "library languages of an app are tags, never an empty list",
        "library language lists settle once ended",
        "environment client language is a tag and its subscription stops",
        "environment device takes the fields in use",
        "environment clock",
        "appearance theme is a yes, a no or unknown",
        "appearance reduced motion is a yes, a no or unknown",
        "sidecar takes its tabs back",
        "widget readings are at hand and stop",
        "widget readings know the hour format or say nothing",
        "widget readings give each folder's free space",
        "client screens say which they open",
      ]),
    );
  });

  it("pass the kit's check of the copies with a copy of the 3.4 line running beside them", async () => {
    const { loader } = fakeLoader({ answer: backend });
    const scope = { ...client(), __DECK_SHELVES_INSTANCES__: { another: { dispose() {} } } };
    const ports = bindings(loader, quietLog, scope).ports;
    expect(ports.coexistence?.others()).toEqual([expect.objectContaining({ line: "earlier" })]);
    const results = await runPortKit(ports, { statedVersion: PORTS_VERSION });
    expect(results.filter((result) => !result.ok)).toEqual([]);
  });

  it("hand the core the store's origins for the copies of its art, and their own beside", () => {
    const { loader } = fakeLoader({ answer: backend, library });
    const bound = bindings(loader, quietLog, client());
    expect(bound.ports.artCache).toMatchObject({ origins: APP_ART_ORIGINS.store });
    expect(Object.keys(bound.ports.artCache ?? {})).toEqual(["origins", "platform"]);
    expect(bound.ports.images).toBeDefined();
    expect(bound.ports.images?.peek("https://shared.steamstatic.com/store_item_assets/steam/apps/10/header.jpg")).toBeUndefined();
    bound.stop();
  });

  it("hand a test build no copies of the store's art", () => {
    expect(artPorts(window, true)).toEqual({});
  });

  it("leave the reserves of the loader's library unread as they are made", () => {
    const { loader } = fakeLoader({ answer: backend, library });
    const read = new Set<string | symbol>();
    const spied = new Proxy(loader.lent.library as object, {
      get(target, name) {
        read.add(name);
        return Reflect.get(target, name);
      },
    });
    const lent = { ...loader.lent, library: spied };
    const bound = bindings({ ...loader, lent }, quietLog, client());
    expect(read).toContain("Focusable");
    for (const name of RESERVES) expect(read).not.toContain(name);
    bound.stop();
  });

  it("lend the client's keyboard to the UI library's text fields", () => {
    const shown = vi.fn();
    const scope = client();
    scope.SteamClient.Input = { ...scope.SteamClient.Input, ShowGamepadKeyboard: shown };
    const { ports } = bindings(fakeLoader({ library }).loader, quietLog, scope);
    const components = ports.ui?.components as { keyboard?: { show(field: Element): void } };
    components.keyboard?.show(document.createElement("input"));
    expect(shown).toHaveBeenCalledTimes(1);
  });

  it("give the UI library the client's look to follow", () => {
    const bound = bindings(fakeLoader({ library }).loader, quietLog, client());
    const components = bound.ports.ui?.components as { clientLook?: { read(): unknown } };
    expect(components.clientLook?.read()).toEqual({});
    bound.stop();
  });

  it("start the client's menus the UI library draws on the props the client takes for it", () => {
    const bound = bindings(fakeLoader({ library }).loader, quietLog, client());
    const components = bound.ports.ui?.components as { choice?: { initialItem?: unknown } };
    expect(components.choice?.initialItem).toEqual({ preferredFocus: true });
    bound.stop();
  });

  it("are written for the major of the ports the core has", () => {
    expect(PORTS_VERSION.split(".")[0]).toBe(CORE_PORTS.split(".")[0]);
  });

  it("leave out the ports and members the loader's place does not fill", () => {
    const missing = unavailable(bindings(fakeLoader({ library }).loader, quietLog, client()).ports);
    expect(missing).toEqual(
      expect.arrayContaining([
        "lifecycle.safeMode",
        "quickAccess.mark",
        "backend.on",
        "pluginServices",
      ]),
    );
    for (const filled of [
      "home",
      "home.hideNative",
      "home.subscribeRebuilt",
      "home.cardAppearance",
      "home.overlay",
      "home.recentsRow",
      "recents",
      "coexistence",
      "navigation",
      "navigation.focusRecents",
      "navigation.menusOpen",
      "ui",
      "quickAccess",
      "pages",
      "notifications",
      "backend",
      "storage",
      "lifecycle.newSession",
      "library.openApp",
      "library.openSource",
      "library.openStore",
      "library.friends",
      "library.friendsIn",
      "library.art",
      "library.descriptions",
      "library.quickAction",
      "library.folders",
      "library.featureNames",
      "library.recent",
      "library.screenshots",
      "library.screenshotsAllowed",
      "account",
      "appEvents",
      "roamingStorage",
      "earlierRecords",
      "sidecar",
      "sidecar.open",
      "sidecar.close",
      "filePicker",
      "network",
      "network.wishlist",
      "network.country",
      "appMenu",
      "appMenu.entries",
      "appMenu.openForCard",
      "input",
      "input.keyboard",
      "clientSettings",
      "appearance",
      "appearance.theme",
      "appearance.reducedMotion",
      "environment.device",
      "environment.clientLanguage",
      "library.fieldsInUse",
      "library.languages",
      "steamCollections",
      "steamCollections.createDynamic",
      "widgetReadings",
      "clientScreens",
    ])
      expect(missing).not.toContain(filled);
  });

  it("keep an app's art when the client builds its Home again, and read it again once its page is left", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const home = fakeHome();
    bindDom({ createRoot });
    const scope = { ...client(), SteamUIStore: home.store };
    const { loader } = fakeLoader({ answer: backend });
    const bound = bindings({ ...loader, routerHook: {} }, quietLog, scope);
    const { library } = bound.ports;
    const heard: unknown[] = [];
    library?.subscribe((change) => heard.push(change));
    const before = await library?.art?.(10);

    const area = bound.ports.home?.mount(
      () => null,
      () => {},
    );
    await act(async () => area?.ready());
    expect(await library?.art?.(10)).toEqual(before);
    home.leave();
    await home.frame();
    home.build();
    await home.frame();
    expect(await library?.art?.(10)).toEqual(before);
    expect(heard).not.toContainEqual({ apps: [] });

    home.go("/library/app/10");
    home.go("/library/home");
    expect(heard).toContainEqual({ apps: [10] });
    expect(await library?.art?.(10)).not.toBe(before);

    await act(async () => bound.stop());
    home.close();
    vi.unstubAllGlobals();
  });

  it("leave the client's own ports out where the client is not there", () => {
    const missing = unavailable(bindings(fakeLoader().loader, quietLog, {}).ports);
    expect(missing).toEqual(
      expect.arrayContaining([
        "roamingStorage",
        "hostPage",
        "clientSettings",
        "input.keyboard",
        "library.languages",
      ]),
    );
  });

  it("report the client's collections on the port given before the client had them", () => {
    const { collectionStore, ...scope } = client();
    const { steamCollections } = bindings(fakeLoader().loader, quietLog, scope).ports;
    expect(steamCollections?.report().store).toBe(false);
    Object.assign(scope, { collectionStore });
    expect(steamCollections?.report().store).toBe(true);
  });

  it("read an app's languages from the client that had no app store when they were made", () => {
    const { appStore, ...scope } = client();
    const { library } = bindings(fakeLoader().loader, quietLog, scope).ports;
    expect(library?.languages).toBeUndefined();
    Object.assign(scope, { appStore });
    expect(library?.languages?.of(10)).toEqual(["en"]);
  });
});
