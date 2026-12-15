// A stand-in for the client's controller navigation: a node for each element given one, kept
// where the client's focus wrapper keeps it, and the pad's events as the client sends them to the
// focused element.
import { createElement, type ReactNode, useCallback, useRef } from "react";

/** The client's numbers for the pad's buttons, with one that opens a menu of the client's own. */
export const BUTTONS = {
  OK: 1,
  CANCEL: 2,
  SECONDARY: 3,
  OPTIONS: 4,
  BUMPER_LEFT: 5,
  BUMPER_RIGHT: 6,
  TRIGGER_LEFT: 7,
  TRIGGER_RIGHT: 8,
  DIR_UP: 9,
  DIR_DOWN: 10,
  DIR_LEFT: 11,
  DIR_RIGHT: 12,
  SELECT: 13,
  START: 14,
  LSTICK_CLICK: 15,
  RSTICK_CLICK: 16,
};
export const CLIENT_MENU_BUTTON = 27;

interface NodeOptions {
  /** Answers a take and moves nothing, as a node the navigation cannot reach yet. */
  deaf?: boolean;
}

export function fakeNavigation() {
  /** The elements asked to take the focus, in order. */
  const taken: Element[] = [];
  const controller: { m_ActiveContext: unknown } = { m_ActiveContext: undefined };
  const root = { m_rgChildren: [] as unknown[] };
  const woken: boolean[] = [];
  const context = {
    m_rgGamepadNavigationTrees: [] as unknown[],
    SetActive(active: boolean) {
      woken.push(active);
      controller.m_ActiveContext = context;
    },
  };
  const tree = { m_context: context, m_Controller: controller, m_Root: root };
  context.m_rgGamepadNavigationTrees.push(tree);
  controller.m_ActiveContext = context;
  // The node the navigation has the focus on, which the document's focus does not always follow.
  let has: unknown;

  function node(element: HTMLElement, options: NodeOptions = {}) {
    const made = {
      m_Tree: tree,
      m_element: element,
      deaf: options.deaf === true,
      BTakeFocus() {
        taken.push(element);
        if (made.deaf) return true;
        has = made;
        element.focus();
        return true;
      },
      BHasFocus: () => has === made,
    };
    root.m_rgChildren.push(made);
    element.tabIndex = -1;
    // The focus wrapper keeps its node in a reference hook of the component that drew the element.
    Reflect.set(element, "__reactFiber$stand-in", {
      stateNode: element,
      memoizedState: { memoizedState: { current: made }, next: null },
      return: null,
    });
    return made;
  }

  return {
    taken,
    woken,
    controller,
    context,
    tree,
    node,
    /** The navigation lets its focused node go, the document's focus staying where it is. */
    drop() {
      has = undefined;
    },
    /** A node made by a focus target, for a component that keeps it in its own hook. */
    made(element: HTMLElement) {
      const made = node(element);
      Reflect.deleteProperty(element, "__reactFiber$stand-in");
      return made;
    },
  };
}

export type FakeNavigation = ReturnType<typeof fakeNavigation>;

type Handler = ((event: Event) => unknown) | undefined;

interface TargetProps {
  children?: ReactNode;
  ref?: ((element: HTMLElement | null) => void) | { current: HTMLElement | null } | null;
  onActivate?: () => void;
  onButtonDown?: Handler;
  onGamepadDirection?: Handler;
  onCancelButton?: Handler;
  [name: string]: unknown;
}

// What a focus target of the client's takes besides what an element does.
const OWN_PROPS = ["ref", "focusClassName", "focusWithinClassName", "flow-children"];
const OWN_HANDLER = /^on(Move[A-Z]|[A-Z].*(Button|Description|Direction|Activate))/;
const isOwn = (name: string) =>
  OWN_PROPS.includes(name) || OWN_HANDLER.test(name) || name === "actionDescriptionMap";

function given(ref: TargetProps["ref"], element: HTMLElement | null): void {
  if (typeof ref === "function") ref(element);
  else if (ref) ref.current = element;
}

/**
 * A focus target as the client's: an element with a navigation node, kept in a reference hook of
 * the component, that hears the pad's events sent to it.
 */
export function focusTarget(navigation: FakeNavigation) {
  return function Focusable(props: TargetProps) {
    const node = useRef<unknown>(null);
    const latest = useRef(props);
    latest.current = props;
    const attach = useCallback((element: HTMLElement | null) => {
      given(latest.current.ref, element);
      if (!element) return;
      node.current = navigation.made(element);
      element.addEventListener("vgp_onbuttondown", (e) => latest.current.onButtonDown?.(e));
      element.addEventListener("vgp_ondirection", (e) => latest.current.onGamepadDirection?.(e));
      element.addEventListener("vgp_oncancel", (e) => latest.current.onCancelButton?.(e));
      element.addEventListener("vgp_onok", () => latest.current.onActivate?.());
    }, []);
    const plain = Object.fromEntries(Object.entries(props).filter(([name]) => !isOwn(name)));
    const flow = props["flow-children"];
    const edges = props.onMoveUp && props.onMoveDown ? "held" : undefined;
    const own = { "data-flow": flow, "data-edges": edges, ref: attach, onClick: props.onActivate };
    return createElement("div", { ...plain, ...own });
  };
}

/** Sends an element one of the pad's events, as the client does to the focused one. */
export function pad(element: Element, type: string, detail: Record<string, unknown> = {}): Event {
  const view = element.ownerDocument.defaultView as Window & typeof globalThis;
  const event = new view.CustomEvent(type, { bubbles: true, cancelable: true, detail });
  element.dispatchEvent(event);
  return event;
}
