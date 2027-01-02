// The ports this edition fills for the core, over what the loader and the client give.
import type { Logger } from "@deck-shelves/core";
import type { CoreBindings, CoreStart } from "@deck-shelves/core/integrations";
import { version as CORE_VERSION } from "@deck-shelves/core/package.json";
import {
  createAppLifecycle,
  createClientLook,
  createClientPlaces,
  createClientUi,
} from "@open-gaming-tools/steam";
import { MENU_INITIAL_ITEM } from "@open-gaming-tools/steam/engine";
import { type HostUiPort, isShRoot } from "@shelveslabs/ui";
import React from "react";
import { clientOf } from "../client/client";
import { moveTo } from "../client/focus";
import { GITHUB_RELEASES } from "../constants";
import { accountPort } from "./account";
import { appearancePort } from "./appearance";
import { appMenuPort } from "./app-menu";
import { isOwn } from "./app-menu/items";
import { appEventsPort } from "./app-events";
import { backendPort, checkedBackend, erasing } from "./backend";
import { clientScreensPort } from "./client-screens";
import { clientSettingsPort } from "./client-settings";
import { coexistencePort } from "./coexistence";
import { deviceReadings } from "./device";
import { earlierRecordsPort } from "./earlier-records";
import { environmentPort, systemOf } from "./environment";
import { filePickerPort } from "./file-picker";
import { homePort } from "./home";
import { forgetMeasures } from "./home/card-measures";
import { sectionRootIn } from "./home/reserve";
import { hostPagePort } from "./host-page";
import { inputPort } from "./input";
import { type InstanceRecord, instanceRecord } from "./instances";
import { libraryPort } from "./library";
import { artPorts } from "./library/art";
import { lifecyclePort } from "./lifecycle";
import type { Loader } from "./loader";
import { navigationPort, pageMovesOf } from "./navigation";
import { networkPort } from "./network";
import { notificationsPort } from "./notifications";
import { type Activation, installOwnTab, ownTabWhileHeld } from "./own-tab";
import { pagesPort } from "./pages";
import { powerGuard } from "./power";
import { quickAccess } from "./quick-access";
import { armedWhileHeld, recentsPort } from "./recents";
import { roamingStoragePort } from "./roaming-storage";
import { memberOf } from "./shape";
import { sidecar } from "./sidecar";
import { steamCollectionsPort } from "./steam-collections";
import { deviceStorage, storagePort } from "./storage";
import { tabSectionsPort } from "./tab-sections";
import {
  type ComponentSource,
  filledCodes,
  lentControls,
  libraryComponents,
  lookWhileLoaded,
  uiPort,
} from "./ui";
import { widgetReadingsPort } from "./widgets";

/** The ports version these bindings are written for. */
export const PORTS_VERSION = "2.16.0";

const DESKTOP = new Set(["windows", "macos"]);

// Not `instanceof`: the Home's elements belong to another window.
const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && "nodeType" in value;

/** `scope` is the client's global object, and `record` its record of the plugin's copies. */
export function bindings(
  loader: Loader,
  log: Logger,
  scope: object = globalThis,
  record: InstanceRecord = instanceRecord(scope),
  step?: (name: string) => void,
) {
  const client = clientOf(scope);
  // The plugin's own entries in a game menu's list are not the client's.
  const places = createClientPlaces({ pluginRoot: isShRoot, ownElement: isOwn });
  const { lent } = loader;
  const focusMember = (name: string) => memberOf(memberOf(ui.port.components, "focus"), name);
  const codes = () => focusMember("buttonCodes");
  const column = sidecar({
    ui: () => ui.port.components as HostUiPort,
    codes,
    places,
    shown: () => panel.shown(),
    clientMenu: () => lentComponents.choice?.openMenu,
    log,
  });
  const panel = quickAccess(column.Beside);
  const mounted = createClientUi({ react: React, pluginRoot: isShRoot });
  const lentComponents = libraryComponents(lent.library);
  // The first source that has a member gives it: the edition's own focus move, menu call (a list
  // asked from the column opens in the panel) and initial item, what the client has mounted, then
  // the loader's library where the client has none mounted, and the client's menu and modal stack.
  const own: HostUiPort = {
    focus: { moveTo },
    choice: { openMenu: column.openMenu, initialItem: MENU_INITIAL_ITEM },
  };
  const sources: ComponentSource[] = [
    { current: () => own },
    filledCodes(() => mounted.map.focus?.buttonCodes, lent.library),
    { current: () => mounted.map, subscribe: (listener) => mounted.subscribe(listener) },
    { current: () => lentComponents },
  ];
  // The library's button, toggle, slider and text field are read only where a screen draws one the
  // client has not mounted yet.
  const ui = uiPort(React, sources, log, lentControls(lent.library));
  // The client's look, which the UI library follows on its roots for as long as they are up and
  // the plugin is loaded.
  const look = lookWhileLoaded(createClientLook());
  ui.lend("clientLook", look.source);
  const navigation = pageMovesOf(client, lent.library, log);
  const account = accountPort(client);
  // Every call waits until the backend's core is the bundle's.
  const checked = checkedBackend(backendPort(loader.call), CORE_VERSION, log);
  const backend = erasing(checked.port, () => forgetMeasures(deviceStorage()));
  // The client keeps a single listener for the user's activity, and the edition has no use for it:
  // without that notice, whoever holds the listener keeps it.
  const lifecycle = createAppLifecycle({ global: scope, notices: ["lifetime", "suspend", "resume"] });
  const appEvents = appEventsPort(lifecycle, document, log);
  // The edition's own polls and the presses it tells wait while a game runs.
  const guard = powerGuard({
    client,
    appEvents: appEvents.port,
    running: () => lifecycle.running(),
    log,
  });
  // The device's copies of the store's art, which a card draws at once after a start.
  const art = artPorts(window, __QA_ON__);
  const library = libraryPort(
    {
      client,
      navigation,
      desktop: DESKTOP.has(systemOf(navigator.userAgent) ?? ""),
      call: backend.call,
      account: account.current,
      guard,
    },
    log,
  );
  const device = deviceReadings(
    {
      client,
      call: backend.call,
      guard,
      appEvents: appEvents.port,
      foldersMoved: library.renewFolders,
    },
    log,
  );
  const home = homePort(
    {
      client,
      routerHook: loader.routerHook,
      library: lent.library,
      codes,
      scope,
      gameRunning: guard.gameRunning,
      guard,
      step,
      storage: deviceStorage(),
    },
    log,
  );
  const input = inputPort(
    {
      client,
      codes,
      gameRunning: guard.gameRunning,
      own: (target) => isNode(target) && home.reach.root()?.contains(target) === true,
    },
    log,
  );
  // The library's text fields bring the client's keyboard up for themselves.
  const keyboard = input.port.keyboard;
  if (keyboard) ui.lend("keyboard", { show: (field: Element) => keyboard.show(field) });
  const recents = recentsPort(
    { routerHook: loader.routerHook, library: lent.library, scope },
    log,
  );
  const appMenu = appMenuPort(
    {
      library: lent.library,
      places,
      apps: client.appStore,
      home: home.reach,
      rebuilt: home.rebuilt,
    },
    log,
  );
  const notifications = notificationsPort({ lent }, log);
  // The plugin's sections in the client's own tabs.
  const sections = tabSectionsPort({
    places,
    root: sectionRootIn(lent.library),
    log,
  });
  const stops = [
    ui.stop,
    look.stop,
    library.stop,
    device.stop,
    input.stop,
    guard.stop,
    appEvents.stop,
    home.stop,
    recents.stop,
    appMenu.stop,
    column.stop,
    sections.stop,
    // A Home built again can be in a window the client made anew.
    home.rebuilt(library.renewArt),
    home.rebuilt(() => {
      input.follow();
      device.follow();
      guard.check();
    }),
    // The column closes with the panel, and what the client has mounted is read as it opens.
    panel.port.subscribeShown((shown) => {
      log.debug(shown ? "the panel opened" : "the panel closed");
      if (shown) void mounted.read();
      else column.port.close?.();
    }),
  ];
  const ports: CoreBindings = {
    lifecycle: lifecyclePort(scope),
    environment: environmentPort(window, device.member, client.locale),
    ui: ui.port,
    appearance: appearancePort(client),
    quickAccess: panel.port,
    pages: pagesPort(loader.routerHook, navigation, log),
    notifications,
    backend,
    storage: storagePort(),
    ...art,
    library: library.port,
    account,
    appEvents: appEvents.port,
    home: home.port,
    recents: recents.port,
    appMenu: appMenu.port,
    navigation: navigationPort({ client, navigation, focus: home.focus }, log),
    roamingStorage: roamingStoragePort(client.roaming, memberOf(client.steam, "RoamingStorage")),
    earlierRecords: earlierRecordsPort(),
    hostPage: hostPagePort(client.steam, GITHUB_RELEASES, log),
    coexistence: coexistencePort(scope, record, log),
    network: networkPort({
      call: backend.call,
      account: account.current,
      scope,
      clientAccount: client.account,
      log,
    }),
    sidecar: column.port,
    tabSections: sections.port,
    filePicker: filePickerPort(lent.pick),
    input: input.port,
    clientSettings: clientSettingsPort({ client }, log),
    // Given on every client: its collections can be there only after the plugin is, and the report
    // says at each read what it takes.
    steamCollections: steamCollectionsPort(client.collectionEditor, library.renewCollections),
    widgetReadings: widgetReadingsPort({ client, call: backend.call }, log),
    clientScreens: clientScreensPort(client.screens, log),
  };
  // The same panel in the plugin's own tab of the client's strip.
  const ownTab = (activation: Activation) =>
    installOwnTab({ ...panel.tab, activation, places, log });
  return {
    ports,
    panel: { titleView: panel.titleView, content: panel.content, icon: panel.icon },
    /** The core in the bundle, and the one the backend runs. */
    versions: checked.versions,
    /** What the bindings put in the client on their own, while the started copy holds it. */
    follow(start: CoreStart) {
      // The Home is up by now, with the client's own components mounted around it.
      void mounted.read();
      column.follow(() => start.features?.store.current());
      const stops = [
        armedWhileHeld(start, recents.arm),
        ownTabWhileHeld(start, ownTab),
        appMenu.follow(start),
      ];
      return () => {
        for (const stop of stops) stop();
      };
    },
    stop() {
      for (const stop of stops) stop();
    },
  };
}
