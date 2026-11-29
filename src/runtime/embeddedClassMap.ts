import classMap from './classmap.json';
import { findClassModule } from './host/decky';

type ClassTable = Record<string, unknown> | undefined;

const named = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

// The classes the client still names are read from this client; the shipped ones stand for the rest.
function liveClasses(): Record<string, string | undefined> {
  const card = findClassModule((m: any) => !!named(m?.LibraryItemBox) && !!named(m?.Draggable)) as ClassTable;
  const row = findClassModule((m: any) => !!named(m?.BasicGameCarousel) && !!named(m?.CarouselGameLabel)) as ClassTable;
  return {
    nativeCard: named(card?.LibraryItemBox),
    nativeCardInner: named(card?.Draggable),
    nativeCardFocusable: named(card?.BasicMode),
    nativeCardOverlay: named(card?.LibraryItemOverlayOuterArea),
    scrollGrid: named(row?.BasicGameCarousel),
    nativeCardWrapper: named(row?.BasicGameCarouselItemMediaContainer),
    nativeLabelOuter: named(row?.CarouselGameLabelWrapper),
    nativeLabelInner: named(row?.CarouselGameLabel),
  };
}

export function shippedClass(key: string): string | undefined {
  return named((classMap as Record<string, unknown>)[key]);
}

try {
  const map: Record<string, string> = { ...(classMap as Record<string, string>) };
  try {
    for (const [key, value] of Object.entries(liveClasses())) if (value) map[key] = value;
  } catch {}
  if (Object.keys(map).length) {
    try { (globalThis as any).__DS_CLASS_MAP = map; } catch {}
    try { globalThis.localStorage && globalThis.localStorage.setItem('ds_class_map', JSON.stringify(map)); } catch {}
  }
} catch (e) {
}
