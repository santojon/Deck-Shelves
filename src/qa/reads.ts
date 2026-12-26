// What a measuring tool reads off a development build on QA flags: named readings on the
// client's global object, each a function that answers plain data.
const NAME = "__DECK_SHELVES_QA__";

type Reads = Readonly<Record<string, () => unknown>>;

const readsOn = (scope: object): Reads => (Reflect.get(scope, NAME) as Reads | undefined) ?? {};

/** Puts a reading under `name` on `scope`; the answer takes it away. */
export function qaRead(scope: object, name: string, read: () => unknown): () => void {
  Reflect.set(scope, NAME, { ...readsOn(scope), [name]: read });
  return () => {
    const { [name]: _gone, ...rest } = readsOn(scope);
    Reflect.set(scope, NAME, rest);
  };
}
