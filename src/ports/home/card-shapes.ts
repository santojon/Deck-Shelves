// Hears the client's cards change shape once they were read: another program can give them another
// shape with the Home open. A card out of the layout, as in a hidden row, tells nothing.
const shapeOf = (card: HTMLElement) => `${card.offsetWidth}x${card.offsetHeight}`;
// A theme can widen a card in a transition: a shape counts once it is the same for this long.
const AT_REST_MS = 200;
const outOfLayout = (card: HTMLElement) => card.offsetWidth === 0 && card.offsetHeight === 0;

/** Follows the cards last read, and calls `changed` when one has another shape or left the page. */
export function cardShapes(changed: () => void) {
  let shapes = new Map<HTMLElement, string>();
  let sizes: ResizeObserver | undefined;
  let resting: ReturnType<typeof setTimeout> | undefined;

  const isOther = (card: HTMLElement) =>
    !card.isConnected || (!outOfLayout(card) && shapes.get(card) !== shapeOf(card));

  const atRest = () => {
    if (Array.from(shapes.keys()).some(isOther)) changed();
  };

  const heard = () => {
    clearTimeout(resting);
    resting = setTimeout(atRest, AT_REST_MS);
  };

  const stop = () => {
    clearTimeout(resting);
    sizes?.disconnect();
    sizes = undefined;
    shapes = new Map();
  };

  function observe(cards: readonly HTMLElement[]): void {
    const Sizes = cards[0]?.ownerDocument.defaultView?.ResizeObserver;
    sizes = Sizes && new Sizes(heard);
    for (const card of cards) sizes?.observe(card);
  }

  const followed = (cards: readonly HTMLElement[]) =>
    cards.length === shapes.size && cards.every((card) => shapes.has(card));

  return {
    /** The cards as they are now; those already followed are not observed anew. */
    follow(cards: readonly HTMLElement[]): void {
      const isNew = !followed(cards);
      if (isNew) stop();
      shapes = new Map(cards.map((card) => [card, shapeOf(card)]));
      if (isNew) observe(cards);
    },
    stop,
  };
}
