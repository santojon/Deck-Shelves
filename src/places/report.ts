// The problem report's form, and what the edition fills in it for a bug: the client's interface
// mode, the Diagnostics' Safe Mode value and the versions the form asks for, each under the form's
// own field.
import type { ScreensOptions } from "@deck-shelves/core/presentation";

type Report = NonNullable<ScreensOptions["report"]>;
type System = Parameters<NonNullable<Report["fields"]>>[0];

// The form's own options: a value that does not match one exactly is dropped.
const GAME_MODE = "Game Mode (Steam Deck home)";
const BIG_PICTURE = "Big Picture Mode";

const steamOS = (system: System) => system?.isSteamOS ?? /steamos/i.test(system?.name ?? "");

function systemText(system: System): string | undefined {
  if (!system?.name) return undefined;
  const named = system.version ? `${system.name} ${system.version}` : system.name;
  return system.machine ? `${named} (${system.machine})` : named;
}

// A line of the form's versions field, left for the user to fill when there is no value.
const line = (label: string, value: string | undefined) =>
  value ? `${label}: ${value}` : `${label}:`;

function versionsText(system: System, reach: ReportReach): string {
  return [
    line("Plugin (and stable or beta)", `${reach.version()} (${reach.beta() ? "beta" : "stable"})`),
    line("OS and version", systemText(system)),
    line("Steam client", reach.client()),
    line("Decky Loader", undefined),
  ].join("\n");
}

export interface ReportReach {
  /** The version the screens show. */
  readonly version: () => string;
  /** Whether the user takes the pre-releases. */
  readonly beta: () => boolean;
  /** The client's version, as last read. */
  readonly client: () => string | undefined;
}

export function reportOf(address: string, reach: ReportReach): Report {
  return {
    address,
    fields: (system, safeMode) => ({
      steam_mode: steamOS(system) ? GAME_MODE : BIG_PICTURE,
      safe_mode: safeMode,
      versions: versionsText(system, reach),
    }),
  };
}
