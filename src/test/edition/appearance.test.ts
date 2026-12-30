import { describe, expect, it, vi } from "vitest";
import { appearancePort } from "../../ports/appearance";

type Readers = Parameters<typeof appearancePort>[0];
type Answer = boolean | undefined;

// A stand-in for one of the client's readers: an answer the test sets, told to whoever listens.
function reader(read: "present" | "reduced") {
  const listening = new Set<(answer: Answer) => void>();
  const state: { answer: Answer } = { answer: undefined };
  const asked = vi.fn(() => state.answer);
  return {
    [read]: asked,
    asked,
    subscribe(listener: (answer: Answer) => void) {
      listening.add(listener);
      return () => listening.delete(listener);
    },
    listening,
    set(answer: Answer) {
      state.answer = answer;
      for (const tell of listening) tell(answer);
    },
  };
}

function client() {
  const theme = reader("present");
  const motion = reader("reduced");
  return { theme, motion, port: appearancePort({ theme, motion } as unknown as Readers) };
}

describe("the client's appearance", () => {
  it("says whether a theme is on as the client's reader does, unknown included", () => {
    const { theme, port } = client();
    expect(port.theme?.current()).toBeUndefined();
    theme.set(true);
    expect(port.theme?.current()).toBe(true);
    theme.set(false);
    expect(port.theme?.current()).toBe(false);
  });

  it("says whether less motion was asked for as the client's reader does, unknown included", () => {
    const { motion, port } = client();
    expect(port.reducedMotion?.current()).toBeUndefined();
    motion.set(false);
    expect(port.reducedMotion?.current()).toBe(false);
    motion.set(true);
    expect(port.reducedMotion?.current()).toBe(true);
  });

  it("tells each answer's changes until stopped, with nothing passed along", () => {
    const { theme, motion, port } = client();
    const heard = vi.fn();
    const stops = [port.theme?.subscribe(heard), port.reducedMotion?.subscribe(heard)];
    theme.set(true);
    motion.set(true);
    expect(heard.mock.calls).toEqual([[], []]);
    for (const stop of stops) stop?.();
    expect(theme.listening.size + motion.listening.size).toBe(0);
    theme.set(false);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("answers with what was last told while somebody listens, and reads the client again after", () => {
    const { theme, port } = client();
    theme.set(false);
    const stops = [port.theme?.subscribe(vi.fn()), port.theme?.subscribe(vi.fn())];
    theme.asked.mockClear();
    expect([port.theme?.current(), port.theme?.current()]).toEqual([false, false]);
    theme.set(true);
    expect(port.theme?.current()).toBe(true);
    stops[0]?.();
    expect(port.theme?.current()).toBe(true);
    expect(theme.asked).not.toHaveBeenCalled();
    stops[1]?.();
    port.theme?.current();
    expect(theme.asked).toHaveBeenCalledTimes(1);
  });

  it("has the new answer when the listener hears it, and asks on while it is unknown", () => {
    const { motion, port } = client();
    const seen: Answer[] = [];
    const stop = port.reducedMotion?.subscribe(() => seen.push(port.reducedMotion?.current()));
    motion.set(true);
    motion.set(undefined);
    expect(seen).toEqual([true, undefined]);
    motion.asked.mockReturnValueOnce(false);
    expect(port.reducedMotion?.current()).toBe(false);
    stop?.();
  });
});
