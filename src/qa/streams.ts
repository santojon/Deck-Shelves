// The widgets' sources open in a development build, counted where the registry hands a provider
// out: each source is open until the signal it was given ends.
import type { CoreStart } from "@deck-shelves/core/integrations";

type Registry = NonNullable<CoreStart["activation"]>["registry"];
type Context = { readonly signal: AbortSignal };
type Provider = { readonly id: string; readonly data?: (context: Context) => unknown };

/** What is open now: how many sources, and the widgets they are of, by name. */
export type OpenStreams = Readonly<{ open: number; providers: readonly string[] }>;

/** Counts the sources opened through `registry` from here on. */
export function widgetStreams(registry: Registry | undefined): () => OpenStreams {
  const open = new Map<AbortSignal, string>();
  const made = new WeakMap<object, unknown>();

  function opened(provider: Provider, { signal }: Context): void {
    open.set(signal, provider.id);
    signal.addEventListener("abort", () => open.delete(signal), { once: true });
  }

  // The same entry for the same one, since a provider that changes opens its source again.
  function counted<T extends object>(entry: T & { descriptor: unknown }): T {
    const provider = entry.descriptor as Provider;
    const { data } = provider;
    if (!data) return entry;
    const known = made.get(entry) ?? {
      ...entry,
      descriptor: {
        ...provider,
        data: (context: Context) => {
          opened(provider, context);
          return data.call(provider, context);
        },
      },
    };
    made.set(entry, known);
    return known as T;
  }

  if (registry) {
    const find = registry.find.bind(registry);
    const counting: typeof find = (...asked) => {
      const entry = find<never>(...asked);
      return entry && asked[0] === "widgetProvider" ? counted(entry) : entry;
    };
    Object.assign(registry, { find: counting });
  }
  return () => ({ open: open.size, providers: [...open.values()].sort() });
}
