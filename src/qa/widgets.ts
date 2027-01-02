// The Home's widgets a development build shows, a set at a time. Every set has the same one shelf,
// so two builds differ only in the widgets they draw, and `none` is the Home without any.
type Doc = Record<string, unknown>;

/** The widgets drawn in the row of types, by the name after the plugin's own prefix. */
export const TYPES = [
  "play-time",
  "keep-playing",
  "on-sale",
  "game-of-the-day",
  "back-after-a-while",
  "never-started",
  "draw",
  "library",
  "sessions",
  "month",
  "countdown",
  "last-alert",
  "clock",
  "battery",
  "downloading",
  "recent-achievements",
  "nearly-there",
  "rare-achievements",
  "friends-playing",
  "playing-now",
  "screenshots",
  "storage",
] as const;

const SIZES = ["1x1", "2x1", "2x2", "card", "featured", "square", "half-square"] as const;
const LOW = ["1x1", "2x1", "card", "featured", "half-square"] as const;

type Name = (typeof TYPES)[number] | "decoration" | "shelf-numbers";
type Size = (typeof SIZES)[number];

// One with nothing to show keeps its place, so it can be told from one that is not drawn.
const widget = (id: string, name: Name, size: Size, more: Doc = {}): Doc => ({
  id: `qa-${id}`,
  provider: `deck-shelves.${name}`,
  place: "row",
  size,
  whenEmpty: "reserve",
  ...more,
});

const text = (id: string, size: Size, more: Doc = {}) =>
  widget(id, "decoration", size, { card: { text: size }, ...more });
const space = (id: string, size: Size) => widget(id, "decoration", size, { card: {} });

const stacked = (id: string, size: Size, more: Doc = {}) => [
  widget(`${id}-over`, "clock", size, more),
  widget(`${id}-under`, "library", size, { ...more, under: `qa-${id}-over` }),
];

const row = (id: string, title: string, widgets: readonly Doc[]): Doc => ({
  id: `qa-widgets-${id}`,
  title,
  unlimited: true,
  widgets,
});

const among = (position: number): Doc => ({ place: "shelf", position });

// The widgets whose text fills a low frame, each at the sizes that leave it the least room.
const NOTES = ["draw", "friends-playing", "downloading"] as const;
const LARGE = "large-text";
const LARGE_TEXT = "15px";

/** The style of the row in a larger letter, which only the set that has it brings. */
export const largeText = (value: string | undefined): string =>
  value?.split(",").includes(LARGE)
    ? `[data-shelfid="qa-widgets-${LARGE}"] .sh-widget.sh-widget { --sh-widget-em: ${LARGE_TEXT}; }`
    : "";

interface WidgetSet {
  readonly rows?: readonly Doc[];
  /** The widgets on the shelf itself. */
  readonly shelf?: readonly Doc[];
}

const SETS: Readonly<Record<string, WidgetSet>> = {
  none: {},
  types: {
    rows: [row("types", "Widgets of each type", TYPES.map((name) => widget(name, name, "2x1")))],
    shelf: [widget("shelf-numbers", "shelf-numbers", "1x1", { place: "chip" })],
  },
  sizes: { rows: [row("sizes", "A widget at each size", SIZES.map((size) => widget(`size-${size}`, "library", size)))] },
  stacks: { rows: [row("stacks", "Stacked widgets", LOW.flatMap((size) => stacked(`stack-${size}`, size)))] },
  squares: {
    rows: [
      row(
        "squares",
        "Widgets at 2x2",
        TYPES.map((name) => widget(`square-${name}`, name, "2x2")),
      ),
    ],
  },
  [LARGE]: {
    rows: [
      row(
        LARGE,
        "Larger text",
        NOTES.flatMap((name) => LOW.map((size) => widget(`large-${name}-${size}`, name, size))),
      ),
    ],
  },
  decoration: {
    rows: [
      row(
        "decoration",
        "Decoration, with a space after each",
        SIZES.flatMap((size) => [text(`text-${size}`, size), space(`space-${size}`, size)]),
      ),
    ],
  },
  mixed: {
    shelf: [
      widget("among-games", "library", "2x1", among(2)),
      text("text-among-games", "card", among(4)),
      ...stacked("stack-among-games", "card", among(6)),
    ],
  },
};

/** The sets the flag names, with commas between them. */
export function widgetSets(value: string): readonly WidgetSet[] {
  return value.split(",").map((name) => {
    const set = Object.hasOwn(SETS, name) ? SETS[name] : undefined;
    if (!set) throw new Error(`DS_QA_WIDGETS takes ${Object.keys(SETS).join(", ")}, not "${name}"`);
    return set;
  });
}

const SHELF: Doc = {
  id: "qa-widgets",
  title: "Installed",
  enabled: true,
  source: { type: "filter", filter: { condition: { filter: "installed" } } },
  sort: "alphabetical",
  limit: 20,
};

/** The settings with the sets on a Home of their own, the widget rows over the shelf. */
export function withWidgets(doc: Doc, value: string): Doc {
  const sets = widgetSets(value);
  const rows = sets.flatMap((set) => set.rows ?? []);
  return {
    ...doc,
    enabled: true,
    shelves: [{ ...SHELF, widgets: sets.flatMap((set) => set.shelf ?? []) }],
    smartShelves: [],
    widgetRows: rows,
    widgetPlaces: undefined,
    unifiedListEnabled: true,
    allShelvesOrder: [...rows.map(({ id }) => id), SHELF.id],
  };
}
