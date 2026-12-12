// The QA flags this build was made with, by name without the `DS_QA_` prefix. A production build
// has none, and `__QA_ON__` is false there, so no harness code reaches its bundle.
export type QaFlags = Readonly<Record<string, string | undefined>>;

export const QA_FLAGS: QaFlags = __QA__;

const PARTY_FLAGS: Readonly<Record<string, string>> = {
  tabs: "FORCE_TABMASTER",
  cloud: "FORCE_UNIFIDECK",
  badges: "FORCE_NONSTEAMBADGES",
};

/** A party's presence as its flag forces it, `present` or `absent`; undefined without one. */
export function forcedParty(id: string, flags: QaFlags = QA_FLAGS): boolean | undefined {
  const name = PARTY_FLAGS[id];
  const value = name ? flags[name] : undefined;
  return value === undefined ? undefined : value === "present";
}
