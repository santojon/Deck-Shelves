// The edition's parts of the Diagnostics section: the client's version, the themes, the loader's
// plugins and the backend's core in the core's software block, then which of the parties the
// plugin works with run now. Read when the section opens and at each press of its refresh.
import { ShTile, ShTileGrid, ShValueRow } from "@shelveslabs/ui";
import { useEffect, useState } from "react";
import { BookmarkIcon, PuzzleIcon, SideNavIcon, StackIcon, WandIcon } from "../components/icons";
import { PARTIES, PARTY_TEXTS, type PartyId } from "./parties";
import { useReading } from "./reading";
import {
  backendText,
  type DiagnosticReadings,
  listText,
  type Readings,
  steamText,
} from "./readings";
import type { PlaceTexts } from "./texts";

const ICONS: Readonly<Record<PartyId, typeof PuzzleIcon>> = {
  loader: PuzzleIcon,
  themes: WandIcon,
  tabs: SideNavIcon,
  cloud: StackIcon,
  badges: BookmarkIcon,
};

// The section's own card, so the parties read as part of it.
const CARD = "ds-diag-card";

// One line of six slots for the five parties: each tile keeps one width on any screen, and the
// slot left over stays empty instead of a tile stretching across the row.
const GRID = "ds-diag-parties";
const GRID_RULE = `.sh-tile-grid.${GRID} { grid-template-columns: repeat(6, minmax(0, 1fr)); }`;

interface DiagnosticsProps {
  readonly readings: DiagnosticReadings;
  readonly texts: PlaceTexts;
  /** The section's refresh presses since it opened: each one reads again. */
  readonly refreshes: number;
}

function useRead(readings: DiagnosticReadings, refreshes: number): Readings | undefined {
  const [read, setRead] = useState<Readings>();
  useEffect(() => {
    let alive = true;
    readings.read().then(
      (next) => alive && setRead(next),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [readings, refreshes]);
  return read;
}

/** The lines in the core's software block, after the system's. */
export function SoftwareLines(p: DiagnosticsProps) {
  const t = useReading(p.texts);
  const read = useRead(p.readings, p.refreshes);
  if (!read) return null;
  return (
    <>
      <ShValueRow label={t("diag_steam")} value={steamText(read)} focusable />
      <ShValueRow label={t("diag_theme")} value={read.theme} focusable />
      <ShValueRow label={t("diag_plugins")} value={listText(read.plugins)} focusable />
      <ShValueRow
        label={t("diag_backend")}
        value={backendText(read.versions, (values) => t("diag_backend_mismatch", values))}
        focusable
      />
    </>
  );
}

/** The card of the parties, after the software block. */
export function Parties(p: DiagnosticsProps) {
  const t = useReading(p.texts);
  const read = useRead(p.readings, p.refreshes);
  if (!read) return null;
  return (
    <div className={CARD}>
      <div className={`${CARD}__title`}>
        <PuzzleIcon size={13} />
        {t("diag_integrations")}
      </div>
      <style>{GRID_RULE}</style>
      <ShTileGrid className={GRID} label={t("diag_integrations")}>
        {PARTIES.map((id) => {
          const Icon = ICONS[id];
          return (
            <ShTile
              key={id}
              title={t(PARTY_TEXTS[id])}
              icon={<Icon size={16} />}
              selected={read.parties[id]}
            />
          );
        })}
      </ShTileGrid>
    </div>
  );
}
