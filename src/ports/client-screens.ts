// The client's own screens a widget opens, by the names the core gives them.
import type { ClientScreen, ClientScreensPort, Logger } from "@deck-shelves/core";
import type { ClientScreens } from "@open-gaming-tools/steam";

// The client opens no achievements for app 0.
const NO_APP = 0;

const targetOf = (screen: ClientScreen, appId = NO_APP) =>
  screen === "achievements" ? { screen, appId } : { screen };

export function clientScreensPort(screens: ClientScreens, log: Logger): ClientScreensPort {
  return {
    offers: (screen) => screens.screens().includes(screen),
    open(screen, appId) {
      const move = screens.open(targetOf(screen, appId));
      if (!move.ok) log.warn("the client's screen was not opened", { screen, reason: move.reason });
    },
  };
}
