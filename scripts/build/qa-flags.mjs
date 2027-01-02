// The QA harness flags a development build takes from `DS_QA_*` variables. A production build
// takes none, so its bundle carries no harness code. docs/qa-manual.md says what each one does.
export const QA_FLAGS = [
  "FORCE_FIRST_RUN",
  "FRESH_INSTALL",
  "FORCE_QAM_ERROR",
  "FORCE_SHELF_ERROR",
  "FORCE_HOME_CRASH",
  "FORCE_REPLACE_FAILED",
  "FORCE_ALL_SHELVES_HIDE_RECENTS",
  "FORCE_ALL_SHELVES_SHOW_RECENTS",
  "FORCE_ALL_SHELVES_HIDE_HOME_TABS",
  "FORCE_ALL_SHELVES_SHOW_HOME_TABS",
  "FULL_PAGE",
  "FORCE_HIDDEN_SHELF",
  "SMART_SHELVES_FIXTURE",
  "SMART_SURPRISE_ME",
  "SAVED_FILTERS_FIXTURE",
  "STRESS_FIXTURE",
  "LONG_ROW",
  "WIDGETS",
  "ALERTS_FIXTURE",
  "SAMPLE_YEAR",
  "REWIND_DAY",
  "REWIND_EMPTY",
  "LEVEL",
  "LOCALE",
  "DEVELOPER",
  "LOG_LINES",
  "UPDATE_AVAILABLE",
  "NATIVE_SECTIONS",
  "OVERLAY",
  "LIBRARY_ACCESS",
  "FORCE_TABMASTER",
  "FORCE_UNIFIDECK",
  "FORCE_NONSTEAMBADGES",
];

const PREFIX = "DS_QA_";

function flagOf(name) {
  const flag = name.slice(PREFIX.length);
  if (!QA_FLAGS.includes(flag)) throw new Error(`${name} is not a QA flag`);
  return flag;
}

/** The flags set in `env`, by name without the prefix; an unknown one stops the build. */
export function qaFlags(env, mode) {
  if (mode === "production") return {};
  const set = Object.entries(env).filter(([name, value]) => name.startsWith(PREFIX) && value);
  return Object.fromEntries(set.map(([name, value]) => [flagOf(name), value]));
}
