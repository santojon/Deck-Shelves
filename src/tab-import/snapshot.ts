// A plan as the core's snapshot of shelves: what its import adds after the shelves there, with
// the report beside them in the user's language.
import type { Translate } from "@deck-shelves/core/presentation";
import type { Note } from "./filters";
import type { Plan } from "./shelves";

const words = (t: Translate, notes: readonly Note[]) =>
  notes.map((note) => t(note.key, note.values));

/** Every shelf of a plan, and each note as the user reads it. */
export function snapshotOf(plan: Plan, t: Translate) {
  const report = Object.fromEntries(plan.shelves.map((s) => [s.id, words(t, s.notes)]));
  return {
    deckShelvesSnapshot: 1,
    state: { shelves: plan.shelves.map((s) => s.shelf) },
    report: { file: words(t, plan.notes), shelves: report },
  };
}
