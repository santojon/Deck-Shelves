// A list or a row's menu asked from a control of the open column opens as a menu of the panel's
// own manager: inside the panel, over the column, which stays open and wide under it. The
// client's own call would put it in the main window, under the wide panel.
import { type PanelMenu, type PanelMenus, panelMenus } from "./menus";

// On the panel's page while such a list shows.
const LIST_MARK = "data-deck-shelves-column-list";

/** The client's backdrop under a list from the column neither dims nor blurs the panel. */
export const LIST_RULE = `[${LIST_MARK}="1"] .ModalOverlayBackground {
  backdrop-filter: none !important; background: transparent !important; }`;

interface Showing {
  readonly menus: PanelMenus;
  readonly menu: PanelMenu;
  readonly page: Element;
  readonly gone: () => void;
  stop?: () => void;
}

function marked(page: Element, on: boolean): void {
  if (on) page.setAttribute(LIST_MARK, "1");
  else page.removeAttribute(LIST_MARK);
}

function ended(s: Showing): void {
  s.stop?.();
  marked(s.page, false);
  s.gone();
}

// The manager names another menu, or none, once the list has closed.
function changed(s: Showing): void {
  if (s.menus.active() !== s.menu.self) ended(s);
}

/** Opens `content` at `anchor` in the panel, `gone` called once it closes; the answer hides it,
 *  or is undefined when the panel's manager makes no menu. */
export function listInPanel(
  content: unknown,
  anchor: Element,
  gone: () => void,
): (() => void) | undefined {
  const menus = panelMenus(anchor);
  const menu = menus?.create(content, anchor);
  if (!menus || !menu) return undefined;
  const s: Showing = { menus, menu, page: anchor.ownerDocument.documentElement, gone };
  marked(s.page, true);
  menu.show();
  s.stop = menus.onChange(() => changed(s));
  return () => {
    if (menus.active() === menu.self) menu.hide();
  };
}
