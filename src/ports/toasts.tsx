// The plugin's own toasts, drawn with the UI library in an element of the plugin's: on the panel
// while it is open, else on the client's controller window, at the corner where the client shows
// its own. One shows at a time, the newer in place of the older, and none takes input.
import { ShProvider, ShToast, ShToastStack } from "@shelveslabs/ui";
import { libraryCss } from "@shelveslabs/ui/css-text";
import type { ReactNode } from "react";
import { methodOf } from "./shape";

const PLUGIN_ID = "io.github.shelveslabs.deck-shelves";
const NAME = "Deck Shelves";
const MARK = "data-ds-toast";
const SHOWN_MS = 5_000;
const BOX: Partial<CSSStyleDeclaration> = {
  position: "fixed",
  right: "16px",
  bottom: "48px",
  width: "312px",
  zIndex: "10000",
  pointerEvents: "none",
};

export interface ToastLook {
  readonly title?: string;
  readonly body?: string;
  readonly icon: ReactNode;
}

export interface ToastPlaces {
  /** The document to draw in now, or none. */
  readonly page: () => Document | undefined;
  /** Makes a React root in an element; undefined on a client that gives no way to. */
  readonly rootIn: (host: Element) => unknown;
}

function Toast({ look }: { readonly look: ToastLook }) {
  return (
    <ShProvider pluginId={PLUGIN_ID} css={libraryCss}>
      <ShToastStack>
        <ShToast icon={look.icon} sender={NAME} title={look.title} body={look.body} />
      </ShToastStack>
    </ShProvider>
  );
}

interface Showing {
  readonly host: HTMLElement;
  readonly root: unknown;
  readonly timer: ReturnType<typeof setTimeout>;
}

export function ownToasts(places: ToastPlaces) {
  let showing: Showing | undefined;
  const clear = () => {
    if (!showing) return;
    clearTimeout(showing.timer);
    methodOf(showing.root, "unmount")?.();
    showing.host.remove();
    showing = undefined;
  };
  // An element of the plugin's in the page, with a root drawn in it; none without either.
  const drawn = (page: Document, look: ToastLook) => {
    const host = page.createElement("div");
    host.setAttribute(MARK, "");
    Object.assign(host.style, BOX);
    page.body.append(host);
    const root = places.rootIn(host);
    const render = methodOf(root, "render");
    if (render) render(<Toast look={look} />);
    else host.remove();
    return render ? { host, root } : undefined;
  };
  return {
    /** Shows the toast; false where there is no page or no root to draw it in. */
    show(look: ToastLook, durationMs = SHOWN_MS): boolean {
      const page = places.page();
      if (!page?.body) return false;
      clear();
      const made = drawn(page, look);
      if (made) showing = { ...made, timer: setTimeout(clear, durationMs) };
      return made !== undefined;
    },
    stop: clear,
  };
}
