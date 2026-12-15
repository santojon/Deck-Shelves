// The plugin's roots on the client's Home, the area's and the block's above the recents: each a row
// of its own, as wide as the Home, above nothing of the client's, and one of each in a page.
const ROOT_STYLE = "width:100%;display:block;position:relative;z-index:0;margin:0;padding:0;";

/** A root of the plugin's, with its id, made in the page. */
export function homeRoot(page: Document, id: string): HTMLElement {
  const root = page.createElement("div");
  root.id = id;
  root.style.cssText = ROOT_STYLE;
  return root;
}

/** Takes out the roots of the same id a copy that ended left behind: each would show a second,
 *  dead one. */
export function alone(page: Document, root: HTMLElement): void {
  const others = Array.from(page.querySelectorAll(`#${root.id}`)).filter((el) => el !== root);
  for (const other of others) other.remove();
}
