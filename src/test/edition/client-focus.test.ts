// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  focused,
  focusedIn,
  isField,
  leaveField,
  moveTo,
  nodeOf,
  stopAbove,
  take,
  wake,
} from "../../client/focus";
import { fakeNavigation } from "./fake-navigation";

afterEach(() => document.body.replaceChildren());

function element(tag = "div"): HTMLElement {
  const made = document.body.appendChild(document.createElement(tag));
  made.tabIndex = -1;
  return made;
}

describe("an element's navigation node", () => {
  it("is the one its component keeps for that very element", () => {
    const navigation = fakeNavigation();
    const card = element();
    const node = navigation.node(card);
    expect(nodeOf(card)).toBe(node);
    expect(nodeOf(element())).toBeUndefined();
  });

  it("is found in a component further up, among its other hooks", () => {
    const card = element();
    const node = { m_Tree: {}, m_element: card };
    const keeper = {
      memoizedState: {
        memoizedState: 3,
        next: { memoizedState: { current: node }, next: null },
      },
      return: null,
    };
    Reflect.set(card, "__reactFiber$a1", { stateNode: card, memoizedState: null, return: keeper });
    expect(nodeOf(card)).toBe(node);
  });

  it("is not the node of an element around it, nor a reference that is no node", () => {
    const row = element();
    const card = row.appendChild(document.createElement("div"));
    const around = { m_Tree: {}, m_element: row };
    const treeless = { m_element: card };
    const hooks = {
      memoizedState: { current: around },
      next: {
        memoizedState: { current: card },
        next: { memoizedState: { current: treeless }, next: null },
      },
    };
    Reflect.set(card, "__reactFiber$a1", { stateNode: card, memoizedState: hooks, return: null });
    expect(nodeOf(card)).toBeUndefined();
  });

  it("is none when the client's records throw or run on without end", () => {
    const card = element();
    const loop: Record<string, unknown> = { memoizedState: null, stateNode: card };
    loop.return = loop;
    Reflect.set(card, "__reactFiber$a1", loop);
    expect(nodeOf(card)).toBeUndefined();
    const thrower = Object.defineProperty({ return: null, stateNode: card }, "memoizedState", {
      get() {
        throw new Error("not now");
      },
    });
    Reflect.set(card, "__reactFiber$a1", thrower);
    expect(nodeOf(card)).toBeUndefined();
  });
});

describe("taking the focus through the navigation", () => {
  it("asks the element's node, as the application", () => {
    const card = element();
    const reasons: unknown[] = [];
    const BTakeFocus = (reason: unknown) => reasons.push(reason);
    const node = { m_Tree: {}, m_element: card, BTakeFocus };
    Reflect.set(card, "__reactFiber$a1", {
      stateNode: card,
      memoizedState: { memoizedState: { current: node }, next: null },
    });
    expect(take(card)).toBe(true);
    expect(reasons).toEqual([2]);
  });

  it("answers false for an element the client keeps no node for", () => {
    const plain = element();
    expect(take(plain)).toBe(false);
    expect(moveTo(plain)).toBe(false);
    expect(document.activeElement).toBe(document.body);
  });

  it("says it moved only when the element then has the focus", () => {
    const navigation = fakeNavigation();
    const card = element();
    const stale = element();
    navigation.node(card);
    navigation.node(stale, { deaf: true });
    expect(moveTo(card)).toBe(true);
    expect(document.activeElement).toBe(card);
    expect(moveTo(stale)).toBe(false);
    expect(navigation.taken).toEqual([card, stale]);
  });

  it("does not throw when the node's take does", () => {
    const card = element();
    const node = {
      m_Tree: {},
      m_element: card,
      BTakeFocus() {
        throw new Error("gone");
      },
    };
    Reflect.set(card, "__reactFiber$a1", {
      stateNode: card,
      memoizedState: { memoizedState: { current: node }, next: null },
    });
    expect(take(card)).toBe(true);
    expect(moveTo(card)).toBe(false);
  });
});

describe("whether an element has the focus", () => {
  it("is what its node says, even with the document's focus on it", () => {
    const navigation = fakeNavigation();
    const card = element();
    navigation.node(card);
    card.focus();
    expect(focused(card)).toBe(false);
    take(card);
    expect(focused(card)).toBe(true);
    navigation.drop();
    expect(document.activeElement).toBe(card);
    expect(focused(card)).toBe(false);
  });

  it("is not its node's word alone: the document's focus has to be on it too", () => {
    const navigation = fakeNavigation();
    const card = element();
    navigation.node(card);
    take(card);
    const field = element("input");
    field.focus();
    expect(focused(card)).toBe(false);
    field.blur();
    expect(document.activeElement).toBe(document.body);
    expect(focused(card)).toBe(false);
    card.focus();
    expect(focused(card)).toBe(true);
  });

  it("is the document's focus, on it or inside it, for an element without a node", () => {
    const tile = element();
    const inner = tile.appendChild(document.createElement("button"));
    expect(focused(tile)).toBe(false);
    inner.focus();
    expect(focused(tile)).toBe(true);
    expect(focused(element())).toBe(false);
  });
});

describe("the navigation's context", () => {
  it("is left alone when it is the active one, or reaches the element's node", () => {
    const navigation = fakeNavigation();
    const card = element();
    navigation.node(card);
    wake(card);
    navigation.controller.m_ActiveContext = { m_rgGamepadNavigationTrees: [navigation.tree] };
    wake(card);
    expect(navigation.woken).toEqual([]);
  });

  it("is made the active one when the active one cannot reach the element's node", () => {
    const navigation = fakeNavigation();
    const card = element();
    navigation.node(card);
    const copy = { m_Root: { m_rgChildren: [{ m_rgChildren: [] }] } };
    navigation.controller.m_ActiveContext = { m_rgGamepadNavigationTrees: [copy] };
    wake(card);
    expect(navigation.woken).toEqual([true]);
    expect(navigation.controller.m_ActiveContext).toBe(navigation.context);
  });

  it("is left alone when it is the active one, even before its tree holds the node", () => {
    const navigation = fakeNavigation();
    const card = element();
    navigation.node(card);
    navigation.tree.m_Root.m_rgChildren.length = 0;
    wake(card);
    expect(navigation.woken).toEqual([]);
  });

  it("is made the active one when the controller has none", () => {
    const navigation = fakeNavigation();
    const card = element();
    navigation.node(card);
    navigation.controller.m_ActiveContext = undefined;
    wake(card);
    expect(navigation.woken).toEqual([true]);
  });

  it("is not touched for an element without a node, nor for a tree without a controller", () => {
    expect(() => wake(element())).not.toThrow();
    const card = element();
    const woken: unknown[] = [];
    const context = { SetActive: (active: unknown) => woken.push(active) };
    const node = { m_Tree: { m_context: context }, m_element: card };
    Reflect.set(card, "__reactFiber$a1", {
      stateNode: card,
      memoizedState: { memoizedState: { current: node }, next: null },
    });
    wake(card);
    expect(woken).toEqual([]);
  });
});

describe("a text field with the document's focus", () => {
  it("is left when the focus is asked for an element outside it", () => {
    const field = element("input");
    const card = element();
    field.focus();
    expect(isField(document.activeElement)).toBe(true);
    leaveField(card);
    expect(document.activeElement).toBe(document.body);
  });

  it("keeps the focus when it is inside the element, or is no field", () => {
    const box = element();
    const field = box.appendChild(document.createElement("textarea"));
    field.focus();
    leaveField(box);
    expect(document.activeElement).toBe(field);
    const button = element("button");
    button.focus();
    leaveField(box);
    expect(document.activeElement).toBe(button);
  });
});

describe("the element with the focus in a page", () => {
  it("is the one with the document's focus, before any the navigation marked", () => {
    const marked = element();
    marked.className = "gpfocus";
    const tile = element();
    tile.focus();
    expect(focusedIn(document)).toBe(tile);
  });

  it("is the one the navigation marked while the document's focus is on the page itself", () => {
    expect(focusedIn(document)).toBeUndefined();
    const marked = element();
    marked.className = "gpfocus";
    expect(focusedIn(document)).toBe(marked);
  });
});

describe("the client's stop above an element", () => {
  type Node = Record<string, unknown>;
  const under = (element: Element, children: Node[], layout: number): Node => {
    const made: Node = { m_element: element, m_rgChildren: children, GetLayout: () => layout };
    for (const child of children) child.m_Parent = made;
    return made;
  };

  function column() {
    const navigation = fakeNavigation();
    const [header, aside, skipped, card] = [element(), element(), element(), element()];
    const cardNode = navigation.node(card);
    const row = under(element(), [navigation.node(aside), cardNode], 2);
    const lower = under(element(), [{ m_element: skipped }, row], 1);
    under(element(), [{ m_element: header }, lower], 1);
    return { header, aside, skipped, card };
  }

  it("is the nearest earlier one in a column that fits, passing over rows side by side", () => {
    const c = column();
    expect(stopAbove(c.card, () => true)).toBe(c.skipped);
    expect(stopAbove(c.card, (stop) => stop !== c.skipped)).toBe(c.header);
  });

  it("is none where nothing above fits or the element has no node", () => {
    const c = column();
    expect(stopAbove(c.card, () => false)).toBeUndefined();
    expect(stopAbove(element(), () => true)).toBeUndefined();
  });

  // The client provides a column's node around its element, and orders it only when asked to.
  function unordered(layout: number, sort = (children: unknown[]) => void children.reverse()) {
    const c = column();
    const box = element();
    const children = [nodeOf(c.card), { m_element: c.header }];
    const node = {
      m_element: box,
      m_rgChildren: children,
      BTakeFocus: () => true,
      GetLayout: () => layout,
      EnsureChildrenSorted: () => sort(children),
    };
    const type = { $$typeof: Symbol.for("react.context") };
    const provider = { type, memoizedProps: { value: node }, return: null };
    Reflect.set(box, "__reactFiber$a1", { stateNode: box, return: provider });
    Object.assign(children[0] as object, { m_Parent: node });
    return { ...c, children };
  }

  it("is read in the page's order, which the client is asked for first", () => {
    const c = unordered(1);
    expect(stopAbove(c.card, () => true)).toBe(c.header);
  });

  it("is read as the children lie when the client's ordering throws", () => {
    const c = unordered(1, () => {
      throw new Error("not now");
    });
    expect(stopAbove(c.card, () => true)).toBeUndefined();
  });

  it("asks for no order of what lies side by side", () => {
    const c = unordered(2);
    const before = [...c.children];
    expect(stopAbove(c.card, () => true)).toBeUndefined();
    expect(c.children).toEqual(before);
  });
});
