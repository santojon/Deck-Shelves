import { findInReactTree } from "./host/decky";
import { installRecentsRowPatch, type RecentsRowContent, type RecentsRowHooks, type RecentsRowPatch, type RecentsRowReport } from "./recentsRowPatch";
import { getCurrentSettings, subscribeSettings } from "../store/settingsStore";
import { evalVisibility } from "../steam/smartShelves";
import { applyManualOrder, manualResolveLimit } from "../steam";
import { isOnlineSource } from "../domain/sourceUtils";
import { getPlatform } from "./platformContext";
import { subscribeShelfRefresh } from "../core/shelfRefresh";
import { logError, logInfo, logWarn } from "./logger";
import { notify } from "../components/notify";
import { focusNativeRecentsFirstCard, nativeRecentsHoldsFocus } from "../features/sidenav/nativeRecentsRow";
import { getPreferredSteamDocument } from "./steamHost";
import i18next from "i18next";

type PatchHandle = { uninstall?: () => void } | null;

let cachedAppIds: number[] | null = null;
let cachedShelfId: string | null = null;
let cachedTitle: string | null = null;
let resolvePromise: Promise<void> | null = null;
let lastResolveKey = "";
// A thrown resolve is usually a cold-boot race, so retry the same shelf before promoting the next.
let lastFailedShelfId: string | null = null;
let sameShelfRetryCount = 0;
const SAME_SHELF_MAX_RETRIES = 2;
const SAME_SHELF_RETRY_MS = 1200;
let silentPatchFailures = 0;
let overlayFocusedAppId = 0;
let rowPatch: RecentsRowPatch | null = null;
// Overview changes fire constantly while an app runs; unpaced re-renders make focus jump.
let lastItemFocusAt = 0;
let overviewDebounce: ReturnType<typeof setTimeout> | null = null;
let remountTimer: ReturnType<typeof setTimeout> | null = null;
const FOCUS_GUARD_MS = 2000;
const OVERVIEW_DEBOUNCE_MS = 1500;
function clearPacingTimers(): void {
  if (overviewDebounce) { clearTimeout(overviewDebounce); overviewDebounce = null; }
  if (remountTimer) { clearTimeout(remountTimer); remountTimer = null; }
}

const CRASH_WINDOW_MS = 10000;
const CRASH_THRESHOLD = 5;
let crashCount = 0;
let crashWindowStart = 0;
function resetCrashCounter() { crashCount = 0; crashWindowStart = 0; }

export function getOverlayFocusedAppId(): number { return overlayFocusedAppId; }
export function getOverlayFirstCachedAppId(): number { return cachedAppIds?.[0] ?? 0; }

let replaceFailed = false;
let replaceError: string | null = null;
const failedListeners = new Set<() => void>();

export function getRecentsReplaceFailed(): boolean { return replaceFailed; }
export function getRecentsReplaceError(): string | null { return replaceError; }
export function subscribeRecentsReplaceFailed(cb: () => void): () => void {
  failedListeners.add(cb);
  return () => { failedListeners.delete(cb); };
}
export function getRecentsReplaceActiveShelfId(): string | null { return cachedShelfId; }
// Steam drew the row through the patch at least once. A Home that was on screen before the patch draws it
// only when it opens again, and until then the shelf stays in the plugin's area.
let rowApplied = false;
export function isRecentsReplaceInjecting(): boolean {
  if (replaceFailed || !rowApplied) return false;
  const shelf = activeFirstShelf();
  return !!shelf && !!cachedAppIds && cachedAppIds.length > 0;
}
const injectingListeners = new Set<() => void>();
export function subscribeRecentsReplaceInjecting(cb: () => void): () => void {
  injectingListeners.add(cb);
  return () => { injectingListeners.delete(cb); };
}
function notifyInjectingChange() { for (const cb of injectingListeners) { try { cb(); } catch {} } }
export function resetRecentsReplaceFailed(): void {
  replaceFailed = false;
  replaceError = null;
  silentPatchFailures = 0;
  cachedAppIds = null;
  cachedShelfId = null;
  lastResolveKey = "";
  clearPacingTimers();
  resetCrashCounter();
  notifyFailedChange();
  notifyInjectingChange();
}
function notifyFailedChange() { for (const cb of failedListeners) { try { cb(); } catch {} } }
function markReplaceFailed(reason: string) {
  if (replaceFailed) return;
  replaceFailed = true;
  replaceError = reason;
  if (__DEV__) logError("RUNTIME", "recents replace disabled due to error", reason);
  notify("error", { title: i18next.t("recents_replace_error_title"), body: i18next.t("recents_replace_error_desc") });
  notifyFailedChange();
  notifyInjectingChange();
  // Back to Steam's games; deferred because a report can arrive mid-render.
  void Promise.resolve().then(requestRemount);
}

const RENDERABLE_STEAM_APP_TYPES: ReadonlySet<number> = new Set([1, 2, 1073741824]); // Game, Application, Non-Steam Shortcut

const appIdOf = (v: any): number => (typeof v === "number" ? v : Number(v?.appid ?? v?.nAppID));

// The collection's `apps` comes as a Set, an array or a Map-like with `values()`.
function appsIterable(apps: any): Iterable<any> | null {
  if (apps instanceof Set || Array.isArray(apps)) return apps;
  return typeof apps?.values === "function" ? apps.values() : null;
}

function ownedAppsOf(cs: any): any {
  const coll = cs.allAppsCollection ?? cs.allGamesCollection ?? cs.localGamesCollection;
  return coll?.apps;
}

function getOwnedAppIdSet(): Set<number> | null {
  const cs: any = (globalThis as any).collectionStore;
  if (!cs) return null;
  const apps = ownedAppsOf(cs);
  if (!apps) return null;
  const out = new Set<number>();
  try {
    const it = appsIterable(apps);
    if (!it) return null;
    for (const v of it) {
      const id = appIdOf(v);
      if (Number.isFinite(id) && id > 0) out.add(id);
    }
  } catch { return null; }
  return out.size > 0 ? out : null;
}

function validAppIds(ids: number[]): number[] {
  return Array.isArray(ids) ? ids.filter((n) => typeof n === "number" && n > 0) : [];
}

function filterKnownAppIds(ids: number[]): number[] {
  const store: any = (globalThis as any).appStore;
  if (!store || typeof store.GetAppOverviewByAppID !== "function") return [];
  // A non-null owned set is the readiness gate; per-id membership would drop running Proton/runtime apps.
  if (!getOwnedAppIdSet()) return [];
  const out: number[] = [];
  for (const id of ids) {
    try {
      const ov = store.GetAppOverviewByAppID(id);
      if (ov && typeof ov.app_type === "number" && RENDERABLE_STEAM_APP_TYPES.has(ov.app_type)) {
        out.push(id);
      }
    } catch {}
  }
  return out;
}

// Pending-update Proton/runtime apps aren't renderable; show them rather than promote another shelf.
function appStoreKnownIds(ids: number[]): number[] {
  const store: any = (globalThis as any).appStore;
  if (!store || typeof store.GetAppOverviewByAppID !== "function") return [];
  if (!getOwnedAppIdSet()) return [];
  const out: number[] = [];
  for (const id of ids) {
    try { if (store.GetAppOverviewByAppID(id)) out.push(id); } catch {}
  }
  return out;
}

function smartShelfToCandidate(s: any) {
  if (!s) return null;
  return {
    id: s.id,
    title: s.title,
    enabled: s.enabled !== false,
    hidden: !!s.hidden,
    limit: s.limit ?? 20,
    source: {
      type: "smart" as const,
      mode: s.mode,
      filterGroup: s.filterGroup,
      smartParams: s.smartParams,
      refreshIntervalMinutes: s.refreshIntervalMinutes,
    } as any,
    sort: s.sort,
    manualOrder: s.manualOrder,
    manualBaseSort: s.manualBaseSort,
  };
}

function visibleCandidateShelves(): any[] {
  const s = getCurrentSettings();
  if (!s) return [];
  const normals = (s.shelves ?? []).filter((sh: any) => sh.enabled && !sh.hidden && !isOnlineSource(sh.source) && evalVisibility(sh));
  const smartEnabled = s.smartShelvesEnabled === true;
  const smarts = !smartEnabled
    ? []
    : (s.smartShelves ?? [])
        .filter((sm: any) => sm.enabled !== false && !sm.hidden)
        .filter((sm: any) => evalVisibility(sm))
        .map(smartShelfToCandidate)
        .filter(Boolean) as any[];
  return [...normals, ...smarts];
}

export function activeFirstShelf() {
  if (replaceFailed) return null;
  const s = getCurrentSettings();
  if (!s?.enabled || s.hideRecents !== true || s.recentsReplaceSource !== true) return null;
  const candidates = visibleCandidateShelves();
  return candidates[0] ?? null;
}

function shelfKey(shelf: any): string {
  // Every sort field is in the key so edits on the promoted shelf re-run the resolver.
  const sortKey = JSON.stringify(shelf.sort ?? null);
  const reverseKey = JSON.stringify(shelf.sortReverse ?? null);
  const baseSortKey = JSON.stringify(shelf.manualBaseSort ?? null);
  const baseReverseKey = JSON.stringify(shelf.manualBaseSortReverse ?? null);
  const mo = Array.isArray(shelf.manualOrder) ? shelf.manualOrder : [];
  const moKey = `${mo.length}:${mo[0] ?? ''}:${mo[mo.length - 1] ?? ''}`;
  return `${shelf.id}:${JSON.stringify(shelf.source)}:${shelf.limit ?? 20}:${sortKey}:${reverseKey}:${baseSortKey}:${baseReverseKey}:${moKey}`;
}

type ResolveContext = {
  isManual: boolean;
  sort: string | string[] | undefined;
  reverse: boolean | boolean[] | undefined;
  source: any;
  manualOrder: number[] | undefined;
  hiddenAppIds: number[] | undefined;
};

// Filter sources carry their sort inside `source.filter`, so swap it there for this resolve.
function manualResolveSource(shelf: any, manualBaseSort: any): any {
  if (shelf.source?.type !== 'filter') return shelf.source;
  return { ...shelf.source, filter: { ...(shelf.source as any).filter, sort: manualBaseSort ?? 'alphabetical' } };
}

function resolveContextFor(shelf: any): ResolveContext {
  const shelfSort = shelf.sort;
  const manualBaseSort = shelf.manualBaseSort;
  const primaryEffectiveSort = Array.isArray(shelfSort) ? shelfSort[0] : shelfSort;
  const isManual = primaryEffectiveSort === 'manual';
  return {
    isManual,
    sort: isManual ? (manualBaseSort ?? 'alphabetical') : shelfSort,
    reverse: isManual ? shelf.manualBaseSortReverse : shelf.sortReverse,
    source: isManual ? manualResolveSource(shelf, manualBaseSort) : shelf.source,
    manualOrder: shelf.manualOrder,
    hiddenAppIds: shelf.hiddenAppIds?.length ? shelf.hiddenAppIds : undefined,
  };
}

function contentChanged(prevIds: number[] | null, prevShelfId: string | null, shelfId: string, ids: number[]): boolean {
  return prevShelfId !== shelfId || prevIds?.length !== ids.length || !!prevIds?.some((v, i) => v !== ids[i]);
}

// A shelf with no games, or one that keeps failing, hands the row to the next eligible shelf; none left, Steam's games stay.
function resolveNextOrNothing(shelf: any, origin: any): void {
  const candidates = visibleCandidateShelves();
  const next = candidates[candidates.findIndex((sh: any) => sh.id === shelf.id) + 1];
  if (next) { setTimeout(() => scheduleResolve(next, origin), 0); return; }
  const had = !!cachedAppIds?.length;
  cachedAppIds = [];
  cachedShelfId = null;
  if (had) { notifyInjectingChange(); requestRemount(); }
}

// The key stays the first eligible shelf's, the one the row asks for, while a later shelf fills it.
function scheduleResolve(shelf: any, origin: any = shelf) {
  const key = shelfKey(origin);
  if (shelf === origin && key === lastResolveKey && cachedAppIds) return;
  if (resolvePromise) return;
  lastResolveKey = key;
  const platform = getPlatform();
  if (!platform) return;
  const rc = resolveContextFor(shelf);
  const limit = shelf.limit ?? 20;
  resolvePromise = platform
    .resolveShelfAppIds(rc.source, rc.isManual ? manualResolveLimit(limit, rc.manualOrder) : limit, rc.sort, shelf.id, rc.reverse)
    .then((ids: number[]) => rc.isManual ? applyManualOrder(ids, rc.manualOrder, rc.hiddenAppIds) : ids)
    .then((ids: number[]) => {
      const prev = cachedAppIds;
      const prevShelfId = cachedShelfId;
      const valid = validAppIds(ids);
      let finalIds = filterKnownAppIds(valid);
      if (finalIds.length === 0) {
        if (valid.length > 0 && !getOwnedAppIdSet()) {
          // Injecting ids before the collection store is built crashes Steam's collection getter; the tick retries.
          lastResolveKey = "";
          return;
        }
        finalIds = appStoreKnownIds(valid);
        if (finalIds.length === 0) { resolveNextOrNothing(shelf, origin); return; }
      }
      sameShelfRetryCount = 0;
      lastFailedShelfId = null;
      cachedAppIds = finalIds;
      cachedShelfId = shelf.id;
      cachedTitle = shelf.title ?? cachedTitle;
      if (contentChanged(prev, prevShelfId, shelf.id, finalIds)) {
        notifyInjectingChange();
        requestRemount();
      }
    })
    .catch((err) => {
      logWarn("RUNTIME", "resolveShelfAppIds failed", String(err));
      sameShelfRetryCount = lastFailedShelfId === shelf.id ? sameShelfRetryCount + 1 : 1;
      lastFailedShelfId = shelf.id;
      if (sameShelfRetryCount <= SAME_SHELF_MAX_RETRIES) {
        lastResolveKey = "";
        setTimeout(() => scheduleResolve(shelf, origin), SAME_SHELF_RETRY_MS);
        return;
      }
      sameShelfRetryCount = 0;
      lastFailedShelfId = null;
      resolveNextOrNothing(shelf, origin);
    })
    .finally(() => { resolvePromise = null; });
}

// New content replaces the row's tiles; a focused tile that goes away would hand focus to the next shelf.
const REFOCUS_AFTER_RENDER_MS = 300;
function renderKeepingRowFocus(): void {
  let doc: Document | null = null;
  try { doc = getPreferredSteamDocument(); } catch {}
  const held = !!doc && nativeRecentsHoldsFocus(doc);
  safeCall(() => rowPatch?.requestRender());
  if (!held) return;
  setTimeout(() => { try { if (!nativeRecentsHoldsFocus(doc as Document)) focusNativeRecentsFirstCard(doc); } catch {} }, REFOCUS_AFTER_RENDER_MS);
}

// Never re-render while the user is moving through the row, so focus doesn't jump.
function requestRemount() {
  if (Date.now() - lastItemFocusAt > FOCUS_GUARD_MS) { renderKeepingRowFocus(); return; }
  if (remountTimer) return;
  remountTimer = setTimeout(() => { remountTimer = null; requestRemount(); }, FOCUS_GUARD_MS);
}

function safeCall(fn: any): void {
  try { fn?.(); } catch {}
}

function shouldShowFeatured(shelf: any, s: any): boolean {
  return !!(shelf.highlightFirst || shelf.highlightAll || s?.globalHighlightFirst || s?.globalHighlightAll);
}

function findRecentsTitleNode(scope: any): any | null {
  try {
    return findInReactTree(scope, (x: any) => x?.props && typeof x.props.children === "string" && x.props.children.trim().length > 0) ?? null;
  } catch { return null; }
}

function setRecentsTitle(scope: any, title: string): void {
  if (!title) return;
  const node = findRecentsTitleNode(scope);
  if (node) { try { node.props.children = title; } catch {} }
}

function rowContent(): RecentsRowContent | null {
  const shelf = activeFirstShelf();
  if (!shelf) return null;
  if (!cachedAppIds?.length) { scheduleResolve(shelf); return null; }
  return {
    appIds: cachedAppIds.slice(0, Math.max(1, shelf.limit ?? 20)),
    title: cachedTitle ?? shelf.title ?? "",
    largeFirstTile: shouldShowFeatured(shelf, getCurrentSettings()),
  };
}

function onRowTileFocus(appId: number): void {
  lastItemFocusAt = Date.now();
  overlayFocusedAppId = appId;
}

function onRowReport(report: RecentsRowReport): void {
  if (report.kind === "applied") {
    silentPatchFailures = 0;
    // Reported from inside Steam's render, so the listeners hear it afterwards.
    if (!rowApplied) { rowApplied = true; queueMicrotask(notifyInjectingChange); }
    return;
  }
  if (report.kind === "error") { markReplaceFailed(report.detail); return; }
  silentPatchFailures++;
  if (silentPatchFailures >= 10) markReplaceFailed(report.detail);
}

const rowHooks: RecentsRowHooks = {
  getContent: rowContent,
  writeTitle: setRecentsTitle,
  onTileFocus: onRowTileFocus,
  onReport: onRowReport,
};

// Errors from our namespace with known store signatures flip the kill switch.
function isOurCrashFingerprint(msg: string): boolean {
  if (!msg) return false;
  if (msg.includes("Cannot read properties of undefined") && msg.includes("values")) return true;
  // Steam's collection getter throws before the store hydrates; match on the stack to avoid over-catching.
  if (msg.includes("SystemCollectionIdToName") || msg.includes("recentAppsCollection")) return true;
  // React error #301: maximum update depth.
  if (msg.includes("Minified React error #301")) return true;
  if (msg.includes("Maximum update depth")) return true;
  return false;
}

function extractErrorMessage(evt: any): string {
  const e = evt || {};
  // Only the stack names the collection getter; the message is a generic "reading 'get'".
  const cands = [e.error?.message, e.message, e.reason?.message, e.reason];
  for (const c of cands) if (c) return `${String(c)}\n${String(e.error?.stack ?? e.reason?.stack ?? "")}`;
  return "";
}

function installGlobalErrorTrap() {
  try {
    const handler = (evt: any) => {
      if (!isRecentsReplaceInjecting()) return;
      const msg = extractErrorMessage(evt);
      if (!isOurCrashFingerprint(msg)) return;
      const now = Date.now();
      if (now - crashWindowStart > CRASH_WINDOW_MS) { crashCount = 0; crashWindowStart = now; }
      crashCount++;
      if (crashCount >= CRASH_THRESHOLD) markReplaceFailed(msg.slice(0, 160));
    };
    (globalThis as any).addEventListener?.("error", handler, true);
    (globalThis as any).addEventListener?.("unhandledrejection", handler, true);
    return () => {
      try {
        (globalThis as any).removeEventListener?.("error", handler, true);
        (globalThis as any).removeEventListener?.("unhandledrejection", handler, true);
      } catch {}
    };
  } catch { return () => {}; }
}

function reResolveActiveShelf(): void {
  const shelf = activeFirstShelf();
  if (shelf) { lastResolveKey = ""; scheduleResolve(shelf); }
}

function subscribeAppOverviewChanges(onChange: () => void): (() => void) | null {
  try {
    const client: any = (globalThis as any).SteamClient;
    const reg = client?.Apps?.RegisterForAppOverviewChanges?.(() => {
      if (overviewDebounce) clearTimeout(overviewDebounce);
      overviewDebounce = setTimeout(() => { overviewDebounce = null; onChange(); }, OVERVIEW_DEBOUNCE_MS);
    });
    return reg?.unregister ? () => reg.unregister() : null;
  } catch { return null; }
}

// Fires when collections finish populating on cold boot or an app is installed or removed.
function subscribeCollectionChanges(onChange: () => void): (() => void) | null {
  try {
    const cs: any = (globalThis as any).collectionStore;
    if (!cs || typeof cs.on !== "function") return null;
    cs.on("change", onChange);
    return () => { try { cs.off?.("change", onChange); } catch {} };
  } catch { return null; }
}

function subscribeResumeFromSuspend(onResume: () => void): (() => void) | null {
  try {
    const client: any = (globalThis as any).SteamClient;
    const reg = client?.System?.RegisterForOnResumeFromSuspend?.(onResume);
    return reg?.unregister ? () => reg.unregister() : null;
  } catch { return null; }
}

export function installRecentsReplace(routerHook: any): PatchHandle {
  const handle = installRecentsRowPatch(routerHook, rowHooks);
  if (!handle) { logInfo("RUNTIME", "recents row unavailable"); return null; }
  rowPatch = handle;

  const uninstallErrorTrap = installGlobalErrorTrap();

  const unsubSettings = subscribeSettings(() => {
    const shelf = activeFirstShelf();
    if (!shelf) {
      const hadData = !!cachedAppIds?.length;
      cachedAppIds = null; cachedShelfId = null; cachedTitle = null; lastResolveKey = "";
      if (hadData) { notifyInjectingChange(); requestRemount(); }
      return;
    }
    if (shelfKey(shelf) !== lastResolveKey) {
      cachedAppIds = null; cachedShelfId = null; lastResolveKey = "";
      notifyInjectingChange();
      scheduleResolve(shelf);
    }
  });

  const unsubApp = subscribeAppOverviewChanges(reResolveActiveShelf);

  // The promoted shelf needs the same refresh signal the regular shelves react to.
  const unsubShelfRefresh = subscribeShelfRefresh(reResolveActiveShelf);

  // The first ~80s are covered because the collection store can take that long on a cold boot.
  const bootstrapTimers: ReturnType<typeof setTimeout>[] = [];
  const tryResolve = () => {
    if (replaceFailed || (cachedAppIds && cachedAppIds.length > 0)) return;
    const shelf = activeFirstShelf();
    if (!shelf) return;
    lastResolveKey = "";
    scheduleResolve(shelf);
  };
  for (const d of [300, 1000, 2500, 5000, 10000, 20000, 40000, 80000]) {
    bootstrapTimers.push(setTimeout(tryResolve, d));
  }

  const unsubColl = subscribeCollectionChanges(reResolveActiveShelf);
  const resumeUnsub = subscribeResumeFromSuspend(() => {
    if (replaceFailed) return;
    cachedAppIds = null; lastResolveKey = "";
    setTimeout(tryResolve, 2000);
  });

  const periodicTimer = setInterval(tryResolve, 90 * 1000);

  logInfo("RUNTIME", "installed");

  return {
    uninstall() {
      safeCall(() => handle.uninstall());
      if (rowPatch === handle) rowPatch = null;
      safeCall(unsubSettings);
      safeCall(unsubApp);
      safeCall(unsubColl);
      safeCall(unsubShelfRefresh);
      safeCall(uninstallErrorTrap);
      safeCall(resumeUnsub);
      clearInterval(periodicTimer);
      for (const t of bootstrapTimers) { try { clearTimeout(t); } catch {} }
      clearPacingTimers();
      cachedAppIds = null; cachedShelfId = null; cachedTitle = null;
      lastResolveKey = ""; overlayFocusedAppId = 0;
      sameShelfRetryCount = 0; lastFailedShelfId = null;
      rowApplied = false;
      notifyInjectingChange();
    },
  };
}
