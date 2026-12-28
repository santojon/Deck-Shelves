import { afterEach, describe, expect, it, vi } from "vitest";
import { environmentPort, systemOf } from "../../ports/environment";

afterEach(() => vi.useRealTimers());

function renderer(language = "pt-BR", userAgent = "Mozilla/5.0 (X11; Linux x86_64)") {
  const target = new EventTarget();
  return {
    navigator: { language, userAgent } as Navigator,
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    change: () => target.dispatchEvent(new Event("languagechange")),
  };
}

describe("the environment", () => {
  it("names the system only when the user agent does", () => {
    expect(systemOf("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe("windows");
    expect(systemOf("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe("macos");
    expect(systemOf("Mozilla/5.0 (X11; Linux x86_64; SteamOS/3.7.13)")).toBe("steamos");
    expect(systemOf("Mozilla/5.0 (X11; Linux x86_64)")).toBeUndefined();
  });

  it("says where the plugin runs and reads the renderer's clock and digest", async () => {
    const environment = environmentPort(renderer());
    expect(environment.label).toBe("Decky Loader");
    expect(environment.system).toBeUndefined();
    expect(Number.isFinite(environment.clock.now())).toBe(true);
    expect(environment.clock.offsetMinutes?.()).toBe(-new Date().getTimezoneOffset());
    expect(environment.randomBytes?.(16)).toHaveLength(16);
    expect(await environment.digest?.("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("names the renderer's time zone as IANA does", () => {
    vi.stubEnv("TZ", "Asia/Tokyo");
    expect(environmentPort(renderer()).clock.timeZoneName?.()).toBe("Asia/Tokyo");
    vi.unstubAllEnvs();
  });

  it("gives the renderer's language and tells its changes until stopped", () => {
    const window = renderer("pt-BR");
    const { locale } = environmentPort(window);
    const heard = vi.fn();
    const stop = locale?.subscribe(heard);
    expect(locale?.current()).toBe("pt-BR");
    window.change();
    stop?.();
    window.change();
    expect(heard).toHaveBeenCalledTimes(1);
  });

  it("reads the client's language at each ask and tells its changes until stopped", () => {
    const listening = new Set<() => void>();
    const named: { language?: string } = {};
    const client = {
      language: () => named.language,
      subscribe(listener: () => void) {
        listening.add(listener);
        return () => listening.delete(listener);
      },
    };
    const { clientLanguage } = environmentPort(renderer("en-US"), undefined, client);
    const heard = vi.fn();
    const stop = clientLanguage?.subscribe(heard);
    expect(clientLanguage?.current()).toBeUndefined();
    named.language = "pt-BR";
    for (const tell of listening) tell();
    expect(clientLanguage?.current()).toBe("pt-BR");
    expect(heard).toHaveBeenCalledTimes(1);
    stop?.();
    expect(listening.size).toBe(0);
  });

  it("names no language of the client where no reader of it is given", () => {
    expect(environmentPort(renderer()).clientLanguage).toBeUndefined();
  });

  it("runs a timer once, unless it is cancelled first", () => {
    vi.useFakeTimers();
    const { timers } = environmentPort(renderer());
    const ran = vi.fn();
    timers.set(100, ran);
    timers.set(100, ran)();
    vi.advanceTimersByTime(100);
    expect(ran).toHaveBeenCalledTimes(1);
  });
});
