// A Home row of invented games for a development build, as many as its flag says: each a copy of
// one of the library's own games under another id and name, so the cards draw real art and the
// row can be far longer than any shelf of the user's.
import type { LibraryApp, LibraryList, LibraryPort } from "@deck-shelves/core";

/** The id of the collection that lists the invented games, and of the shelf that shows it. */
export const LONG_ROW = "qa-long-row";

// Past every id the store has given, and under the ones shortcuts take.
const FIRST_ID = 1_900_000_000;
const FEWEST = 10;
const MOST = 5_000;
const USUAL = 50;

/** How many games the flag asks for, from ten to five thousand; fifty for any other value. */
export function longRowCount(value: string | undefined): number {
  const asked = Math.floor(Number(value));
  return asked >= FEWEST && asked <= MOST ? asked : USUAL;
}

const isModel = (app: LibraryApp) => !app.hidden && (app.kind ?? "game") === "game";

const copyOf = (model: LibraryApp, place: number): LibraryApp => ({
  ...model,
  appId: FIRST_ID + place,
  name: `Long row game ${String(place + 1).padStart(4, "0")}`,
  sortAs: undefined,
});

// A library with no game to copy has no invented game either.
const copies = (models: readonly LibraryApp[], count: number): LibraryApp[] =>
  models.length === 0
    ? []
    : Array.from({ length: count }, (_, place) => copyOf(models[place % models.length] as LibraryApp, place));

// The members that take an app's id: an invented game answers as the game it copies.
const BY_APP = ["art", "descriptions", "quickAction", "openApp", "friendsIn"] as const;

type ByApp = (appId: number, ...rest: unknown[]) => unknown;

/** The library with the invented games after its own, and a collection that lists them. */
export function longRowLibrary(port: LibraryPort, count: number): LibraryPort {
  // The same lists back while the library has not changed, as screens compare lists by identity.
  let listed: readonly LibraryApp[] | undefined;
  let models: readonly LibraryApp[] = [];
  let invented: readonly LibraryApp[] = [];
  let shown: readonly LibraryApp[] = [];
  let had: readonly LibraryList[] | undefined;
  let lists: readonly LibraryList[] = [];
  const read = () => {
    const now = port.apps();
    if (now === listed) return;
    listed = now;
    models = now.filter(isModel);
    invented = copies(models, count);
    shown = [...now, ...invented];
    had = undefined;
  };
  const apps = () => {
    read();
    return shown;
  };
  const collections = () => {
    read();
    const own = port.collections();
    if (own === had) return lists;
    had = own;
    lists = [...own, { id: LONG_ROW, name: "Long row", appIds: invented.map((app) => app.appId) }];
    return lists;
  };
  const copied = (appId: number) => models[(appId - FIRST_ID) % models.length]?.appId ?? appId;
  const real = (appId: number) => (appId >= FIRST_ID && appId < FIRST_ID + count ? copied(appId) : appId);
  const asCopied = (name: string): [string, ByApp][] => {
    const member: unknown = Reflect.get(port, name);
    if (typeof member !== "function") return [];
    return [[name, (appId, ...rest) => Reflect.apply(member, port, [real(appId), ...rest])]];
  };
  const own: Readonly<Record<string | symbol, unknown>> = {
    apps,
    collections,
    ...Object.fromEntries(BY_APP.flatMap(asCopied)),
  };
  const get = (target: LibraryPort, key: string | symbol) => (key in own ? own[key] : Reflect.get(target, key));
  return new Proxy(port, { get });
}
