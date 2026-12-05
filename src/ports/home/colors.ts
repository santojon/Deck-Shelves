// The client's colours the plugin's rows take where a theme changes them: the colour of the
// client's own headings, when it is a colour and not a grey, and the background of the page under
// the area. They go on the area's root as the variables the core's rows read.
const HEADING = "--ds-native-heading-color";
const PAGE = "--sh-page-bg";

const RGB = /rgba?\((\d+),\s*(\d+),\s*(\d+)/;
// Under this a heading is grey or white, the client's own look rather than a theme's.
const MIN_SATURATION = 0.25;
// The box that paints the page's background lies a few steps above the area.
const STEPS = 6;
const CLEAR = new Set(["", "transparent", "rgba(0, 0, 0, 0)"]);

function colourful(color: string): boolean {
  const parts = RGB.exec(color)?.slice(1).map(Number);
  if (!parts) return false;
  const most = Math.max(...parts);
  return most > 0 && (most - Math.min(...parts)) / most >= MIN_SATURATION;
}

const styleOf = (el: Element) => el.ownerDocument.defaultView?.getComputedStyle(el);

function headingColour(root: HTMLElement): string | undefined {
  const colourOf = (heading: Element) => styleOf(heading)?.color ?? "";
  const headings = Array.from(root.ownerDocument.querySelectorAll("h2, h3"));
  const found = headings.find((h) => !root.contains(h) && colourful(colourOf(h)));
  return found && colourOf(found);
}

function pageBackground(root: HTMLElement): string | undefined {
  const { body } = root.ownerDocument;
  const boxes: Element[] = [];
  for (let box = root.parentElement; box && box !== body && boxes.length < STEPS; ) {
    boxes.push(box);
    box = box.parentElement;
  }
  if (body) boxes.push(body);
  return boxes.map((box) => styleOf(box)?.backgroundColor ?? "").find((bg) => !CLEAR.has(bg));
}

function set(root: HTMLElement, name: string, value: string | undefined): void {
  if (value) root.style.setProperty(name, value);
  else root.style.removeProperty(name);
}

/** Reads the colours again and puts them on the root. */
export function paint(root: HTMLElement): void {
  set(root, HEADING, headingColour(root));
  set(root, PAGE, pageBackground(root));
}

export function unpaint(root: HTMLElement): void {
  set(root, HEADING, undefined);
  set(root, PAGE, undefined);
}
