// The menu button on a tile of the client's recents row while the row shows one of the plugin's
// shelves: the plugin's menu for that shelf's game opens, and the client's own handling of the
// press does not run. One listener on the Home's page, there only while it is wanted.
import { focusedIn } from "../../client/focus";
import { memberOf } from "../shape";

export interface RowButton {
  /** Whether the press is the plugin's now. */
  wanted(): boolean;
  /** The Home's page. */
  page(): Document | undefined;
  /** The block of the client's recents row. */
  block(): Element | undefined;
  /** Opens the menu; false when it had nothing to open. */
  pressed(): boolean;
}

// The client sends the menu button to the focused element; a mouse sends its right click.
const EVENTS = ["vgp_onmenubutton", "contextmenu"] as const;

const isNode = (value: unknown): value is Node => typeof memberOf(value, "nodeType") === "number";

// A press sent to the page itself stands for its focused element.
function pressedOn(event: Event, page: Document): Node | undefined {
  const { target } = event;
  if (target === page.body || target === page.documentElement) return focusedIn(page);
  return isNode(target) ? target : undefined;
}

interface Listening {
  on: Document | undefined;
  readonly heard: (event: Event) => void;
}

function off(listening: Listening): void {
  for (const name of EVENTS) listening.on?.removeEventListener(name, listening.heard, true);
  listening.on = undefined;
}

function onto(listening: Listening, page: Document | undefined): void {
  for (const name of EVENTS) page?.addEventListener(name, listening.heard, true);
  listening.on = page;
}

export function rowButton(row: RowButton) {
  const listening: Listening = {
    on: undefined,
    heard(event) {
      const block = row.block();
      const at = listening.on && pressedOn(event, listening.on);
      if (!block || !at || !block.contains(at) || !row.pressed()) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
  };
  return {
    /** Puts the listener on the Home's page while wanted, and takes it off otherwise. */
    settle(): void {
      const page = row.wanted() ? row.page() : undefined;
      if (page === listening.on) return;
      off(listening);
      onto(listening, page);
    },
    stop: () => off(listening),
  };
}
