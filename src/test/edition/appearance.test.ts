import { describe, expect, it, vi } from "vitest";
import { appearancePort } from "../../ports/appearance";

type Readers = Parameters<typeof appearancePort>[0];
type Answer = boolean | undefined;

// A stand-in for one of the client's readers: an answer the test sets, told to whoever listens.
function reader(read: "present" | "reduced") {
  const listening = new Set<(answer: Answer) => void>();
  const state: { answer: Answer } = { answer: undefined };
  return {
    [read]: () => state.answer,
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
});
