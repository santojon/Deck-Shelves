import { useSyncExternalStore } from "react";
import { getLastUpdateCheck, subscribeUpdateCheck } from "../../core/updateNotifier";
import { getCurrentSettings, subscribeSettings } from "../../store/settingsStore";
import { getMountFailed, subscribeMountFailed } from "../../runtime/homePatch";
import { getRecentsReplaceFailed, subscribeRecentsReplaceFailed } from "../../runtime/recentsReplace";
import { isSafeModeActive, subscribeSafeMode } from "../../runtime/safeMode";
import { isReplaceFailedForced } from "../../qa/harness";

export type PanelNotice = "error" | "warning" | "update";

// The colour of each notice box in the panel; the dot on the plugin's icon takes the same one.
export const PANEL_NOTICE_COLOR: Record<PanelNotice, string> = { error: "#f87171", warning: "#fbbf24", update: "#4a90e2" };

// An update the panel's notice would offer: found by the last check, notices on, that version not dismissed.
export function isUpdatePending(): boolean {
  const result = getLastUpdateCheck();
  if (!result?.hasUpdate || !result.latestVersion) return false;
  const settings = getCurrentSettings();
  return settings?.updateNotifyEnabled !== false && settings?.updateNotifyDismissedVersion !== result.latestVersion;
}

// The notice the panel shows for the user to act on, the most serious first.
export function panelNotice(): PanelNotice | null {
  if (getMountFailed() || getRecentsReplaceFailed() || isReplaceFailedForced()) return "error";
  if (isSafeModeActive()) return "warning";
  return isUpdatePending() ? "update" : null;
}

const SOURCES = [subscribeMountFailed, subscribeRecentsReplaceFailed, subscribeSafeMode, subscribeUpdateCheck, subscribeSettings];

function subscribe(listener: () => void): () => void {
  const offs = SOURCES.map((source) => source(listener));
  return () => { for (const off of offs) off(); };
}

// Never starts a check of its own: it follows what the start and the panel already keep.
export function usePanelNotice(): PanelNotice | null {
  return useSyncExternalStore(subscribe, panelNotice, panelNotice);
}
