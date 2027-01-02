// What the client and Steam tell of the user's games: the achievements, the screenshots and how
// many people play one now.
import type { AchievementsReading, GameAchievement, ScreenshotsReading } from "@deck-shelves/core";
import {
  type AppAchievement,
  type AppAchievementProgress,
  type AppAchievementsRead,
  createCurrentPlayers,
  type Screenshot,
} from "@open-gaming-tools/steam";
import type { Client } from "../../client/client";
import { answered, held, timeOf } from "../../client/values";
import { onOtherAccount } from "../account";
import type { Call } from "../device/system";
import { SHORTCUT } from "../library/app";
import { addressOf, PAGE } from "../library/recent";
import { memberOf } from "../shape";
import { unreadApps } from "./unread";

const towards = ({ current, min, max }: AppAchievementProgress) =>
  max > min ? { now: Math.max(0, current - min), of: max - min } : undefined;

function achievementOf(one: AppAchievement): GameAchievement[] {
  const { id, achieved, hidden } = one;
  if (id === undefined) return [];
  const secret = hidden === true && !achieved;
  return [
    held({
      id,
      name: secret ? undefined : one.name,
      unlocked: achieved,
      unlockedAt: timeOf(one.unlockedAt),
      share: one.globalPercent,
      progress: one.progress && towards(one.progress),
      icon: one.image,
    }),
  ];
}

// An empty list says that the game has none, which only the client can tell.
function listOf(told: AppAchievementsRead): readonly GameAchievement[] | undefined {
  if (told.state === "none") return [];
  const some = told.state === "read" ? told.achievements.flatMap(achievementOf) : [];
  return some.length > 0 ? some : undefined;
}

export function achievementsReading({
  apps,
  account,
}: Pick<Client, "apps" | "account">): AchievementsReading {
  const unread = unreadApps(
    (appId) => apps.achievementsRead(appId),
    (appId) => apps.overview(appId, ["type"])?.type === SHORTCUT,
    (appId) => apps.overview(appId, ["lastPlayed"])?.lastPlayed,
  );
  return {
    async of(appId) {
      const told = await unread.of(appId);
      if (told.state === "unread") throw new Error("the achievements were not read");
      return told.state === "resting" ? undefined : listOf(told);
    },
    subscribe(listener) {
      // The app is the one running at the notice, so a game to read again and not the one the
      // achievement is of.
      const noUnlocks = apps.subscribeUnlocks((running) => {
        unread.unlocked(running);
        listener(running);
      });
      const signedIn = onOtherAccount(account, () => {
        unread.clear();
        listener();
      });
      return () => {
        noUnlocks();
        signedIn.stop();
      };
    },
  };
}

const takenLast = (a: Screenshot, b: Screenshot) => (b.takenAt ?? 0) - (a.takenAt ?? 0);

export function screenshotsReading({
  screenshots,
}: Pick<Client, "screenshots">): ScreenshotsReading {
  return {
    async latest(count) {
      const offers = screenshots.report();
      if (!offers.count || !offers.range) return undefined;
      const total = answered(await screenshots.count(), "screenshots");
      const all: Screenshot[] = [];
      for (let start = 0; start < total; start += PAGE) {
        const page = await screenshots.range(start, Math.min(total, start + PAGE) - 1);
        all.push(...answered(page, "screenshots"));
      }
      return all
        .sort(takenLast)
        .slice(0, count)
        .map(({ appId, path, thumbnail, address }) => ({
          appId,
          address: thumbnail ?? address ?? addressOf(path),
        }));
    },
    subscribe: (listener) => screenshots.subscribe(listener),
  };
}

/** The client's page may not ask Steam's Web API, so the plugin's backend does. */
export function playersOf(call: Call) {
  const ask = async (appid: number) => {
    const answer = await call("get_player_count", { appid });
    return {
      ok: memberOf(answer, "ok") === true,
      json: async () => memberOf(answer, "body"),
    };
  };
  return async (appId: number): Promise<number | undefined> => {
    const read = await createCurrentPlayers({ fetch: () => ask(appId) }).read(appId);
    if (read.ok) return read.count;
    if (read.reason === "no-count") return undefined;
    throw new Error(`the players were not read: ${read.reason}`);
  };
}
