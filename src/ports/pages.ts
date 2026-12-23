// The core's full pages over the loader's router hook, opened through the edition's navigation.
import type { Logger, PagesPort } from "@deck-shelves/core";
import type { PageMoves } from "./navigation";
import { guarded, methodOf } from "./shape";

const OWN_PATH = "/deck-shelves/";

/** The port, or none when the loader gives no router hook. */
export function pagesPort(
  routerHook: unknown,
  navigation: PageMoves,
  log: Logger,
): PagesPort | undefined {
  const add = methodOf(routerHook, "addRoute");
  const remove = methodOf(routerHook, "removeRoute");
  if (!add || !remove) return undefined;
  return {
    register(path, page) {
      if (!path.startsWith(OWN_PATH)) {
        log.warn("a page outside the plugin's path was not registered", { path });
        return () => {};
      }
      guarded(log, "the page was not registered", () => add(path, page));
      log.debug("a page was registered", { path });
      return () => void guarded(log, "the page was not removed", () => remove(path));
    },
    open(path) {
      // A side menu left open would cover the page.
      guarded(log, "the side menus were not closed", () => navigation.closeMenus());
      guarded(log, "the page was not opened", () => navigation.open(path));
      log.debug("a page was opened", { path });
    },
    back() {
      guarded(log, "the page was not left", () => navigation.back());
      log.debug("the page was left");
    },
  };
}
