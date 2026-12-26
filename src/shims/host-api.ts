// The loader's globals, read here alone. The plugin takes its entry, the call to its backend and
// the page routes from the loader; the rest the loader lends is read only where the steam package,
// the UI library and the plugin's own code have nothing.
import { isObject, memberOf, methodOf } from "../ports/shape";
import { accessed } from "../qa/library-access";
import { logWarn } from "../runtime/logger";

const NAME = "Deck Shelves";
// The loader attaches these after this module runs, so each is read when it is needed.
const LIBRARY_GLOBALS = ["DFL", "deckyFrontendLib"];
const API_INIT = "__DECKY_SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED_deckyLoaderAPIInit";

let given: unknown;
let connected: unknown;

const scopes = (): unknown[] => [globalThis, memberOf(globalThis, "window")];

/** The loader's UI library, as its global holds it. */
export function lentLibrary(): unknown {
  const library = scopes()
    .flatMap((scope) => LIBRARY_GLOBALS.map((name) => memberOf(scope, name)))
    .find((found) => found !== undefined && found !== null);
  // A development build on its QA flag counts each read of the library, or refuses it.
  return __QA_ON__ ? accessed(library) : library;
}

function connectedApi(): unknown {
  if (connected) return connected;
  const init = memberOf(memberOf(globalThis, "window") ?? globalThis, API_INIT);
  try {
    connected = methodOf(init, "connect")?.(1, NAME);
  } catch (error) {
    logWarn("RUNTIME", "failed to connect to the loader", String(error));
  }
  return connected;
}

export function definePlugin(factory: (api: unknown) => unknown) {
  return function pluginEntry(api?: unknown) {
    if (api) given = api;
    return factory(given ?? connectedApi() ?? lentLibrary());
  };
}

// The older form wraps the answer in `{ result }`; the newer one answers it as it is.
const unwrapped = (answer: unknown): unknown =>
  isObject(answer) && "result" in answer ? answer.result : answer;

// No arguments are sent as {}, one as it is (named arguments), several wrapped.
function payloadOf(args: readonly unknown[]): unknown {
  if (args.length === 0) return {};
  return args.length === 1 ? args[0] : { args };
}

export async function call(method: string, ...args: unknown[]): Promise<unknown> {
  const older = methodOf(given, "callPluginMethod");
  if (older) return unwrapped(await older(method, payloadOf(args)));
  const direct = methodOf(given, "call");
  if (direct) return await direct(method, payloadOf(args));
  const newer = methodOf(connectedApi(), "call");
  if (newer) return await newer(method, ...args);
  throw new Error(`Deck Shelves: backend not ready for ${method}`);
}

/** The router hook the entry was called with, else the library's. */
export const routerHookOf = (api: unknown): unknown =>
  memberOf(api, "routerHook") ?? memberOf(lentLibrary(), "routerHook");

// What lends a member: the entry's object, the connected one, then the library.
const lenders = (): unknown[] => [given, connectedApi(), lentLibrary()];

/** Shows a toast through the loader's toaster and gives what it answers; throws where the loader
 *  has no toaster. */
export function lentToast(toast: unknown): unknown {
  const toaster = lenders()
    .map((lender) => memberOf(lender, "toaster"))
    .find((found) => methodOf(found, "toast") !== undefined);
  const show = methodOf(toaster, "toast");
  if (!show) throw new Error("the loader has no toaster");
  return show(toast);
}

const pickerOf = (lender: unknown) =>
  methodOf(lender, "openFilePicker") ?? methodOf(memberOf(lender, "filePicker"), "openFilePicker");

/** Opens the loader's file picker with the arguments it takes. */
export async function lentPick(...args: unknown[]): Promise<unknown> {
  const pick = lenders().map(pickerOf).find((found) => found !== undefined);
  if (!pick) throw new Error("Deck Shelves: the loader has no file picker");
  return await pick(...args);
}
