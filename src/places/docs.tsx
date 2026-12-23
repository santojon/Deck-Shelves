// The documentation's lines that name the loader's other plugins and the theme loader: more items
// in four of the overview's groups, and the text of the two tour steps that name them.
import type { ReactNode } from "react";
import { useReading } from "./reading";
import type { PlaceTexts } from "./texts";

/** An item and the core's item it follows in its group, `start` for the first. */
type Placed = readonly [id: string, after: string];

const OVERVIEW: Readonly<Record<string, readonly Placed[]>> = {
  about_group_v25_new: [["about_feature_external_launchers", "about_feature_light_mode"]],
  about_group_shelves_filters: [
    ["about_feature_online_cloud_play", "about_feature_online_shelves"],
  ],
  about_group_appearance: [["about_feature_dynamic_sizing", "start"]],
  about_group_management: [
    ["about_feature_external_imports", "about_feature_import_export"],
    ["about_feature_unifideck", "about_feature_api"],
  ],
};

const TOUR: Readonly<Record<string, string>> = {
  layout: "showcase_layout_body",
  tools: "showcase_tools_body",
};

function Words(p: { texts: PlaceTexts; id: string }) {
  const t = useReading(p.texts);
  return <>{t(p.id)}</>;
}

/** The edition's items of an overview group, each where it always stood among the core's. */
export const overviewItems = (texts: PlaceTexts, group: string) =>
  (OVERVIEW[group] ?? []).map(([id, after]) => ({
    text: <Words key={id} texts={texts} id={id} />,
    after,
  }));

/** The text of a tour step; none for a step the core words itself. */
export function tourText(texts: PlaceTexts, step: string): ReactNode {
  const id = TOUR[step];
  return id === undefined ? undefined : <Words texts={texts} id={id} />;
}
