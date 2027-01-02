# Manual QA

The checklist I run on a real device before a release, on a Steam client that
runs ES modules. Unit tests cover the pure logic; everything here depends on
Steam's live UI and has to be checked by hand.

## Prerequisites

- Decky Loader installed
- Plugin sent to the Deck (`pnpm run deck:send`; see [development.md](./development.md))
- At least 5 games in the library, some favorited, some installed, and one
  non-Steam shortcut

---

## 1. Plugin Enable / Disable

| # | Scenario | Expected |
|---|----------|----------|
| 1.1 | Plugin toggle OFF → shelves section visible, global toggles and smart shelves hidden | Only the main toggle and shelf list visible |
| 1.2 | Plugin toggle OFF → no shelves injected on Home screen | Native Home unchanged |
| 1.3 | Plugin toggle ON → shelves appear on Home within ~2s | Shelves render below recents |
| 1.4 | Plugin toggle ON → global toggles section appears in QAM | "Apply globally" section visible |
| 1.5 | Plugin toggle ON → smart shelves toggle appears in QAM | Smart Shelves section visible |
| 1.6 | Toggle OFF while shelves visible → shelves disappear from Home | Native Home restored |

---

## 2. Shelf Management

| # | Scenario | Expected |
|---|----------|----------|
| 2.1 | Create shelf via "+" → template picker opens | Modal with templates displayed |
| 2.2 | Select blank template → edit modal opens directly | The shelf editor with an empty shelf |
| 2.3 | Create shelf with filter (Favorites) → shelf appears on Home | Games filtered correctly |
| 2.4 | Hide shelf via the row menu → shelf disappears from Home | Shelf shows grayed in QAM |
| 2.5 | Show shelf via the row menu → shelf reappears on Home | Shelf active again |
| 2.6 | Delete shelf → confirmation modal; confirm → removed | Shelf gone from QAM and Home |
| 2.7 | Move shelf up/down via QAM → order changes on Home | Order matches QAM |
| 2.7a | QAM shelf list with a controller: A on a shelf name grabs it; D-pad up/down moves it one place (stops at the ends); A saves | The row keeps Steam's own highlight, no extra frame or hint; while grabbed, Steam's button bar shows Move up / Move down (D-pad), Save Order (A) and Cancel (B); order saved once, Home follows; focus stays on the moved row |
| 2.7b | Same, then B instead of A | Row goes back, nothing saved, the panel stays open, focus stays on the row |
| 2.7c | Hold-drag a row with touch or a mouse | The dragged row is dimmed; order saved on release |
| 2.8 | Edit shelf title → title updates on Home row header | New title rendered |
| 2.9 | Edit shelf limit → card count changes | Number of cards changes |
| 2.10 | In Steam's library, press ≡ on an installed game, a game that is not installed and a non-Steam shortcut | "Add to shelf" appears once in each menu, just before Properties |
| 2.11 | Right after Steam starts, open the first game menu from the library and keep it open for a few seconds | "Add to shelf" stays in the menu |
| 2.12 | Right after Steam starts, with Steam's recent games row shown, move down to a shelf card and press ≡ once | The game menu opens at that first press, with the shelf's actions; B closes it and the focus is back on the card |

---

## 3. Navigation (D-pad)

| # | Scenario | Expected |
|---|----------|----------|
| 3.1 | D-pad DOWN from last item in "Recently Played" → first shelf card gains focus | Bridge fires correctly |
| 3.2 | D-pad UP from first shelf card → focus returns to native section above | UP bridge fires correctly |
| 3.3 | D-pad LEFT/RIGHT at shelf edge → no wrap-around to another app | Edge blocked |
| 3.4 | `hideHomeTabs=true` + D-pad DOWN from last shelf → focus stops; no wrap to first shelf | No wrap-around |
| 3.5 | `hideHomeTabs=false` + at last item of native tab content + D-pad DOWN → focus stops | No wrap-around |
| 3.6 | `hideHomeTabs=false` + navigate DOWN from recents into shelves → correct | Bridge still works for top siblings |
| 3.7 | Full-page shelf, hero and background off, D-pad LEFT/RIGHT across a shelf (`DS_QA_FULL_PAGE`) | The row keeps its vertical place |
| 3.8 | Rewind card on the Home (`DS_QA_REWIND_DAY`): D-pad DOWN from the search field, DOWN again, then UP twice | Card's first button, then the first recents tile (first shelf card with recents hidden), then back |
| 3.9 | Rewind card (`DS_QA_REWIND_DAY`) over each first row: the client's large art, recents shown and hidden, a full-page shelf, a logo shelf, the normal layout | Its ground up to the screen's top behind the search field, its content right below it, above the row's art; a row as tall as the large art (the client's recents, a full-page shelf, the shelf in the recents' place with the large art or a theme's) that it would push past the screen's foot stays in place; any other row it would push past the foot has its label under the card and its cards whole, from the card's foot to above the screen's foot; a row that fits is as far from the card as it is from the search field without it; any move onto the card brings the page to its top |
| 3.10 | Recents hidden, no Rewind card: D-pad DOWN from the search field, DOWN again, then UP twice | First shelf card, the next row, back to the first shelf, then the search field |

---

## 4. Global Toggles

| # | Scenario | Expected |
|---|----------|----------|
| 4.1 | `matchNativeSize=true` → card dimensions match native Recents cards | Same height/width as native |
| 4.2 | `highlightFirst=true` → first card of every shelf renders as landscape featured | Wide card at left edge |
| 4.3 | `hideStatusLine=true` → status text hidden on all shelf cards | No "Play" / "Install" text |
| 4.4 | `hideNewBadge=true` → "NEW" badge hidden on all shelf cards | No badge shown |
| 4.5 | `hideCompatIcons=true` → Deck compat icons hidden on all cards | No compat indicator |
| 4.6 | Global toggles hidden when `enabled=false` | Section gone from QAM |
| 4.7 | `globalHideShelfTitle=true` → all shelf title rows hidden; cards row stays expanded | No collapsible title; cards always visible |
| 4.8 | `globalHideGameNames=true` → game name labels hidden on every card | Card art only, no name beneath |
| 4.9 | `globalHideInstallIndicator=true` → install/download/update/play icons hidden in status line; playtime still visible | Only the playtime text remains in `.ds-card-status` |
| 4.10 | Per-shelf override: enable `hideShelfTitle` / `hideGameNames` / `hideInstallIndicator` on one shelf only → other shelves unaffected | Per-shelf toggle wins over global=false; global=true wins over per-shelf=false |

---

## 5. Hide Recents

| # | Scenario | Expected |
|---|----------|----------|
| 5.1 | `hideRecents=true` → native Recently Played section hidden | Section not visible on Home |
| 5.2 | `hideRecents=true` + `heroBackground=true` → focused card shows background art | Hero art visible |
| 5.3 | `hideRecents=true` + `recentsReplaceSource=true` → the native Recents row shows the first shelf's games and title | First shelf uses native styles |
| 5.4 | `hideRecents=false` → sub-toggles (hero, replace-source) hidden in QAM | Only visible when hideRecents is on |
| 5.5 | Focus on the native Recents row, hide it from the Quick Access panel, show it again, close the panel | Focus on the first recents tile, the row in view |

---

## 6. Hide Home Tabs

| # | Scenario | Expected |
|---|----------|----------|
| 6.1 | `hideHomeTabs=true` → Home tab bar (What's New, Friends, Recommended…) hidden | Tabs not visible |
| 6.2 | `hideHomeTabs=false` → tabs visible and navigable | Tabs work normally |
| 6.3 | `hideHomeTabs=true` → D-pad DOWN from last shelf stops | Focus does not wrap |

---

## 7. Smart Shelves

| # | Scenario | Expected |
|---|----------|----------|
| 7.1 | `smartShelvesEnabled=false` → smart shelves section not shown in QAM | Section hidden |
| 7.2 | `enabled=false` → smart shelves toggle not shown at all | Even toggle hidden |
| 7.3 | Add smart shelf → the create picker lists the smart templates by category (online-only ones hidden while online features are off) | Picker shown |
| 7.4 | Smart shelf with no results → not rendered on Home | Shelf invisible (null render) |
| 7.5 | Smart shelf with results → rendered on Home between standard shelves | Appears in correct position |
| 7.6 | `smartShelvesAtBottom=true` → smart shelves appear below standard shelves | Order respected |
| 7.7 | `smartSurpriseMe=true` → manual list hidden, system picks templates | No manual list in QAM |
| 7.8 | `smartSurpriseMe=true` + count=0 → system decides count | Variable shelf count |
| 7.9 | Daily Pick shelf → same result throughout the day | Stable within the local day; changes at local midnight |
| 7.10 | Edit smart shelf → sort override + filterGroup + smartParams + refreshIntervalMinutes round-trip after save/reload | Persisted; applied on next render |
| 7.11 | Refreshable smart shelf (`random_pick`, `time_of_day`, `spare_time`, `recently_played`) shows Refresh card at end | Trailing card with refresh icon |
| 7.12 | Click Refresh card → spin animation runs once + shelf re-resolves | The shelf resolves again; a random order stays until the plugin restarts |
| 7.13 | Deterministic smart shelf (e.g. `daily_pick`, `deck_picks`) → no trailing card at all | Row ends at last game |
| 7.14 | Non-smart shelf with `sort=random` → Refresh card at end | Same as smart refreshable |
| 7.15 | Click Refresh on `sort=random` shelf → shelf re-resolves | The random order stays until the plugin restarts |

---

## 8. Import / Export

| # | Scenario | Expected |
|---|----------|----------|
| 8.1 | Export → JSON file saved to Downloads | Valid JSON, all shelves included |
| 8.2 | Import valid JSON → shelves replaced with imported set | QAM and Home reflect import |
| 8.4 | Import JSON with unknown fields → no crash, extra fields ignored | Graceful parse |
| 8.5 | Reset All → confirmation modal; confirm → settings cleared | QAM empty, Home clean |

---

## 9. CSS Loader themes

| # | Scenario | Expected |
|---|----------|----------|
| 9.1 | ArtHero active + `hideRecents=false` → plugin shelves not affected by ArtHero | Own styling preserved |
| 9.2 | ArtHero active + `hideRecents=true` + `recentsReplaceSource=false` → first shelf adopts ArtHero styles, label overlay clones the focused card's `.ds-card-label` | Visual parity with native recents; label tracks focused card horizontally on row scroll |
| 9.3 | TiltedHome theme active → entire `.ds-card` (image + label + glow + MoreCard + RefreshCard) tilts as a parallelogram; focused card composes `skew + scale + translateZ` | Cards visually overlap like native TiltedHome; focus indicator preserved |
| 9.4 | Toggle ArtHero on/off at runtime via CSS Loader → label overlay appears/disappears without Steam restart | The look follows the theme at once |

---

## 10. Saved Filters

| # | Scenario | Expected |
|---|----------|----------|
| 10.1 | Save filter from the shelf editor's Filters tab, "Save current as filter" → entry appears in QAM Saved Filters section | Section visible only when ≥1 filter saved |
| 10.2 | Apply saved filter to another shelf via the dropdown → group is **copied** (spread), not referenced by id | Deleting the saved filter later does not break the shelf using it |
| 10.3 | Rename saved filter inline → name updates in dropdown immediately | Persisted across reload |
| 10.4 | Delete saved filter → entry gone from QAM and from the apply dropdown | Section hides when list becomes empty |


---

## QA harness flags

Development builds read `DS_QA_*` environment variables at build time and
force a state, so a scenario can be checked on the device without setting it
up by hand. Set them on a development build and send it as usual; they
combine:

```bash
DS_QA_SMART_SHELVES_FIXTURE=1 DS_QA_LEVEL=light pnpm run deck:send:hard
```

Production builds take no flag, and their bundle carries none of the harness:
the build output check fails if it does. A name that is not a flag stops the
build. While any flag is active the plugin runs over the real client and the
real library but never writes: settings, history, alerts, backups and the
plugin's records stay in memory, the client's cloud storage and idle times
are left alone, and every backend method that changes something is refused.
So is every change to your Steam collections, which the plugin still lists,
and the quick action of a card resumes or pauses no download. Playing a game
from a card, or what you do on the client's own screens, still counts.
The plugin's log still gets its lines. Send a normal build afterwards,
otherwise the fixture stays on screen and looks like lost shelves.

A build with any flag also leaves `__DECK_SHELVES_QA__` on the client's global
object, for a tool that measures it: `measures()` answers the core's own
timings and counts, the ones the Diagnostics page shows, and `streams()` how many
sources the widgets hold open now, with the widgets they are of. At most four
take turns; the clock and the countdown, which only tell the time, are beside
them.

Under `DS_QA_LIBRARY_ACCESS`, `libraryAccess()` there answers what the plugin
read off the loader's UI library since it loaded: the mode, the totals
(`lib_access_count`, `lib_denied_count`) and, for each capability that was
read, its reads by member. The capabilities are `focus`, `controls`,
`pending-controls`, `menus-modals`, `navigation`, `game-menu`,
`classes-theme`, `react-dom`, `recents`, `notifications`, `file-picker`,
`routes`, `global` (the read of the library off the loader's global) and
`other` (a member under none of them). A scenario's count is the reading
after it less the reading before. A refused read throws an error named
`LibraryAccessDenied` and is written to the console once for each member. The
library stays as it is on the loader's global, so the loader and the other
plugins read it as before.

| Flag | Effect |
|------|--------|
| `DS_QA_FORCE_FIRST_RUN` | Empty shelf list and plugin disabled: the first-run banner |
| `DS_QA_FRESH_INSTALL` | A fresh install: every setting at its default, the tour and the Setup wizard not seen, nothing in the plugin's records |
| `DS_QA_FORCE_QAM_ERROR` | Throws while drawing the Quick Access panel: its error guard |
| `DS_QA_FORCE_SHELF_ERROR` | Throws while drawing the Home shelves: the Home error guard |
| `DS_QA_FORCE_HOME_CRASH` | The same throw under its own flag |
| `DS_QA_FORCE_REPLACE_FAILED` | Turns on the Recents replacement and makes it fail: the failure notice in the panel and the mark on the plugin's icon |
| `DS_QA_FORCE_ALL_SHELVES_HIDE_RECENTS` | Six test shelves with `hideRecents=true` |
| `DS_QA_FORCE_ALL_SHELVES_SHOW_RECENTS` | The same shelves with `hideRecents=false` |
| `DS_QA_FORCE_ALL_SHELVES_HIDE_HOME_TABS` | The same shelves with `hideHomeTabs=true` |
| `DS_QA_FORCE_ALL_SHELVES_SHOW_HOME_TABS` | The same shelves with `hideHomeTabs=false` |
| `DS_QA_FULL_PAGE` | The test shelves at full page, with the hero and the art behind the first shelf off; the light level keeps the first shelf's art, so leave `DS_QA_LEVEL=light` out |
| `DS_QA_FORCE_HIDDEN_SHELF` | Adds a hidden shelf to the test shelves |
| `DS_QA_SMART_SHELVES_FIXTURE` | Four smart shelves (Quick play, Roulette, Recently played, Spare time) |
| `DS_QA_SMART_SURPRISE_ME` | Turns on Surprise Me so the daily pick runs |
| `DS_QA_SAVED_FILTERS_FIXTURE` | Saved filters, so the Saved Filters section shows |
| `DS_QA_STRESS_FIXTURE` | 30 regular and 17 smart shelves at the 50-card limit, with varied sources and sorts |
| `DS_QA_LONG_ROW` | One more shelf, "Long row", with as many invented games as the number given, from 10 to 5,000, or 50 with any other value. Each is a copy of one of the library's games under another id and name, so its card draws that game's art; the copies also count for the filters of the other shelves, so add `DS_QA_FRESH_INSTALL` to have the row alone on the Home |
| `DS_QA_WIDGETS` | A Home with one shelf of installed games and the widgets of the sets named, with commas between them: `types` (one of each of the plugin's own, and the numbers beside the shelf's title), `sizes` (one at each size), `stacks`, `squares` (each type at 2x2), `large-text` (three types at each low size, in a larger letter), `decoration` (one with text and a space at each size) and `mixed` (widgets, a decoration and a stack between the shelf's games). `none` is the same Home without widgets, to measure a set against. Your shelves and widgets come back with a normal build. Add `DS_QA_SAMPLE_YEAR` for the widgets that read the history. A name that is none of these stops the plugin's start |
| `DS_QA_ALERTS_FIXTURE` | Alerts in every state on sample shelves and filters, checked against the real library |
| `DS_QA_SAMPLE_YEAR` | An invented year of history, for Statistics |
| `DS_QA_REWIND_DAY` | The invented year and the clock moved to a day: this year's Rewind release day, or the `YYYY-MM-DD` given |
| `DS_QA_REWIND_EMPTY` | A year of uses alone, with no game played in it and the library's play times left out: the Rewind has nothing to show and stays out of the Home, the panel and Statistics |
| `DS_QA_LEVEL` | The interface level: `light`, `normal` or `advanced` |
| `DS_QA_LOCALE` | The plugin's language, as a tag like `en-US` or `pt-BR`, whatever the client's is |
| `DS_QA_DEVELOPER` | Advanced and developer modes on |
| `DS_QA_LOG_LINES` | Sample lines in the log at every level: at least 40, or the number given |
| `DS_QA_UPDATE_AVAILABLE` | A fake `99.0.0` release, so the update notice and the mark on the plugin's icon show without a network call |
| `DS_QA_NATIVE_SECTIONS` | Native integrations on with the Quick Settings area accepted, so the section shows in the client's Quick Settings tab |
| `DS_QA_OVERLAY` | Opens a Home overlay over your own shelves as soon as the Home loads, with its switch on for the session: `search` or `nav` at their default combination, `screensaver` after a second idle, `showcase` a second into its idle. The screensaver and the showcase come back a second after each input |
| `DS_QA_LIBRARY_ACCESS` | Counts the plugin's reads of the loader's UI library: `count` only counts them, `deny` makes each one an error, and `deny:<capability>[,<capability>]` makes an error of the capabilities listed alone and counts the others. A value that is none of these stops the plugin's start |
| `DS_QA_FORCE_TABMASTER` | `present` / `absent` overrides TabMaster detection |
| `DS_QA_FORCE_UNIFIDECK` | `present` / `absent` overrides UnifiDeck detection |
| `DS_QA_FORCE_NONSTEAMBADGES` | `present` / `absent` overrides Non-Steam Badges detection |

With developer mode on, in any build, Settings → Developer → Preview the
alerts opens three tabs: the Alerts tab over invented alerts in every state
with their history, the panel's rows with their bells, and three sample toasts
sent through the same path a check uses. Nothing there is kept. While a flag is
on, the Alerts tab itself shows the alerts stopped, since this device can keep
no records.
