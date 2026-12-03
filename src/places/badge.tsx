// The row that hides another plugin's badge on the games from outside the store, where that
// plugin's badge can show: beside the core's rows that hide the cards' marks, for every shelf, and
// in a shelf editor's Display tab and a shelf menu's Display group, for that shelf.
import type {
  DraftFields,
  PlaceRows,
  Presentation,
  Reading,
} from "@deck-shelves/core/presentation";
import { ShToggleRow } from "@shelveslabs/ui";
import { type ReactNode, useMemo, useState } from "react";
import { useReading } from "./reading";
import type { PlaceTexts } from "./texts";

interface BadgeProps {
  readonly texts: PlaceTexts;
  /** Whether that plugin's badge can show now. */
  readonly shown: () => boolean;
}

const homeFailed = (facade: Presentation): Reading<boolean> => ({
  current: () => facade.mounts.failure("home") !== undefined,
  subscribe: facade.mounts.subscribe,
});

/** For every shelf; like the core's rows beside it, off in the panel while the Home failed. */
export function BadgeRow(p: BadgeProps & { facade: Presentation; rows: PlaceRows }): ReactNode {
  const t = useReading(p.texts);
  const doc = useReading(p.facade.document);
  const failed = useReading(useMemo(() => homeFailed(p.facade), [p.facade]));
  const [shown] = useState(p.shown);
  if (!shown) return null;
  return p.rows.row(
    "globalHideNonSteamBadge",
    <ShToggleRow
      label={t("hide_non_steam_badge")}
      checked={doc?.globalHideNonSteamBadge === true}
      disabled={failed && !p.rows.column}
      onChange={(on) => void p.facade.preferences.set("globalHideNonSteamBadge", on)}
    />,
  );
}

/** For the shelf the editor holds. */
export function ShelfBadge(p: BadgeProps & { draft: DraftFields }): ReactNode {
  const t = useReading(p.texts);
  const [shown] = useState(p.shown);
  if (!shown) return null;
  return (
    <ShToggleRow
      label={t("hide_non_steam_badge")}
      checked={p.draft.get("hideNonSteamBadge") === true}
      onChange={(on) => p.draft.set("hideNonSteamBadge", on)}
    />
  );
}

/** The shelf's switch in its menu, for the core to draw with its check. */
export const badgeSwitches = (texts: PlaceTexts, shown: () => boolean) =>
  shown() ? [{ field: "hideNonSteamBadge", label: texts.current()("hide_non_steam_badge") }] : [];
