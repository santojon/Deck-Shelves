// What the client tells of the device and of the user's friends: the battery, the downloads and
// who is on.
import type {
  BatteryNow,
  DownloadNow,
  FriendNow,
  FriendsReading,
  PlaceReading,
} from "@deck-shelves/core";
import type { BatteryReport, DownloadItem, Friend } from "@open-gaming-tools/steam";
import type { Client } from "../../client/client";
import { held, positiveOf } from "../../client/values";
import { batteryOf } from "../device/system";
import { isPlayed } from "../library/app";

type Subscribe = (listener: () => void) => () => void;

/** A reading over notices that also come for something else: it tells only a new answer. */
function reading<T>(current: () => T | undefined, notices: readonly Subscribe[]): PlaceReading<T> {
  return {
    current,
    subscribe(listener) {
      let last = JSON.stringify(current());
      const check = () => {
        const now = JSON.stringify(current());
        if (now === last) return;
        last = now;
        listener();
      };
      const stops = notices.map((subscribe) => subscribe(check));
      return () => {
        for (const stop of stops) stop();
      };
    },
  };
}

// The client tells how long the charge lasts, and not how long it takes to fill.
function minutesLeft({ secondsLeft }: BatteryReport, discharging?: boolean): number | undefined {
  const seconds = discharging ? positiveOf(secondsLeft) : undefined;
  return seconds === undefined ? undefined : Math.round(seconds / 60);
}

function batteryNow(report: BatteryReport | undefined): BatteryNow | undefined {
  if (!report) return undefined;
  const { batteryLevel, charging, discharging } = batteryOf(report);
  return held({
    present: report.hasBattery,
    level: batteryLevel === undefined ? undefined : Math.round(batteryLevel),
    charging,
    minutesLeft: minutesLeft(report, discharging),
  });
}

export const batteryReading = ({ battery }: Pick<Client, "battery">): PlaceReading<BatteryNow> =>
  reading(() => batteryNow(battery.last()), [(listener) => battery.subscribe(listener)]);

// The queue lists what was downloaded too, and what the user took out of it.
const waits = (item: DownloadItem) =>
  item.completed !== true && (item.active === true || item.queueIndex !== undefined);

const placeOf = (item: DownloadItem) => (item.active ? -1 : (item.queueIndex ?? 0));

type Downloading = Pick<Client, "apps" | "downloads">;

function downloadsNow({ apps, downloads }: Downloading): DownloadNow[] | undefined {
  if (!downloads.report().queue) return undefined;
  const under = downloads.progress();
  const progressOf = (appId: number) =>
    under?.appId === appId && under.percent !== undefined ? Math.round(under.percent) / 100 : undefined;
  return downloads
    .items()
    .filter((item) => waits(item) && isPlayed(apps.overview(item.appId)))
    .sort((a, b) => placeOf(a) - placeOf(b))
    .map(({ appId, active, paused }) =>
      held({
        appId,
        active: active === true && !paused && !under?.paused,
        progress: progressOf(appId),
      }),
    );
}

// The queue's notice tells what is in it, and the apps' one each step of a download.
export const downloadsReading = (client: Downloading): PlaceReading<readonly DownloadNow[]> =>
  reading(
    () => downloadsNow(client),
    [(l) => client.downloads.subscribe(l), (l) => client.apps.subscribe(l)],
  );

const AWAY_FROM_ALL = new Set(["offline", "invisible"]);
const isOn = ({ state }: Friend) => state !== undefined && !AWAY_FROM_ALL.has(state);

const playingOf = (friend: Friend): FriendNow["playing"] =>
  positiveOf(friend.playingAppId) ?? (friend.inGame ? "outside" : undefined);

function friendNow(friend: Friend): FriendNow[] {
  const { steamId: id } = friend;
  const name = friend.nickname || friend.name;
  if (!id || !name || !isOn(friend)) return [];
  return [held({ id, name, playing: playingOf(friend) })];
}

/** The friends are read only when asked for: a listener reads none of them. */
export function friendsReading({ friends }: Pick<Client, "friends">): FriendsReading {
  return {
    current() {
      const all = friends.friends();
      if (!all) return undefined;
      const groups = (friends.groups() ?? []).flatMap(({ id, name, memberIds }) =>
        name ? [{ id: String(id), name, friends: memberIds }] : [],
      );
      return { friends: all.flatMap(friendNow), groups };
    },
    subscribe: (listener) => friends.subscribe(listener),
  };
}
