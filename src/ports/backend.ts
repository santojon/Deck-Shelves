// The core's backend calls, through the loader to the plugin's Python process.
import {
  BackendError,
  type BackendFailure,
  type BackendPort,
  type Logger,
} from "@deck-shelves/core";
import type { Loader } from "./loader";
import { memberOf } from "./shape";

// Past the longest wait the core gives a call itself, so only a call nobody else times ends here.
export const CEILING_MS = 60_000;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

// The seam says so while the loader has offered no call yet.
const failureOf = (message: string): BackendFailure =>
  /backend not ready/i.test(message) ? "not-ready" : "failed";

function within<T>(ms: number, answer: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new BackendError("timed-out")), ms);
  });
  return Promise.race([answer, late]).finally(() => clearTimeout(timer));
}

export function backendPort(call: Loader["call"]): BackendPort {
  const failing = (error: unknown): never => {
    const message = messageOf(error);
    throw new BackendError(failureOf(message), message);
  };
  // No `on`: the loader's backend sends this plugin no event.
  return { call: (method, args) => within(CEILING_MS, call(method, args).catch(failing)) };
}

/** The backend's calls, with `forget` told once it erased the plugin's data: the cards' measures
 *  kept in the renderer's storage go too. */
export function erasing(port: BackendPort, forget: () => void): BackendPort {
  return {
    ...port,
    async call(method, args) {
      const answer = await port.call(method, args);
      if (method === "erase_all_data" && memberOf(answer, "ok") === true) forget();
      return answer;
    },
  };
}

/** The core in the bundle, and the one the backend said it runs: `null` when it could not say. */
export interface BackendVersions {
  readonly bundle: string;
  readonly backend?: string | null;
}

/** The backend's method that names the core it runs. */
export const CORE_VERSION_METHOD = "core_version";

export const mismatchText = (versions: BackendVersions) =>
  `the backend runs core ${versions.backend ?? "of another build"}, the plugin core ${versions.bundle}`;

/**
 * The backend's calls, once its core is the bundle's. Until the backend has said which core it runs,
 * each call asks first; any other answer holds every call at not ready, with the reason.
 */
export function checkedBackend(port: BackendPort, bundle: string, log: Logger) {
  let backend: string | null | undefined;
  let asking: Promise<void> | undefined;

  const settle = (answer: unknown) => {
    backend = typeof answer === "string" ? answer : null;
    if (backend !== bundle)
      log.warn(`Backend calls are held: ${mismatchText({ bundle, backend })}`);
  };
  // A backend not up yet, or slow, is asked again on the next call; one without the method is
  // of another build.
  const unsaid = (error: unknown) => {
    if (error instanceof BackendError && error.reason !== "failed") throw error;
    settle(undefined);
  };
  const ask = () => {
    asking ??= port
      .call(CORE_VERSION_METHOD)
      .then(settle, unsaid)
      .finally(() => {
        asking = undefined;
      });
    return asking;
  };
  async function matched(): Promise<void> {
    if (backend === undefined) await ask();
    if (backend !== bundle) throw new BackendError("not-ready", mismatchText({ bundle, backend }));
  }

  const checked: BackendPort = {
    call: (method, args) => matched().then(() => port.call(method, args)),
  };
  return { port: checked, versions: (): BackendVersions => ({ bundle, backend }) };
}
