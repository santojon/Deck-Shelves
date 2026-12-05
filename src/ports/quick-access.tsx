// The plugin's panel in the loader's menu, and the same panel in the plugin's own tab of the
// client's strip. The loader takes the panel's parts once, as elements, when the plugin loads; each
// part draws the panel the core has put, and nothing without one.
import type { QuickAccessPanel, QuickAccessPort } from "@deck-shelves/core";
import {
  type ComponentType,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { BADGE_RULE, CORNER_RULE } from "./home/theme-rules";
import { shared } from "./shared";

/** What a body draws after the panel: the column beside it, for the body on screen. */
export type Beside = ComponentType<{ readonly anchor: HTMLElement; readonly shown: boolean }>;

// In view, in a document that is not hidden: the menu's own window turns hidden when it closes.
function followShown(box: HTMLElement, tell: (shown: boolean) => void): () => void {
  const page = box.ownerDocument;
  let inView = false;
  const report = () => tell(inView && !page.hidden);
  const observer = new IntersectionObserver((entries) => {
    inView = entries.at(-1)?.isIntersecting ?? false;
    report();
  });
  observer.observe(box);
  page.addEventListener("visibilitychange", report);
  return () => {
    observer.disconnect();
    page.removeEventListener("visibilitychange", report);
    tell(false);
  };
}

// The row fills what the loader's title bar leaves beside its back arrow.
const TITLE_BOX: CSSProperties = { flex: "auto", minWidth: 0 };
// A tab of the strip has no title bar inset, so the panel's title row pads itself.
const TAB_TITLE: CSSProperties = { display: "flex", padding: "8px 15px 10px" };
// In either place the row takes no inset of its own and its buttons are the size of the client's
// title buttons. The core's root fills the box, so the row has the box's width to share and its
// buttons end where the panel's rows end.
const TITLE_CLASS = "deck-shelves-title";
const TITLE_RULE = `.${TITLE_CLASS} > .sh-root { flex: auto; min-width: 0; }
.${TITLE_CLASS} .ds-title-row { padding: 0; --sh-btn-h: 28px; --sh-look-btn-h: 28px; }
.${TITLE_CLASS} .ds-title-row > .sh-btn { flex: none; }`;

// The loader's list gives an icon no size of its own.
const ICON_CLASS = "deck-shelves-list-icon";
const ICON_BOX: CSSProperties = { display: "inline-flex", width: 18, height: 18 };
const ICON_RULE = `.${ICON_CLASS} svg { width: 18px; height: 18px; }`;

const NAME = "Deck Shelves";

/** The port, the three parts the loader takes for its menu, and the parts of the own tab. */
export function quickAccess(Side?: Beside) {
  const panel = shared<QuickAccessPanel | undefined>(undefined);
  const shown = shared(false);
  // The bodies on screen: the loader's menu and the own tab each draw one.
  const showing = new Set<HTMLElement>();
  const usePanel = () => useSyncExternalStore(panel.subscribe, panel.current, panel.current);

  function report(box: HTMLElement, on: boolean) {
    if (on) showing.add(box);
    else showing.delete(box);
    shown.set(showing.size > 0);
  }

  function TitleRow() {
    const put = usePanel();
    return (
      <div className={TITLE_CLASS} style={TITLE_BOX}>
        <style>{TITLE_RULE}</style>
        {put ? (put.titleRow() as ReactNode) : null}
      </div>
    );
  }

  function Body() {
    const put = usePanel();
    const box = useRef<HTMLDivElement>(null);
    const [anchor, setAnchor] = useState<HTMLElement>();
    const [here, setHere] = useState(false);
    useEffect(() => {
      const element = box.current;
      if (!element) return undefined;
      setAnchor(element);
      return followShown(element, (on) => {
        setHere(on);
        report(element, on);
      });
    }, []);
    // The theme's corner, also in the page the menu draws in when it is not the Home's.
    return (
      <div ref={box}>
        {put ? (put.content() as ReactNode) : null}
        {Side && anchor ? <Side anchor={anchor} shown={here} /> : null}
        <style>{CORNER_RULE}</style>
        <style>{BADGE_RULE}</style>
      </div>
    );
  }

  function ListIcon() {
    const put = usePanel();
    return (
      <span className={ICON_CLASS} style={ICON_BOX}>
        <style>{ICON_RULE}</style>
        {put ? (put.icon() as ReactNode) : null}
      </span>
    );
  }

  // The strip sizes its tab icons itself.
  function StripIcon() {
    const put = usePanel();
    return put ? (put.icon() as ReactNode) : null;
  }

  function TabPanel() {
    const put = usePanel();
    return (
      <>
        <div className={TITLE_CLASS} style={TAB_TITLE}>
          <style>{TITLE_RULE}</style>
          {put ? (put.titleRow() as ReactNode) : null}
        </div>
        <Body />
      </>
    );
  }

  const port: QuickAccessPort = {
    panel(next) {
      panel.set(next);
      return () => {
        if (panel.current() === next) panel.set(undefined);
      };
    },
    subscribeShown: (listener) => shown.subscribe(() => listener(shown.current())),
  };
  return {
    port,
    titleView: <TitleRow />,
    content: <Body />,
    icon: <ListIcon />,
    /** Whether a body is on screen now. */
    shown: () => shown.current(),
    /** The document a body on screen draws in, or none while the panel is away. */
    page: (): Document | undefined => [...showing][0]?.ownerDocument,
    /** The same panel as the own tab shows it. */
    tab: {
      title: () => panel.current()?.title ?? NAME,
      icon: <StripIcon />,
      panel: () => <TabPanel />,
    },
  };
}
