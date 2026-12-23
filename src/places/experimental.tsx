// The edition's row at the start of the Experimental section: the own Quick Access tab while this
// copy holds it. The tab comes and goes as the option changes.
import type { PlaceRows, Presentation, Reading } from "@deck-shelves/core/presentation";
import { ShToggleRow } from "@shelveslabs/ui";
import { type ReactNode, useMemo } from "react";
import { useReading } from "./reading";
import type { PlaceTexts } from "./texts";

type Doc = Readonly<Record<string, unknown>>;

export interface ExperimentalProps {
  readonly facade: Presentation;
  readonly rows: PlaceRows;
  readonly texts: PlaceTexts;
}

const tabHeld = (facade: Presentation): Reading<boolean> => ({
  current: () => facade.copies.holds("ownTab"),
  subscribe: (listener) => facade.copies.subscribe(listener),
});

function OwnTab(p: ExperimentalProps): ReactNode {
  const t = useReading(p.texts);
  const doc: Doc = useReading(p.facade.document) ?? {};
  const held = useReading(useMemo(() => tabHeld(p.facade), [p.facade]));
  if (!held) return null;
  const change = (on: boolean) => void p.facade.preferences.set("ownQamTabEnabled", on);
  return p.rows.row(
    "ownQamTabEnabled",
    <ShToggleRow
      label={t("own_qam_tab_enabled")}
      description={t("own_qam_tab_enabled_desc")}
      checked={doc.ownQamTabEnabled === true}
      onChange={change}
    />,
  );
}

export function Experimental(p: ExperimentalProps) {
  return <OwnTab {...p} />;
}
