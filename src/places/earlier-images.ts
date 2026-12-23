// The store's art the 3.4 line kept in the renderer's cache storage. This line keeps its own in a
// box of its own, so that one is let go at the start and from the caches section.
const BOX = "ds-images-v1";

type Boxes = Pick<CacheStorage, "has" | "open" | "delete">;

const boxesIn = (scope: object): Boxes | undefined => (scope as { caches?: Boxes }).caches;

// Opening a box that is not there makes it, so it is asked for first.
async function kept(boxes: Boxes): Promise<readonly Response[]> {
  if (!(await boxes.has(BOX))) return [];
  return (await boxes.open(BOX)).matchAll();
}

const bytesOf = (response: Response) => Number(response.headers.get("content-length")) || 0;

/** The earlier line's box of art: its size, as the store's answers said, and its removal. */
export function earlierImages(scope: object = globalThis) {
  const boxes = boxesIn(scope);
  return {
    async size(): Promise<number> {
      const answers = boxes ? await kept(boxes).catch(() => []) : [];
      return answers.reduce((total, response) => total + bytesOf(response), 0);
    },
    /** Lets the box go; whether there was one. */
    clear: async (): Promise<boolean> => (boxes ? boxes.delete(BOX).catch(() => false) : false),
  };
}
