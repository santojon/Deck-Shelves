// What the library says of the shortcuts right after it came.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SHORTCUT } from "../../ports/library/app";
import { settling } from "../../ports/library/settling";
import { game, library } from "./bound-library";

const HERE = [20, 21];
const ELSEWHERE = [30, 31, 32];

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const shortcut = (appid: number, installed: boolean) => {
  const copy = { clientid: "0", installed, display_status: installed ? 11 : 9 };
  return game({ appid, app_type: SHORTCUT, installed: true, per_client_data: [copy] });
};

/** A library whose client lists these shortcuts as installed. */
function opened(installed: readonly number[], not: readonly number[] = []) {
  const own = game({ per_client_data: [{ clientid: "0", installed: true }] });
  const shortcuts = [...installed, ...not].map((id) => shortcut(id, installed.includes(id)));
  const made = library({ apps: [own, ...shortcuts] });
  const told = vi.fn();
  made.port.subscribe(told);
  const turns = (ids: readonly number[], here: boolean) => {
    for (const id of ids) made.fake.apps.set(id, shortcut(id, here));
  };
  const says = (ids: readonly number[], here: boolean) => {
    turns(ids, here);
    made.fake.send("overviews");
  };
  const state = (app: { installed?: boolean }) => app.installed;
  const listed = () => made.port.apps().filter(state).map((app) => app.appId);
  const unknown = () => made.port.apps().filter((app) => state(app) === undefined).length;
  return { ...made, told, turns, says, listed, unknown };
}

describe("the shortcuts installed on this device", () => {
  it.each([
    [500, 2000],
    [2700, 4000],
  ])("put right after %i ms are known by %i ms, never wrong before", (right, known) => {
    const at = opened([...HERE, ...ELSEWHERE]);
    vi.advanceTimersByTime(right);
    expect([at.listed(), at.unknown()]).toEqual([[10], 5]);
    at.says(ELSEWHERE, false);
    vi.advanceTimersByTime(known - right - 1);
    expect([at.listed(), at.unknown()]).toEqual([[10], 5]);
    expect(at.told).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect([at.listed(), at.unknown()]).toEqual([[10, ...HERE], 0]);
    vi.advanceTimersByTime(60_000);
    expect(at.told.mock.calls).toEqual([[{}]]);
  });

  it("put right only later are told within half a second", () => {
    const at = opened([...HERE, ...ELSEWHERE]);
    vi.advanceTimersByTime(4000);
    expect(at.listed()).toEqual([10, ...HERE, ...ELSEWHERE]);
    vi.advanceTimersByTime(2000);
    at.says(ELSEWHERE, false);
    vi.advanceTimersByTime(500);
    expect(at.listed()).toEqual([10, ...HERE]);
    vi.advanceTimersByTime(60_000);
    expect(at.told).toHaveBeenCalledTimes(2);
  });

  it("put right in two goes are told once, with both", () => {
    const at = opened([...HERE, ...ELSEWHERE]);
    vi.advanceTimersByTime(500);
    at.says([30], false);
    vi.advanceTimersByTime(900);
    at.says([31, 32], false);
    vi.advanceTimersByTime(600);
    expect(at.told).not.toHaveBeenCalled();
    vi.advanceTimersByTime(500);
    expect([at.listed(), at.told.mock.calls]).toEqual([[10, ...HERE], [[{}]]]);
  });

  it("are all of them after four seconds at most", () => {
    const at = opened(HERE);
    vi.advanceTimersByTime(3999);
    expect(at.unknown()).toBe(2);
    vi.advanceTimersByTime(1);
    expect(at.listed()).toEqual([10, ...HERE]);
    expect(at.told).toHaveBeenCalledTimes(1);
  });

  it("count after four seconds though they never stop changing", () => {
    const at = opened([...HERE, ...ELSEWHERE]);
    for (let turn = 1; turn <= 7; turn += 1) {
      vi.advanceTimersByTime(500);
      at.turns([30], turn % 2 === 0);
    }
    vi.advanceTimersByTime(499);
    expect([at.listed(), at.unknown()]).toEqual([[10], 5]);
    vi.advanceTimersByTime(1);
    expect([at.listed(), at.unknown()]).toEqual([[10, ...HERE, 31, 32], 0]);
  });

  it("are none, with nothing told, in a library of other devices' shortcuts alone", () => {
    const there = [{ clientid: "42", installed: true, display_status: 11 }];
    const more = { app_type: SHORTCUT, installed: true };
    const { port } = library({
      apps: [
        game({ ...more, appid: 30, per_client_data: there }),
        game({ ...more, appid: 31, per_client_data: [], remote_per_client_data: there }),
      ],
    });
    const told = vi.fn();
    port.subscribe(told);
    const states = () => port.apps().map((app) => app.installed);
    expect(states()).toEqual([false, false]);
    vi.advanceTimersByTime(60_000);
    expect([states(), told.mock.calls]).toEqual([[false, false], []]);
  });

  it("are none after a second where the client says so from the start", () => {
    const at = opened([], ELSEWHERE);
    vi.advanceTimersByTime(1000);
    expect([at.listed(), at.unknown()]).toEqual([[10], 0]);
  });

  it("have no status while it is not known that they are installed", () => {
    const at = opened(HERE);
    const statuses = () => at.port.apps().map((app) => app.displayStatus);
    expect(statuses()).toEqual([undefined, undefined, undefined]);
    vi.advanceTimersByTime(4000);
    expect(statuses()).toEqual([undefined, 11, 11]);
  });

  it.each([2200, 2700])("put right in part again at %i ms are told in half a second", (again) => {
    const at = opened([...HERE, ...ELSEWHERE]);
    vi.advanceTimersByTime(500);
    at.turns([30], false);
    vi.advanceTimersByTime(1500);
    expect(at.listed()).toEqual([10, ...HERE, 31, 32]);
    vi.advanceTimersByTime(again - 2000);
    at.turns([31, 32], false);
    vi.advanceTimersByTime(500);
    expect(at.listed()).toEqual([10, ...HERE]);
    vi.advanceTimersByTime(60_000);
    expect(at.told.mock.calls).toEqual([[{}], [{}]]);
  });

  it("put right after one was told apart from the start are told too", () => {
    const at = opened([...HERE, 31, 32], [30]);
    vi.advanceTimersByTime(2700);
    at.turns([31, 32], false);
    vi.advanceTimersByTime(300);
    expect(at.listed()).toEqual([10, ...HERE]);
    expect(at.told.mock.calls).toEqual([[{}], [{}]]);
  });

  it.each([3000, 6000])("that come %i ms after the games settle from then on", (after) => {
    const at = opened([]);
    vi.advanceTimersByTime(after);
    at.says([...HERE, ...ELSEWHERE], true);
    vi.advanceTimersByTime(2000);
    expect([at.listed(), at.unknown()]).toEqual([[10], 5]);
    at.turns(ELSEWHERE, false);
    vi.advanceTimersByTime(1499);
    expect([at.listed(), at.unknown()]).toEqual([[10], 5]);
    vi.advanceTimersByTime(1);
    expect([at.listed(), at.unknown()]).toEqual([[10, ...HERE], 0]);
  });

  it("that come after the games and are all installed count four seconds later", () => {
    const at = opened([]);
    vi.advanceTimersByTime(8900);
    at.says(HERE, true);
    vi.advanceTimersByTime(4099);
    expect(at.unknown()).toBe(2);
    vi.advanceTimersByTime(1);
    expect([at.listed(), at.unknown()]).toEqual([[10, ...HERE], 0]);
  });

  it("are known at once in a library that had none for long", () => {
    const at = opened([]);
    vi.advanceTimersByTime(10_000);
    expect(at.told).not.toHaveBeenCalled();
    at.says([20], true);
    expect(at.listed()).toEqual([10, 20]);
    expect(at.told).toHaveBeenCalledTimes(1);
  });

  it("are told by this device's copy, wherever the client lists it", () => {
    const at = opened(HERE);
    const copies = (installed: boolean) => [
      { clientid: "42", installed: !installed, display_status: 11 },
      { clientid: "0", installed },
    ];
    const more = { app_type: SHORTCUT, installed: true };
    at.fake.apps.set(30, game({ ...more, appid: 30, per_client_data: copies(false) }));
    at.fake.apps.set(31, game({ ...more, appid: 31, per_client_data: copies(true) }));
    vi.advanceTimersByTime(1500);
    expect(at.listed()).toEqual([10, ...HERE, 31]);
  });

  it("do not count the ones only another device has, known not to be here from the start", () => {
    const there = [{ clientid: "42", installed: true, display_status: 11 }];
    const at = opened(HERE);
    const more = { app_type: SHORTCUT, installed: true };
    at.fake.apps.set(30, game({ ...more, appid: 30, per_client_data: there }));
    at.fake.apps.set(31, game({ ...more, appid: 31, remote_per_client_data: there }));
    const states = () => at.port.apps().map((app) => app.installed);
    expect(states()).toEqual([true, undefined, undefined, false, false]);
    vi.advanceTimersByTime(3999);
    expect(states()).toEqual([true, undefined, undefined, false, false]);
    vi.advanceTimersByTime(1);
    expect(states()).toEqual([true, true, true, false, false]);
  });

  it("are not known either when the library comes late", () => {
    const { port, fake } = library({ apps: [] });
    vi.advanceTimersByTime(1000);
    for (const id of HERE) fake.apps.set(id, shortcut(id, true));
    fake.send("overviews");
    const states = () => port.apps().map((app) => app.installed);
    expect(states()).toEqual([undefined, undefined]);
    vi.advanceTimersByTime(3999);
    expect(states()).toEqual([undefined, undefined]);
    vi.advanceTimersByTime(1);
    expect(states()).toEqual([true, true]);
  });

  it.each([
    ["some installed", HERE, ELSEWHERE],
    ["all installed", HERE, []],
    ["none", [], []],
  ])("are not read again after ten seconds, with %s", (_which, here, not) => {
    const { fake } = opened(here, not);
    vi.advanceTimersByTime(10_000);
    const read = vi.spyOn(fake.scope.appStore.m_mapApps, "values");
    vi.advanceTimersByTime(60_000);
    expect(read).not.toHaveBeenCalled();
  });

  it("are not told where only other devices have any", () => {
    const at = opened([]);
    const there = [{ clientid: "42", installed: true }];
    at.fake.apps.set(30, game({ appid: 30, app_type: SHORTCUT, per_client_data: there }));
    vi.advanceTimersByTime(60_000);
    expect(at.told).not.toHaveBeenCalled();
  });

  it.each([
    ["the same", [true, true]],
    ["other", [true, true, true]],
  ])("settle again from the start for another account, with %s shortcuts", (_which, others) => {
    let said = [true, true];
    const told = vi.fn();
    const reader = vi.fn(() => () => said);
    const shortcuts = settling(reader, told);
    shortcuts.start();
    vi.advanceTimersByTime(4000);
    expect(shortcuts.known()).toBe(true);
    said = others;
    shortcuts.start();
    expect([shortcuts.known(), vi.getTimerCount()]).toEqual([false, 1]);
    vi.advanceTimersByTime(3999);
    expect([shortcuts.known(), told.mock.calls.length]).toEqual([false, 1]);
    vi.advanceTimersByTime(1);
    expect([shortcuts.known(), told.mock.calls.length]).toEqual([true, 2]);
    vi.advanceTimersByTime(6000);
    expect([reader.mock.calls.length, vi.getTimerCount()]).toEqual([2, 0]);
  });

  it("change at once when one is added, removed or played later", () => {
    const at = opened(HERE, ELSEWHERE);
    vi.advanceTimersByTime(60_000);
    at.says([30], true);
    expect(at.listed()).toEqual([10, ...HERE, 30]);
    vi.advanceTimersByTime(5000);
    at.says([20], false);
    expect(at.listed()).toEqual([10, 21, 30]);
    vi.advanceTimersByTime(5000);
    at.fake.apps.set(40, { ...shortcut(40, true), rt_last_time_played: 1_700_000_000 });
    at.fake.send("overviews");
    expect(at.listed()).toEqual([10, 21, 30, 40]);
  });

  it("are read without the games' copies, and not at all while there are only games", () => {
    const at = opened([]);
    const read = { app_type: 0, per_client_data: 0 };
    const counted = (app: Record<string, unknown>) =>
      new Proxy(app, {
        get(target, key) {
          if (key in read) read[key as keyof typeof read] += 1;
          return Reflect.get(target, key);
        },
      }) as ReturnType<typeof game>;
    at.fake.apps.set(10, counted(game()));
    vi.advanceTimersByTime(2000);
    expect(read).toEqual({ app_type: 0, per_client_data: 0 });
    at.fake.apps.set(20, shortcut(20, true));
    vi.advanceTimersByTime(500);
    expect(read).toEqual({ app_type: 1, per_client_data: 0 });
  });

  it("are not told to a library that stopped", () => {
    const at = opened([...HERE, ...ELSEWHERE]);
    at.stop();
    vi.advanceTimersByTime(60_000);
    expect(at.told).not.toHaveBeenCalled();
  });
});
