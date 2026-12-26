// The plugin's reads of the loader's UI library in a development build on `DS_QA_LIBRARY_ACCESS`:
// each one counted, by capability and by member, and refused where the flag says so. The library
// stays as it is on its global, and a member that is read comes out as the library holds it.
import { name as plugin, version } from "../../package.json";
import { isObject } from "../ports/shape";
import { QA_FLAGS, type QaFlags } from "./flags";
import { qaRead } from "./reads";

const FLAG = "DS_QA_LIBRARY_ACCESS";
/** The name of the error a refused read throws. */
export const DENIED = "LibraryAccessDenied";
const EVERY = "*";
// The read of the library off its global counts under this name, as a member of `global`.
const GLOBALS = "(globals)";

// The library's members by what the plugin takes them for. One that is not here counts as `other`.
const CAPABILITIES: Readonly<Record<string, readonly string[]>> = {
  focus: ["Focusable", "GamepadButton"],
  controls: ["DialogButton", "ToggleField", "SliderField", "TextField"],
  "pending-controls": ["Field", "DropdownItem", "PanelSection"],
  "menus-modals": ["Menu", "MenuItem", "MenuGroup", "MenuSeparator", "showContextMenu", "showModal"],
  navigation: ["Navigation"],
  "game-menu": ["findModule", "findVar", "fakeRenderComponent"],
  "classes-theme": ["findClassModule", "gamepadDialogClasses", "focusRingClasses"],
  "react-dom": ["findModuleByExport"],
  recents: ["afterPatch"],
  notifications: ["toaster"],
  "file-picker": ["openFilePicker", "filePicker"],
  routes: ["routerHook"],
  global: [GLOBALS],
  other: [],
};

type Tally = { count: number; denied: number; members: Record<string, number> };

/** What the build's reading answers: the reads since this copy of the plugin loaded. */
export type LibraryAccess = Readonly<{
  detector: 1;
  plugin: string;
  version: string;
  mode: "count" | "deny";
  /** The capabilities refused: `*` for every one, none when the build only counts. */
  denies: readonly string[];
  since: number;
  lib_access_count: number;
  lib_denied_count: number;
  capabilities: Readonly<Record<string, Readonly<Tally>>>;
}>;

type Count = {
  readonly denies: readonly string[];
  readonly since: number;
  readonly tallies: Record<string, Tally>;
  readonly said: Set<string>;
  readonly behind: WeakMap<object, object>;
};

const ids = () => Object.keys(CAPABILITIES);

const isCapability = (id: string) => ids().includes(id);

const capabilityOf = (member: string) =>
  ids().find((id) => CAPABILITIES[id]?.includes(member)) ?? "other";

// A value the flag does not take stops the plugin's start, with what it takes.
function deniedBy(value: string): readonly string[] {
  if (value === "count") return [];
  if (value === "deny") return [EVERY];
  const listed = value.startsWith("deny:") ? value.slice(5).split(",") : [];
  if (listed.length > 0 && listed.every(isCapability)) return listed;
  throw new Error(`${FLAG} takes count, deny or deny:<${ids().join("|")}>[,...], not "${value}"`);
}

const refuses = (count: Count, capability: string) =>
  count.denies.includes(EVERY) || count.denies.includes(capability);

// Said on the console once for each member; the count keeps every one.
function refusal(count: Count, capability: string, member: string): Error {
  const error = new Error(`Deck Shelves: the loader's UI library is not read here (${capability}: ${member})`);
  error.name = DENIED;
  if (!count.said.has(member)) console.error(error.message);
  count.said.add(member);
  return error;
}

function counted(count: Count, capability: string, member: string): void {
  const tally = count.tallies[capability] ?? { count: 0, denied: 0, members: {} };
  const refused = refuses(count, capability);
  count.tallies[capability] = tally;
  tally.count += 1;
  tally.denied += Number(refused);
  tally.members[member] = (tally.members[member] ?? 0) + 1;
  if (refused) throw refusal(count, capability, member);
}

// The same object for the same library, as the library itself is the same at each read.
function behind(count: Count, library: object): object {
  const made =
    count.behind.get(library) ??
    new Proxy(library, {
      get(target, member) {
        if (typeof member === "string") counted(count, capabilityOf(member), member);
        return Reflect.get(target, member);
      },
    });
  count.behind.set(library, made);
  return made;
}

function lent(count: Count, library: unknown): unknown {
  counted(count, "global", GLOBALS);
  return isObject(library) ? behind(count, library) : library;
}

const total = (count: Count, of: "count" | "denied") =>
  Object.values(count.tallies).reduce((sum, tally) => sum + tally[of], 0);

const readingOf = (count: Count): LibraryAccess => ({
  detector: 1,
  plugin,
  version,
  mode: count.denies.length > 0 ? "deny" : "count",
  denies: [...count.denies],
  since: count.since,
  lib_access_count: total(count, "count"),
  lib_denied_count: total(count, "denied"),
  capabilities: structuredClone(count.tallies),
});

/** The count of one loaded copy of the plugin under a value of the flag: `lent` gives the library
 *  as that value has it read, `reading` what was read so far. */
export function libraryAccess(value: string, now: () => number = Date.now) {
  const count: Count = {
    denies: deniedBy(value),
    since: now(),
    tallies: {},
    said: new Set(),
    behind: new WeakMap(),
  };
  return {
    lent: (library: unknown) => lent(count, library),
    reading: () => readingOf(count),
  };
}

let own: ReturnType<typeof libraryAccess> | undefined;

// The reading goes on the page before the first read is judged, so a start that a refusal stops
// still leaves its count there.
function started(value: string, scope: object) {
  const access = libraryAccess(value);
  qaRead(scope, "libraryAccess", access.reading);
  return access;
}

/** The library as this build reads it: as it is without the flag, behind the count with it. */
export function accessed(
  library: unknown,
  scope: object = globalThis,
  flags: QaFlags = QA_FLAGS,
): unknown {
  const value = flags.LIBRARY_ACCESS;
  if (value === undefined) return library;
  own ??= started(value, scope);
  return own.lent(library);
}
