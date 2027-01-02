// The 3.4 line's reference world, held by a stand-in client and read through the library binding:
// the core must see in it what it sees in the reference format itself.
import { type LibraryPort, parseSettings } from "@deck-shelves/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientOf } from "../../client/client";
import { libraryPort } from "../../ports/library";
import { fakeBackend, fakeClient } from "./fake-client";
import { quietLog } from "./fake-loader";
import {
  backendHolding,
  clientHolding,
  coreOver,
  fixture,
  referenceLibrary,
  SEEN_AGO_MS,
  STREAMED,
  steppedEnvironment,
  studios,
  tagNames,
  type World,
  type WorldApp,
  world,
} from "./reference";

type Doc = Record<string, unknown>;

interface SourceCase {
  id: string;
  source: Doc;
  limit?: number;
  sort?: unknown;
  reverse?: unknown;
  options?: { hiddenAppIds?: number[]; dedupeByName?: boolean };
  shelfId?: string;
  battery?: { level: number; state: string };
  shelf?: Doc;
}

type Said = readonly [state: string, value: unknown];

const UNKNOWN: Said = ["unknown", null];
const known = (value: unknown): Said => ["known", value];
// A shortcut the format flags as played from the cloud.
const streamed = (app: WorldApp, from: World) => from.streamed.includes(app.appId);

/** When the binding read the friends, and when the stand-in client says one stopped a game. */
interface Times {
  readonly read: number;
  readonly seen: number;
}

// Where the binding says otherwise than the reference format: what it says, and why. An app the
// difference does not reach gets no answer here.
const OURS: Readonly<
  Record<string, (app: WorldApp, from: World, at: Times) => Said | undefined>
> = {
  // The client keeps no time an app was added, only its purchase, which the field takes first:
  // an app with a time added and no purchase is the one that differs.
  "game.added": (app) => (app.purchasedAt ? known(Date.parse(app.purchasedAt)) : UNKNOWN),
  // The format names no owner; every app the client lists is the account's.
  "game.owned": () => known(true),
  "game.updateScheduled": (app) => (app.updatePending ? known(false) : undefined),
  // The format flags the shortcuts played from the cloud. The client holds them in a collection a
  // launcher plugin keeps for that store, which lists them and names their launcher.
  "game.launcher": (app, from) => (streamed(app, from) ? known("microsoft") : undefined),
  "game.collections": (app, from) => (streamed(app, from) ? known([STREAMED]) : undefined),
  // The format lists one game as played now and not lately; a friend in a game has played it.
  "game.friendsPlayedRecently": (app, from) =>
    known(
      from.friends.playedRecently.includes(app.appId) ||
        String(app.appId) in from.friends.playingNow,
    ),
  // The format keeps no times. The binding gives a game played now the time it read the friends,
  // and a game played lately the time the client keeps of the stop.
  "game.friendsLastPlayed": (app, from, at) => {
    if (String(app.appId) in from.friends.playingNow) return known(at.read);
    return from.friends.playedRecently.includes(app.appId) ? known(at.seen) : undefined;
  },
};

// The cases that read one of those, or the reference world's tab store, which this client has no
// counterpart of. Every other case resolves alike.
const WITHOUT: Readonly<Record<string, readonly string[]>> = {
  "a tab store": ["tab-store", "tab-store-by-name"],
  "a time added": [
    "sort added",
    "sort added-reversed",
    "sort newest_purchased",
    "sort newest_purchased-reversed",
  ],
  "a game played now and not lately": ["filter friends-played-recently"],
};

async function bound(from: World): Promise<LibraryPort> {
  const fake = fakeClient(clientHolding(from));
  for (const [appId, details] of studios(from)) fake.details.set(appId, details);
  for (const [tag, name] of tagNames(from)) fake.tagNames.set(tag, name);
  const { port } = libraryPort(
    {
      client: clientOf(fake.scope),
      navigation: { open() {} },
      desktop: false,
      call: fakeBackend(backendHolding(from)).call,
      account: () => undefined,
    },
    quietLog,
  );
  // The first listing asks the backend; its answers come with the next change notice.
  port.apps();
  await vi.advanceTimersByTimeAsync(5_000);
  return port;
}

async function officialFields(library: LibraryPort, from: World) {
  const { environment, settled } = steppedEnvironment();
  const core = coreOver(library, from, environment);
  const fields = [...core.broker.fields()]
    .filter(([, field]) => field.descriptor.scope === "game")
    .map(([id]) => id);
  const entities = from.apps.map((app) => String(app.appId));
  const { cells } = await settled(core.broker.snapshot({ scope: "game", entities, fields }));
  await core.teardown();
  const said: Record<string, string> = {};
  for (const [field, row] of cells)
    for (const [app, cell] of row) said[`${field} of ${app}`] = JSON.stringify([cell.state, cell.value]);
  return said;
}

function stored(c: SourceCase): { shelf: Doc; smart: boolean } {
  const smart = c.source.type === "smart";
  const { type: _type, ...recipe } = c.source;
  const common = { id: c.shelfId ?? "case", title: "Case", limit: c.limit, sort: c.sort, sortReverse: c.reverse };
  const shelf = smart
    ? { ...common, ...recipe }
    : {
        ...common,
        hiddenAppIds: c.options?.hiddenAppIds,
        dedupeByExactName: c.options?.dedupeByName,
        source: c.source,
        ...c.shelf,
      };
  const list = smart ? "smartShelves" : "shelves";
  const document = parseSettings({ schemaVersion: 2, [list]: [shelf] }).document as Doc;
  return { shelf: (document[list] as Doc[])[0] as Doc, smart };
}

const sourceCases = () => fixture<{ cases: SourceCase[] }>("inputs/sources.json").cases;

// A filter group as the filter of a shelf that takes every game it keeps.
const filterCases = (): SourceCase[] =>
  fixture<{ cases: { id: string; group: Doc }[] }>("inputs/filters.json").cases.map((c) => ({
    id: `filter ${c.id}`,
    source: { type: "filter", filter: { filterGroup: c.group } },
    limit: 100,
  }));

// A sort key as the sort of a shelf on the whole library.
const sortCases = (): SourceCase[] =>
  fixture<{ cases: { id: string; sort: unknown; reverse?: unknown }[] }>(
    "inputs/sorts.json",
  ).cases.map((c) => ({
    id: `sort ${c.id}`,
    source: { type: "tab", tab: "all" },
    sort: c.sort,
    reverse: c.reverse,
    limit: 100,
  }));

const readingsOf = (c: SourceCase) =>
  c.battery
    ? { batteryLevel: c.battery.level * 100, charging: c.battery.state !== "discharging" }
    : {};

/** One activation of the core over a library, resolving the cases given one after the other. */
async function resolved(library: LibraryPort, from: World, cases: readonly SourceCase[]) {
  const { environment, settled } = steppedEnvironment(readingsOf(cases[0] as SourceCase));
  const core = coreOver(library, from, environment);
  const answers: string[] = [];
  for (const c of cases) {
    const { shelf, smart } = stored(c);
    const result = await settled(
      smart ? core.shelves.resolveSmartShelf(shelf) : core.shelves.resolveShelf(shelf),
    );
    answers.push(JSON.stringify([result.state, result.ids]));
  }
  await core.teardown();
  return answers;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("the library over the reference world", () => {
  it("lists the reference collections, each with the same apps", async () => {
    const from = world();
    const library = await bound(from);
    const beside = ["local-install", STREAMED];
    expect(library.collections().filter((c) => !beside.includes(c.id))).toEqual(
      from.collections.map((c) => ({ ...c, dynamic: false })),
    );
  });

  it("says of every app what the reference format says, official field by official field", async () => {
    const from = world();
    const seen = Date.now() - SEEN_AGO_MS;
    const library = await bound(from);
    const at = { read: Date.now(), seen };
    const ours = await officialFields(library, from);
    const theirs = await officialFields(referenceLibrary(from), from);
    const apps = new Map(from.apps.map((app) => [String(app.appId), app]));
    // What the binding is to say in a cell: its own answer where one is set down above.
    const due = (cell: string) => {
      const [field, , app] = cell.split(" ") as [string, string, string];
      const own = OURS[field]?.(apps.get(app) as WorldApp, from, at);
      return own ? JSON.stringify(own) : theirs[cell];
    };
    const differing = Object.keys(theirs).filter((cell) => ours[cell] !== due(cell));
    expect(differing.map((cell) => `${cell}: ${ours[cell]} for ${due(cell)}`)).toEqual([]);
    expect(Object.keys(ours).sort()).toEqual(Object.keys(theirs).sort());
  });

  it("resolves the reference shelves to the same games as the reference format does", async () => {
    const from = world();
    const library = await bound(from);
    const reference = referenceLibrary(from);
    const all = [...sourceCases(), ...filterCases(), ...sortCases()];
    // The cases on a battery reading each get an activation that reads it.
    const groups = [all.filter((c) => !c.battery), ...all.filter((c) => c.battery).map((c) => [c])];
    const differing: string[] = [];
    for (const cases of groups) {
      const ours = await resolved(library, from, cases);
      const theirs = await resolved(reference, from, cases);
      differing.push(...cases.filter((_, at) => ours[at] !== theirs[at]).map((c) => c.id));
    }
    expect(differing.sort()).toEqual(Object.values(WITHOUT).flat().sort());
  }, 60_000);
});
