import type { StoreLanguageTable } from "@open-gaming-tools/steam";
import { describe, expect, it, vi } from "vitest";
import { appLanguages } from "../../ports/library/languages";

type Readers = Parameters<typeof appLanguages>[0];
type Told = (appIds: readonly number[]) => void;

const table = (languages: readonly string[] = []): StoreLanguageTable => ({
  at: 1_000,
  complete: languages.length > 0,
  interface: languages,
  audio: [],
  subtitles: [],
});

// Stand-ins for the two readers: what the client holds of each app, and a store whose answers
// come when the test tells them.
function readers(offered: { lookup?: boolean; request?: boolean } = { lookup: true }) {
  const held: Record<number, readonly string[]> = {};
  const tables = new Map<number, StoreLanguageTable>();
  const listening = new Set<Told>();
  const asks: { appIds: readonly number[]; signal?: AbortSignal; olderThan?: number }[] = [];
  let end = () => {};
  const given = {
    languages: {
      languages: (appId: number) => held[appId],
      report: () => ({ store: true, lookup: offered.lookup === true }),
    },
    storeLanguages: {
      languages: (appId: number) => tables.get(appId),
      subscribe(listener: Told) {
        listening.add(listener);
        return () => listening.delete(listener);
      },
      requestOverNetwork(appIds: readonly number[], options = {}) {
        asks.push({ appIds, ...options });
        return new Promise<void>((resolve) => {
          end = resolve;
        });
      },
      report: () => ({ request: offered.request === true, known: tables.size, asking: 0 }),
    },
  };
  return {
    given: given as unknown as Readers,
    offered,
    held,
    asks,
    listening,
    /** The store answers for these apps, and tells everyone listening. */
    answer(answers: Readonly<Record<number, StoreLanguageTable>>) {
      for (const [appId, lists] of Object.entries(answers)) tables.set(Number(appId), lists);
      for (const tell of [...listening]) tell(Object.keys(answers).map(Number));
    },
    end: () => end(),
  };
}

describe("the languages of the library's games", () => {
  it("are what the client holds of an app, and none where it holds nothing", () => {
    const client = readers();
    client.held[10] = ["en", "pt-BR"];
    const languages = appLanguages(client.given)();
    expect(languages?.of(10)).toEqual(["en", "pt-BR"]);
    expect(languages?.of(11)).toBeUndefined();
  });

  it("come from the store for the apps asked about, each answer as it arrives", async () => {
    const client = readers();
    const arrived = vi.fn();
    const asked = appLanguages(client.given)()?.lists([10, 11, 12], { arrived });
    client.answer({ 10: table(["en"]), 99: table(["ja"]) });
    client.answer({ 99: table(["ja"]) });
    // A game the store lists nothing for arrives too, with empty lists.
    client.answer({ 11: table() });
    client.end();
    await asked;
    expect(arrived.mock.calls.map(([lists]) => [...lists])).toEqual([
      [[10, table(["en"])]],
      [[11, table()]],
    ]);
  });

  it("ask the store anew for every app named, until the signal given ends", async () => {
    vi.useFakeTimers({ now: 5_000 });
    const client = readers();
    const { signal } = new AbortController();
    const asked = appLanguages(client.given)()?.lists([10, 11], { arrived: () => {}, signal });
    expect(client.asks).toEqual([{ appIds: [10, 11], signal, olderThan: 5_000 }]);
    client.end();
    await asked;
    vi.useRealTimers();
  });

  it("leave the store's reader once the ask has ended", async () => {
    const client = readers();
    const arrived = vi.fn();
    const asked = appLanguages(client.given)()?.lists([10], { arrived });
    expect(client.listening.size).toBe(1);
    client.end();
    await asked;
    expect(client.listening.size).toBe(0);
    client.answer({ 10: table(["en"]) });
    expect(arrived).not.toHaveBeenCalled();
  });

  it("are given once the client offers either reading, without a new start", () => {
    const client = readers({});
    const languages = appLanguages(client.given);
    expect(languages()).toBeUndefined();
    client.offered.request = true;
    expect(languages()).toBeDefined();
    client.offered.request = false;
    client.offered.lookup = true;
    expect(languages()).toBeDefined();
  });
});
