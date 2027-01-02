"""The backend's declaration of every top-level field, and the sanitizer that every document the
backend stores, returns, restores or imports passes through."""

import copy
from collections.abc import Callable
from typing import Any

from .entities import (
    read_account_record,
    read_actions,
    read_alert,
    read_bindings,
    read_flag_map,
    read_profile,
    read_starter_apply,
    read_tombstones,
    saved_filter_reader,
    saved_smart_filter_reader,
)
from .game_lists import ranked_list, read_tag_list
from .shelves import shelf_reader, smart_shelf_reader
from .table import FIELDS
from .trees import CONDITIONS, EARLIER_TREES, Trees
from .values import (
    is_number,
    keep_unknown,
    read_clock,
    read_flag,
    read_id_list,
    read_one_of,
    read_text,
    read_texts,
    read_whole,
)
from .visibility import read_tree
from .widgets import read_widget_places, read_widget_row

FieldRead = Callable[[Any, dict[str, Any]], Any]

# The version the renderer's migrations produce. The sanitizer applies the one migration that runs
# on every load in both places, and leaves a newer document's shelves as that version wrote them;
# a document below it keeps the earlier line's filter trees, which the renderer converts.
SCHEMA_VERSION = 3

FLAGS = (
    "enabled",
    "hideRecents",
    "recentsReplaceSource",
    "hideHomeTabs",
    "shelfHeroBackground",
    "gameContextMenuEnabled",
    "recommendationWhyOnCard",
    "recommendationWhyInMenu",
    "recommendationWhyInHero",
    "globalMatchNativeSize",
    "globalHighlightFirst",
    "globalHighlightAll",
    "globalHighlightRandom",
    "globalEnableLogo",
    "globalEnableIcon",
    "globalEnableDescription",
    "globalDescriptionBelowLogo",
    "globalLogoBelowShelf",
    "globalFullPageShelf",
    "globalSingleHero",
    "globalHideStatusLine",
    "globalHideNewBadge",
    "globalHideDiscountBadge",
    "globalHideCompatIcons",
    "globalHideNonSteamBadge",
    "globalHideShelfTitle",
    "globalHideGameNames",
    "globalHideInstallIndicator",
    "globalHideSeeMore",
    "globalHideRefreshCard",
    "globalDedupeByName",
    "globalHeroEnabled",
    "globalGameInfoAbove",
    "globalFriendsPlayingOverlay",
    "globalFriendsPlayingOverlayRecent",
    "contextSearchEnabled",
    "contextSearchKeyboardEnabled",
    "contextSearchOnEnter",
    "sideNavEnabled",
    "smartShelvesEnabled",
    "smartShelvesAtBottom",
    "smartSurpriseMe",
    "alertsEnabled",
    "updateNotifyEnabled",
    "betaChannelEnabled",
    "verboseLoggingEnabled",
    "devModeEnabled",
    "debugOverlayEnabled",
    "debugOverlayVertical",
    "debugOverlayFps",
    "debugOverlayStats",
    "debugOverlayPerShelf",
    "debugOverlayOutlines",
    "debugOverlayFocus",
    "debugOverlayTransparent",
    "onlineFeaturesEnabled",
    "onlineWishlistEnabled",
    "onlinePriceSortEnabled",
    "onlinePrivacyAccepted",
    "onlineMetadataEnabled",
    "onlineHideOwnedGames",
    "onlineHideOwnedNonSteam",
    "onlineHideOwnedNonSteamCloud",
    "forceThemeCss",
    "ownQamTabEnabled",
    "showcaseModeEnabled",
    "showcaseRandomize",
    "showcaseStopOnInteraction",
    "showcasePanCards",
    "unifiedListEnabled",
    "lightModeEnabled",
    "advancedModeEnabled",
    "templateSuggestionsEnabled",
    "removalSuggestionsEnabled",
    "offlineModeEnabled",
    "profileTriggersEnabled",
    "autoCollapseEnabled",
    "notificationsDisabled",
    "showcaseSeen",
    "setupWizardSeen",
    "cardActionShortcutsEnabled",
    "screensaverShelvesEnabled",
    "screensaverShelvesIncludeScreenshots",
    "screensaverOnlineScreenshotsEnabled",
    "screensaverLogoEnabled",
    "screensaverLogoAtTop",
    "screensaverLogoOnScreenshots",
    "screensaverDescriptionEnabled",
    "screensaverDescriptionAboveLogo",
    "cloudSyncEnabled",
    "cloudSyncKeepLatestOnly",
    "historyEnabled",
    "rewindSeasonalEntry",
    "rewindReducedMotion",
    "nativeIntegrationsEnabled",
)

NUMBERS = (
    "globalDescriptionScale",
    "globalLogoSize",
    "globalLogoTopOffset",
    "globalDescriptionHeight",
    "globalDescriptionLogoGap",
    "smartSurpriseMeCount",
    "showcaseStartAfterSeconds",
    "showcaseDwellSeconds",
    "showcaseCardsPerShelf",
    "showcaseCardDwellSeconds",
    "screensaverIdleBackupAcSec",
    "screensaverIdleBackupBatterySec",
    "screensaverStartAfterSeconds",
    "screensaverDwellSeconds",
    "screensaverLogoSize",
    "screensaverLogoOffset",
    "screensaverShelfBatchSize",
    "screensaverDescriptionLogoGap",
    "recoveryWarnMegabytes",
)

CHOICES = (
    "globalLogoPosition",
    "globalDescriptionPosition",
    "globalIconVerticalAlign",
    "globalShelfTitlePosition",
    "globalGameNamePosition",
    "globalPlaytimePosition",
    "discountBadgeMode",
    "discountBadgeFocusMode",
    "debugOverlayCorner",
    "screensaverLogoPosition",
    "contextSearchLook",
)

TEXTS = ("updateNotifyDismissedVersion", "activeProfileName")
TEXT_LISTS = (
    "showcaseShelfIds",
    "qamHiddenToggles",
    "qamHiddenSections",
    "allShelvesOrder",
    "notificationsDisabledAreas",
)
ID_LISTS = ("nativeIntegrationAreas", "nativeIntegrationsConsented")
CLOCKS = (
    "schemaVersion",
    "cloudSyncLastSyncedAt",
    "preferencesUpdatedAt",
    "hiddenFilterSwitchedAt",
)


def _each(names: tuple[str, ...], read: FieldRead) -> dict[str, FieldRead]:
    return dict.fromkeys(names, read)


def _list(read: Callable[[Any], Any]) -> FieldRead:
    def read_list(value: Any, _rule: dict[str, Any]) -> list[Any] | None:
        if not isinstance(value, list):
            return None
        return [item for item in map(read, value) if item is not None]

    return read_list


def _field_readers(trees: Trees) -> dict[str, FieldRead]:
    return {
        **_each(FLAGS, lambda value, _rule: read_flag(value)),
        **_each(NUMBERS, read_whole),
        **_each(CHOICES, lambda value, rule: read_one_of(value, rule.get("values"))),
        **_each(TEXTS, lambda value, rule: read_text(value, rule.get("maxLength"))),
        **_each(TEXT_LISTS, read_texts),
        **_each(ID_LISTS, read_id_list),
        **_each(CLOCKS, lambda value, _rule: read_clock(value)),
        "featureToggles": read_flag_map,
        "integrationsEnabled": read_flag_map,
        "syncTombstones": read_tombstones,
        "listsOrderedAt": read_tombstones,
        "buttonBindings": read_bindings(True),
        "keyboardBindings": read_bindings(False),
        "buttonBindingsDisabled": read_actions,
        "keyboardBindingsDisabled": read_actions,
        "factoryProfileTrigger": lambda value, _rule: read_tree(value),
        "lastSetupApply": read_starter_apply,
        "accountSettings": read_account_record,
        "shelves": _list(shelf_reader(trees)),
        "smartShelves": _list(smart_shelf_reader(trees)),
        "widgetRows": _list(read_widget_row),
        "widgetPlaces": lambda value, _rule: read_widget_places(value),
        "savedFilters": _list(saved_filter_reader(trees)),
        "savedSmartFilters": _list(saved_smart_filter_reader(trees)),
        "alerts": _list(read_alert),
        "profiles": _list(read_profile),
        "pinnedGames": ranked_list("pinnedGames"),
        "gameQueue": ranked_list("gameQueue"),
        "gameTags": read_tag_list,
    }


DECLARED = _field_readers(CONDITIONS)
EARLIER_DECLARED = _field_readers(EARLIER_TREES)
# The account's copy alone says these; a version that did not know them kept them in the document.
OF_THE_COPY = ("syncEarlierCopiesKept", "syncClockLift")
NOT_KEPT = {**DECLARED, **dict.fromkeys(OF_THE_COPY)}


def defaults() -> dict[str, Any]:
    """The document of a fresh device: every field the table gives a default."""
    return {
        name: copy.deepcopy(rule["default"]) for name, rule in FIELDS.items() if "default" in rule
    }


def _recent_tab_as_filter(shelves: list[dict[str, Any]]) -> None:
    for shelf in shelves:
        source = shelf.get("source")
        if (
            isinstance(source, dict)
            and source.get("type") == "tab"
            and source.get("tab") == "recent"
        ):
            shelf["source"] = {"type": "filter", "filter": {"sort": "recent"}}


def sanitize(document: Any) -> dict[str, Any]:
    """The document as the backend keeps it. Never raises; an input that is not an object gives
    the defaults."""
    raw = document if isinstance(document, dict) else {}
    version = read_clock(raw.get("schemaVersion")) or 0
    declared = EARLIER_DECLARED if version < SCHEMA_VERSION else DECLARED
    out: dict[str, Any] = {}
    for name, read in declared.items():
        rule = FIELDS.get(name, {})
        value = read(raw.get(name), rule)
        if value is None and "default" in rule:
            value = copy.deepcopy(rule["default"])
        if value is not None:
            out[name] = value
    keep_unknown(raw, out, NOT_KEPT)
    version = out.get("schemaVersion", 0)
    if is_number(version) and version <= SCHEMA_VERSION:
        _recent_tab_as_filter(out["shelves"])
    return out
