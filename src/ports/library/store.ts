// What the store says of an app, as the client keeps it on the overview: the store's features by
// their ids, the play modes and the VR support they amount to, and the store's tags.
import type { LibraryApp } from "@deck-shelves/core";
import type { AppOverview, AppStore, ClientTexts } from "@open-gaming-tools/steam";
import { textFor } from "../../client/texts";

// The store's own ids for an app's features, which stay the same across languages.
const PLAY_MODES: Readonly<Record<string, readonly number[]>> = {
  single: [2],
  multi: [1],
  coop: [9, 38, 39, 48],
  online: [27, 36, 38],
  any: [1, 9, 27, 36, 38, 39, 48, 49],
  // On the same screen only: LAN, online and remote play are not local.
  local: [24, 37, 39],
  local_coop: [39],
  local_versus: [37],
};
const VR_ONLY = [401];
const VR_SUPPORTED = [402, 31];
// The features a condition's own choices name, besides the ones above: controller support,
// achievements, cloud saves, the workshop, remote play together and HDR.
const CHOICES = [18, 22, 23, 28, 30, 44, 61];
/** The features an overview that keeps no list of them is asked for, one at a time. */
export const ASKED = Array.from(
  new Set([...Object.values(PLAY_MODES).flat(), ...VR_ONLY, ...VR_SUPPORTED, ...CHOICES]),
);

// The tokens of the client's own names for the features a condition lists.
const FEATURE_TOKENS: Readonly<Record<string, string>> = {
  1: "#AppDetails_Feature_MultiPlayer",
  2: "#AppDetails_Feature_SinglePlayer",
  9: "#AppDetails_Feature_CoOp",
  18: "#AppDetails_Feature_PartialController",
  22: "#AppDetails_Feature_SteamAchievements",
  23: "#AppDetails_Feature_SteamCloud",
  28: "#AppDetails_Feature_FullController",
  30: "#AppDetails_Feature_SteamWorkshop",
  31: "#AppDetails_Feature_VRSupport",
  44: "#AppDetails_Feature_RemotePlayTogether",
  61: "#AppDetails_Feature_HDR",
};

type StoreFields = Pick<LibraryApp, "storeCategoryIds" | "playModes" | "vr" | "storeTags">;

// Without a VR feature the overview says nothing, so the store's catalog can still say.
function vrOf(has: (id: number) => boolean): string | undefined {
  if (VR_ONLY.some(has)) return "only";
  return VR_SUPPORTED.some(has) ? "supported" : undefined;
}

// An overview that tells no feature, not even by being asked, has none of these fields.
function featuresOf(overview: AppOverview): Omit<StoreFields, "storeTags"> {
  if (!overview.storeCategories) return {};
  const held = new Set(overview.storeCategories);
  const has = (id: number) => held.has(id);
  const modes = Object.entries(PLAY_MODES).filter(([, ids]) => ids.some(has));
  return {
    storeCategoryIds: Array.from(held, String),
    playModes: modes.map(([mode]) => mode),
    vr: vrOf(has),
  };
}

/** The reader of an overview's store fields; a tag's name is asked of the client once. */
export function storeFieldsOf(apps: AppStore) {
  const names = new Map<number, string | undefined>();
  const nameOf = (tag: number) => {
    if (!names.has(tag)) names.set(tag, apps.tagName(tag));
    return names.get(tag);
  };
  // A tag is matched by its id or by its name in the client's language: the ids, then the names.
  const tagsOf = (overview: AppOverview) => {
    const tags = overview.storeTags ?? [];
    const named = tags.map((tag) => nameOf(tag) ?? String(tag));
    return tags.length === 0 ? undefined : Array.from(new Set([...tags.map(String), ...named]));
  };
  return (overview: AppOverview): StoreFields => ({
    ...featuresOf(overview),
    storeTags: tagsOf(overview),
  });
}

/** The client's own names of the store's features, by the feature's id. */
export function featureNamesOf(texts: ClientTexts): Record<string, string> {
  const named = Object.entries(FEATURE_TOKENS).map(([id, token]) => [id, textFor(texts, token)]);
  return Object.fromEntries(named.filter(([, name]) => name !== undefined));
}

/** The client's text for a memory card, for a library folder that has no name of its own. */
export const memoryCardName = (texts: ClientTexts): string | undefined =>
  textFor(texts, "#ContentManagement_ExternalMicroSD") ?? textFor(texts, "#Settings_System_SDCard");
