// The loader is not there in a test process: the plugin's calls fail and nothing is lent.
export async function call(_method: string, ..._args: unknown[]): Promise<unknown> {
  throw new Error("@host/api call() is stubbed in tests; mock the caller");
}
export const definePlugin = (factory: (api: unknown) => unknown) => factory;
export const routerHookOf = (_api: unknown): unknown => undefined;
export const lentLibrary = (): unknown => undefined;
export const lentToast = (_toast: unknown): unknown => undefined;
export async function lentPick(): Promise<unknown> {
  return undefined;
}
