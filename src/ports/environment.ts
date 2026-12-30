// The place the core runs in: the loader's name, what the renderer says of the system and the
// language, the language of the client's interface, its clock and time zone, timers, random source
// and digest, and the device's readings.
import type { EnvironmentPort, SystemName } from "@deck-shelves/core";
import type { ClientLocale } from "@open-gaming-tools/steam";

// A Linux user agent that does not name SteamOS is left out: SteamOS does not always name itself.
const SYSTEMS: readonly (readonly [RegExp, SystemName])[] = [
  [/SteamOS/i, "steamos"],
  [/Windows/i, "windows"],
  [/Mac OS X|Macintosh/i, "macos"],
];

export const systemOf = (userAgent: string): SystemName | undefined =>
  SYSTEMS.find(([pattern]) => pattern.test(userAgent))?.[1];

const hex = (bytes: ArrayBuffer) =>
  Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");

type Renderer = Pick<Window, "navigator" | "addEventListener" | "removeEventListener">;
type ClientLanguage = Pick<ClientLocale, "language" | "subscribe">;

// The client names its language at each read: it can be asked before the client has one to name.
const clientLanguageOf = (client: ClientLanguage): EnvironmentPort["clientLanguage"] => ({
  current: () => client.language(),
  subscribe: (listener) => client.subscribe(listener),
});

export function environmentPort(
  renderer: Renderer = window,
  device?: EnvironmentPort["device"],
  client?: ClientLanguage,
): EnvironmentPort {
  return {
    ...(device ? { device } : {}),
    ...(client ? { clientLanguage: clientLanguageOf(client) } : {}),
    label: "Decky Loader",
    system: systemOf(renderer.navigator.userAgent),
    locale: {
      current: () => renderer.navigator.language,
      subscribe(listener) {
        renderer.addEventListener("languagechange", listener);
        return () => renderer.removeEventListener("languagechange", listener);
      },
    },
    clock: {
      now: () => Date.now(),
      offsetMinutes: () => -new Date().getTimezoneOffset(),
      timeZoneName: () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
    timers: {
      set(ms, run) {
        const timer = setTimeout(run, ms);
        return () => clearTimeout(timer);
      },
    },
    random: () => Math.random(),
    randomBytes: (count) => crypto.getRandomValues(new Uint8Array(count)),
    digest: async (text) =>
      hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))),
  };
}
