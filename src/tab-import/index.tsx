// The tab import through the public API of the started core, while the loader lists the tab
// plugin: an import type in the shelf list, whose importer gives the live file for the core to
// preview through the handler, and that import handler for a copy of the file the user picks.
import type { BackendPort, Logger } from "@deck-shelves/core";
import type { CoreStart } from "@deck-shelves/core/integrations";
import type { Translate } from "@deck-shelves/core/presentation";
import { createElement } from "react";
import { eachLanguage } from "../places/texts";
import { memberOf } from "../ports/shape";
import { type Entry, entryFor, type ReadFile, readTabFile } from "./file";
import { planOf } from "./shelves";
import { snapshotOf } from "./snapshot";

/** The id the import type and the handler share; the core names it by `integration_<id>`. */
export const IMPORT_ID = "tabmaster";
const API_RANGE = ">=5.0.0-0 <6.0.0";

export interface TabImportReach {
  readonly version: string;
  readonly call: BackendPort["call"] | undefined;
  /** The signed-in account's SteamID64. */
  readonly account: () => string | undefined;
  readonly collections: () => readonly { readonly id: string; readonly name: string }[];
  readonly now: () => number;
  readonly random: () => number;
  readonly texts: () => Translate;
  /** Whether the loader lists the tab plugin now. */
  readonly listed: () => boolean;
  readonly subscribeShown: ((listener: (shown: boolean) => void) => () => void) | undefined;
  readonly log: Logger;
}

type Doc = Readonly<Record<string, unknown>>;

/** The live file's text, else the newest backup's, through the backend; none without either. */
async function liveFile(o: TabImportReach): Promise<string | undefined> {
  const answer = await o.call?.("read_tab_settings").catch(() => undefined);
  const text = memberOf(answer, "text");
  return memberOf(answer, "ok") === true && typeof text === "string" ? text : undefined;
}

const rows = (doc: Doc | undefined, list: string): Doc[] => {
  const value = doc?.[list];
  return Array.isArray(value) ? value : [];
};

const shelvesOf = (doc: Doc | undefined) => [...rows(doc, "shelves"), ...rows(doc, "smartShelves")];

function planFor(o: TabImportReach, start: CoreStart, file: ReadFile) {
  const doc = start.features?.store.current();
  const taken = new Set(shelvesOf(doc).map((s) => String(s.id)));
  const world = { now: o.now(), collections: o.collections(), random: o.random, taken };
  return (entry: Entry) => planOf(entry, file, world);
}

/** The handler's import: a file's text as the snapshot of its shelves, with their notes in the
 *  user's language, for the core to preview and add. */
function handled(o: TabImportReach, start: CoreStart, raw: string): string {
  const file = readTabFile(raw);
  if (file.kind === "refused")
    throw new Error(`not a settings file of the tab plugin (${file.reason})`);
  const choice = entryFor(file, o.account());
  if (!("entry" in choice)) throw new Error("the file has no tabs for this account");
  return JSON.stringify(snapshotOf(planFor(o, start, file)(choice.entry), o.texts()));
}

type Global = NonNullable<CoreStart["activation"]>["runtime"]["global"];
type Api = Parameters<Parameters<Global["register"]>[0]["onMount"]>[0];

// The core names the type and the handler by this text when it draws, in the user's language then;
// the names given below only stand in without it.
const NAME_KEY = `integration_${IMPORT_ID}`;

function mounted(o: TabImportReach, start: CoreStart, api: Api): void {
  const displayName = o.texts()("import_from_tabmaster");
  eachLanguage(NAME_KEY, (language, text) => api.registerTranslations(language, { [NAME_KEY]: text }));
  api.registerImportType({
    id: IMPORT_ID,
    displayName,
    target: "shelves",
    icon: createElement(TabsIcon),
    importer: () => liveFile(o),
  });
  api.registerImportHandler({
    id: IMPORT_ID,
    displayName,
    fileExtension: "json",
    import: (raw) => handled(o, start, raw),
  });
}

function registered(o: TabImportReach, start: CoreStart): () => void {
  const global = start.activation?.runtime.global;
  if (!global) return () => {};
  return global.register({
    name: "Deck Shelves tab import",
    version: o.version,
    apiRange: API_RANGE,
    onMount: (api) => mounted(o, start, api),
  });
}

// The tab row over a frame, the plugin's own mark for the tab import.
function TabsIcon() {
  return (
    <svg
      width={18}
      height={18}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.1}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x={2} y={8} width={20} height={13} rx={2} />
      <path d="M2 12h20" />
      <rect x={6} y={5} width={6} height={3} rx={1} />
    </svg>
  );
}

// Registered while listed, released once a later reading finds the plugin gone.
function whileListed(o: TabImportReach, start: CoreStart) {
  let release: (() => void) | undefined;
  const stop = () => {
    release?.();
    release = undefined;
  };
  return {
    check(): void {
      if (o.listed()) release ??= registered(o, start);
      else stop();
    },
    stop,
  };
}

/** Registers the import while the loader lists the tab plugin, read at the start and at each
 *  showing of the panel; the answer releases it. */
export function tabImport(o: TabImportReach) {
  return {
    follow(start: CoreStart): () => void {
      const listing = whileListed(o, start);
      listing.check();
      const unshown = o.subscribeShown?.((shown) => shown && listing.check());
      return () => {
        unshown?.();
        listing.stop();
      };
    },
  };
}
