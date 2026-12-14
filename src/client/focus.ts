// The client's controller navigation, as far as putting the focus on one element goes. An element
// the client's focus wrapper drew has a navigation node, kept by the component that drew it; a
// node takes the focus through the navigation, which the D-pad then follows.
import { ancestorsOf, hookStates, recordOf } from "@open-gaming-tools/steam/engine";
import { isObject, memberOf, methodOf } from "../ports/shape";
import { itemsOf, tried } from "./values";

// How far above the element's own record its component is looked for.
const COMPONENTS = 11;
// How deep a navigation tree is walked.
const DEPTH = 40;
// The client's number for a focus the application asks for.
const BY_APPLICATION = 2;
// The class the client's navigation puts on the element it has the focus on.
const FOCUS_CLASS = "gpfocus";

// The element's own record and the ones above it.
function componentsOf(element: Element): unknown[] {
  const record = recordOf(element);
  return record ? [record, ...ancestorsOf(record, COMPONENTS)] : [];
}

// A node knows its tree and the element it stands for; it is the value of a reference hook.
function keptBy(component: unknown, element: Element): unknown {
  const values = hookStates(component).map((state) => memberOf(state, "current"));
  return values.find(
    (node) => memberOf(node, "m_Tree") !== undefined && memberOf(node, "m_element") === element,
  );
}

/** The navigation node the client keeps for the element itself, or undefined without one. */
export function nodeOf(element: Element): unknown {
  for (const component of tried(() => componentsOf(element)) ?? []) {
    const node = tried(() => keptBy(component, element));
    if (node) return node;
  }
  return undefined;
}

const isPage = (page: Document, element: Element) =>
  element === page.body || element === page.documentElement;

// The element with the document's focus, which on the page itself is on nothing.
function activeIn(page: Document): Element | undefined {
  const active = page.activeElement;
  return active && !isPage(page, active) ? active : undefined;
}

/**
 * Whether the element has the focus: the document's focus is on it or inside it and, where the
 * client keeps a node for it, the node says so too. Either one can be there without the other.
 */
export function focused(element: Element): boolean {
  if (!element.contains(activeIn(element.ownerDocument) ?? null)) return false;
  const has = methodOf(nodeOf(element), "BHasFocus");
  return !has || tried(() => has()) === true;
}

/** Asks the element's node to take the focus; false when the client keeps no node for it. */
export function take(element: Element): boolean {
  const grab = methodOf(nodeOf(element), "BTakeFocus");
  if (!grab) return false;
  tried(() => grab(BY_APPLICATION));
  return true;
}

function under(at: unknown, node: unknown, left: number): boolean {
  if (at === node) return true;
  return left > 0 && itemsOf(memberOf(at, "m_rgChildren")).some((c) => under(c, node, left - 1));
}

const reaches = (context: unknown, node: unknown) =>
  itemsOf(memberOf(context, "m_rgGamepadNavigationTrees")).some((tree) =>
    under(memberOf(tree, "m_Root"), node, DEPTH),
  );

/**
 * Makes the context of the element's node the active one, when the active one cannot reach the
 * node: a client that starts cold can be left on a copy of its trees that lacks the plugin's.
 */
export function wake(element: Element): void {
  const node = nodeOf(element);
  const tree = memberOf(node, "m_Tree");
  const own = memberOf(tree, "m_context");
  const controller = memberOf(tree, "m_Controller");
  if (!isObject(own) || !isObject(controller)) return;
  const active = controller.m_ActiveContext;
  if (active !== own && !reaches(active, node)) tried(() => methodOf(own, "SetActive")?.(true));
}

const FIELDS = new Set(["INPUT", "TEXTAREA"]);

/** Whether the element is a field the user types in. */
export const isField = (element: Element | null): element is HTMLElement =>
  element !== null && FIELDS.has(element.tagName) && "blur" in element;

/** Takes the document's focus off a text field outside the element: while a field holds it, the
 *  navigation moves nothing. */
export function leaveField(element: Element): void {
  const active = element.ownerDocument.activeElement;
  if (isField(active) && !element.contains(active)) active.blur();
}

/** Whether the navigation marked the element as the one it has the focus on. */
export const marked = (element: Element) => element.classList.contains(FOCUS_CLASS);

/** Whether a class attribute's text holds the navigation's mark. */
export const markedText = (classes: string | null) =>
  (classes ?? "").split(/\s+/).includes(FOCUS_CLASS);

/**
 * The element that has the focus in a page: the one with the document's focus, which the
 * client's own cards hold without the class; else the one the navigation marked.
 */
export const focusedIn = (page: Document): Element | undefined =>
  activeIn(page) ?? page.querySelector(`.${FOCUS_CLASS}`) ?? undefined;

/** Puts the focus on an element through the navigation; true when the element then has it. */
export const moveTo = (element: Element): boolean => take(element) && focused(element);
