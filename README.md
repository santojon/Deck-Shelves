# Deck Shelves

<div align="center">
<p>
  <img src="assets/logo.svg" alt="Deck Shelves" width="352">
</p>

[![CI](https://github.com/santojon/Deck-Shelves/actions/workflows/ci.yml/badge.svg)](https://github.com/santojon/Deck-Shelves/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/santojon/Deck-Shelves?include_prereleases&label=release&color=blue)](https://github.com/santojon/Deck-Shelves/releases)
[![Downloads](https://img.shields.io/github/downloads/santojon/Deck-Shelves/total.svg?label=downloads&color=blue)](https://github.com/santojon/Deck-Shelves/releases)
[![License](https://img.shields.io/github/license/santojon/Deck-Shelves?color=green)](LICENSE)

</div>

Deck Shelves is a plugin that adds your own
shelves to the Steam Deck Home screen, below (or instead of) Recently Played.
A shelf can show a collection, a library tab, the result of a filter, your
wishlist or a store list. Everything is arranged from the Quick Access menu in
Gaming Mode.

New to it? The [getting-started guide](docs/getting-started.md)
walks through the first shelves. Questions and ideas go to the
[Discord](https://discord.gg/EChuVEDakk) or [r/DeckShelves](https://www.reddit.com/r/DeckShelves/).

<table>
  <tr>
    <td align="center"><a href="assets/screenshots/home.png"><img src="assets/screenshots/home.png" alt="Shelves on the Home screen" width="260"></a><br><sub>Shelves on the Home</sub></td>
    <td align="center"><a href="assets/screenshots/search.png"><img src="assets/screenshots/search.png" alt="Quick search over the Home" width="260"></a><br><sub>Quick Search</sub></td>
    <td align="center"><a href="assets/screenshots/side-nav.png"><img src="assets/screenshots/side-nav.png" alt="The side navigation over the Home" width="260"></a><br><sub>Side Nav</sub></td>
  </tr>
  <tr>
    <td align="center"><a href="assets/screenshots/shelf-create.png"><img src="assets/screenshots/shelf-create.png" alt="Add shelf, the Standard templates" width="260"></a><br><sub>Add a shelf from a template</sub></td>
    <td align="center"><a href="assets/screenshots/shelf-edit-filters.png"><img src="assets/screenshots/shelf-edit-filters.png" alt="Edit shelf, the Filters tab" width="260"></a><br><sub>Filters in the shelf editor</sub></td>
    <td align="center"><a href="assets/screenshots/smart-shelf-modal.png"><img src="assets/screenshots/smart-shelf-modal.png" alt="Add shelf, the Smart templates" width="260"></a><br><sub>Smart shelves</sub></td>
  </tr>
  <tr>
    <td align="center"><a href="assets/screenshots/qam-panel.png"><img src="assets/screenshots/qam-panel.png" alt="The Deck Shelves panel in the Quick Access menu" height="163"></a><br><sub>The Quick Access panel</sub></td>
    <td align="center"><a href="assets/screenshots/settings-profiles.png"><img src="assets/screenshots/settings-profiles.png" alt="Settings, the Profiles tab" width="260"></a><br><sub>Profiles</sub></td>
    <td align="center"><a href="assets/screenshots/rewind-story.png"><img src="assets/screenshots/rewind-story.png" alt="A card of the Rewind story" width="260"></a><br><sub>Deck Shelves Rewind</sub></td>
  </tr>
</table>

The [screenshots page](https://shelveslabs.github.io/deck-shelves/screenshots/)
of the Shelves Labs site says what each screen does.

## Contents

- [Deck Shelves](#deck-shelves)
  - [Contents](#contents)
  - [Features](#features)
    - [Shelves](#shelves)
    - [Filters and sorting](#filters-and-sorting)
    - [Smart shelves](#smart-shelves)
    - [When a shelf shows](#when-a-shelf-shows)
    - [Look](#look)
    - [Navigation and input](#navigation-and-input)
    - [Profiles and backup](#profiles-and-backup)
    - [Your play, alerts and the Rewind](#your-play-alerts-and-the-rewind)
    - [Online (opt-in)](#online-opt-in)
    - [Extras](#extras)
  - [Installation](#installation)
    - [From a zip](#from-a-zip)
    - [From a URL](#from-a-url)
    - [Checking a download](#checking-a-download)
  - [What changes in 3.5](#what-changes-in-35)
  - [Limitations](#limitations)
  - [Privacy](#privacy)
  - [Documentation](#documentation)
  - [Compatibility](#compatibility)
  - [Contributing](#contributing)
  - [License](#license)
  - [About](#about)

## Features

### Shelves

- **Sources**: a collection, a library tab (including tabs other plugins
  create), a filter, built-in lists (pinned games, play history, queues,
  dynamic collections), a smart mode (the same modes smart shelves use), or,
  with online features on, your wishlist or a Steam store list.
- **Several sources in one shelf**, combined as union (games in any source),
  intersection (games in every source) or source order (one source after the
  other, each with its own sort).
- **Templates**: 15 standard and 4 online presets, plus setup packs that add a
  whole starting set at once and can be undone. Nothing is saved until you
  press Save. See [shelf templates](docs/shelf-templates.md).
- **Decoration cards** at fixed positions in a row: a text label, an image
  (optionally used as the shelf's hero art), a link, or an empty gap.
- **Per-shelf control**: up to 50 cards, hide specific games (the shelf fetches
  more to keep the count), collapse duplicates by exact name, sub-filters on
  top of a collection or tab.
- **"Add to shelf"** in every game's menu, on the plugin's shelves and in the
  Steam library.

### Filters and sorting

- Filter groups with AND / OR logic, nestable, and any condition can be
  negated. Conditions cover install and favorite state, name (text or regex),
  app type, download state, Deck / SteamOS compatibility, playtime and last
  played, store tags, Steam features, genres, review score, release and
  purchase date, achievements, friends who own or play a game, Family Sharing,
  Remote Play, discount and price. Full list in [filters](docs/filters.md).
- Sorts by name, recent play, playtime, release date, size, Metacritic, review
  score, discount, price and more, each reversible, with tiebreaker keys.
- Saved filters you can apply to any shelf.
- Conditions and sorts on what other plugins add: with
  [QuickLayer](https://github.com/santojon/QuickLayer) installed, a shelf can
  filter and sort by the play it records on the device (sessions, time and days
  played, the average and last session, battery per hour) and use "Played with
  QuickLayer" as a source.
- TabMaster tabs import as shelves, each filter mapped to the matching condition.

### Smart shelves

Shelves that fill themselves from your library and only appear when they have
something to show: Daily Pick, Not Started, Quick Play, Interrupted,
Rediscover, Backlog Rescue, Hidden Gems, Travel Mode, Almost Finished, Co-op
Ready, Friends Playing and about 20 more. Each has tunable parameters, a
refresh interval and an optional time window. **Surprise Me** picks one to
five of them each day for you. See [smart shelves](docs/smart-shelves.md).

### When a shelf shows

- **Visibility rules**: show a shelf only at certain hours, days, parts of
  the day or seasons; on low battery, while charging, offline or docked; when
  a game is running; or under high CPU, low memory or low frame rate. Rules
  combine with *match all* or *match any*, and re-evaluate on events, not by
  polling.
- **Auto-pin** a shelf to the top, or **auto-collapse** it to its header,
  while a rule holds.

### Look

- Cards match Steam's native size, including sizes set by themes.
- Featured (landscape) first card or every card, per shelf or globally.
- Hero background art per shelf or for all shelves.
- Toggles for the status line, game names, badges, compatibility icons, shelf
  titles and the trailing "See more" / "Refresh" cards, per shelf or globally.
- Hide Steam's Recently Played row and the Home tab bar, or let your first
  shelf take over the Recents row with Steam's own tiles (experimental).
- [CSS Loader](https://github.com/DeckThemes/SDH-CssLoader) themes such as
  ArtHero, TiltedHome, Switch Like Home and Obsidian apply to the shelves too.
- **Interface level**: **Light** strips the panels down to the essentials,
  **Normal** is the default, and **Advanced** adds the finer options,
  diagnostics, snapshots and logs.

### Navigation and input

- **Quick Search** (L1+R1 on a card): fuzzy search across every game on your
  shelves, diacritics ignored (café ⇄ cafe).
- **Side Nav** (L1 twice): a list of your shelves; pick one to jump to it.
- **Y on a card** toggles its highlight.
- Every shortcut can be remapped or turned off, on the gamepad (single
  buttons, chords, double taps, back grips) and on the keyboard, separately.
- Mouse and touch work: hover, drag to reorder.

### Profiles and backup

- **Profiles** save your settings (and, if you choose, your shelves) under a
  name. Switch in one tap, or let a profile switch itself on a trigger (dock
  the device, battery runs low).
- **Per Steam account**: on a shared device each account keeps its own
  shelves and profiles.
- **Snapshots** before every profile switch, import and account change,
  restorable from Settings → Data & Backup. Import and export as JSON, or
  export everything (settings, history and Rewinds) in one file.
- **Share a shelf** as a short code that someone else imports.
- **Sync across devices** through your Steam account (not Steam Cloud;
  experimental, opt-in).

### Your play, alerts and the Rewind

- **Play history**: which games you open, when and for how long, and how you
  use your shelves, kept on the device and never sent anywhere. It is on by
  default; Settings → Data & Backup turns it off or removes it.
- **Statistics**: your library, your shelves and, from the history, how you
  have been playing lately.
- **Suggestions**: shelf ideas from your library, and games to discover,
  picked on this device, each with the reason it is there.
- **Alerts** follow a shelf or a saved filter and tell you when a game enters
  it, such as a wishlist game going on sale. See [alerts](docs/alerts.md).
- **Deck Shelves Rewind**: once a year, in late December, the story of your
  year of play, built on the device from your history, with an archive of past
  years. See [the Rewind](docs/rewind.md).

### Online (opt-in)

- Wishlist and store shelves with price and discount sorts, a discount badge
  (percentage, price or both), and a filter that hides games you already own.
  Cached, so the Home still works offline.
- Friends playing now or recently, as a condition, a sort and a smart shelf.

### Extras

- **Settings page** (gear icon in the Quick Access title bar) with tabs for
  shelves, profiles, alerts, integrations, shortcuts, data and backup,
  suggestions and statistics, plus advanced tools and developer tools at the
  Advanced level. See [settings](docs/settings.md).
- **Search** at the top of the panel, of Settings and of the guide finds any
  row, tab or heading, and your shelves and profiles by name, and takes you
  there.
- **Side column**: a column beside the Quick Access menu that lists the
  panel's rows, each with an eye to show or hide it in the panel.
- **Showcase mode**: cycles through your shelves while the Home is idle; any
  input stops it.
- **Screensaver** (experimental): a slideshow of your shelves, optionally with
  your screenshots, in place of Steam's.
- **Own Quick Access tab** (experimental): a Deck Shelves tab next to
  Performance instead of only inside Decky's list.
- **Native integrations**: a Deck Shelves section in the client's own Quick
  Settings tab, turned on by you, with the active profile and a shortcut to
  your profiles.
- A [plugin API](docs/plugin-api.md) for other plugins to add sources,
  filters, sorts, search providers and more.
- 19 languages.

<p align="center">
  <img src="assets/screenshots/quick-settings.png" alt="The Deck Shelves section in the Quick Settings tab" width="320">
</p>

## Installation

Deck Shelves 3.5 is a release candidate. It is published as a pre-release,
on the [3.5.0-rc.2 release page](https://github.com/santojon/Deck-Shelves/releases/tag/v3.5.0-rc.2),
and needs a Steam client that runs ES modules (see
[What changes in 3.5](#what-changes-in-35)); on an earlier client, use
[3.4.2](https://github.com/santojon/Deck-Shelves/releases/tag/v3.4.2). Every
version is on the [Releases page](https://github.com/santojon/Deck-Shelves/releases).
Both ways need [Decky Loader](https://decky.xyz).

### From a zip

1. Download `deck-shelves-v3.5.0-rc.2.zip` from the
   [release page](https://github.com/santojon/Deck-Shelves/releases/tag/v3.5.0-rc.2).
2. In Gaming Mode, open Decky's settings → Developer → Install from zip file.
3. Pick the zip and confirm. Restart Steam if asked.

### From a URL

Decky's developer mode can also install from a link, but it derives the
plugin name from the URL rather than the file, so it is less reliable than the
zip. Use it only if you need it:

1. Decky's settings → General → enable Developer mode.
2. Developer → Install from URL.
3. Paste the `deck-shelves-v3.5.0-rc.2.zip` link from the
   [release page](https://github.com/santojon/Deck-Shelves/releases/tag/v3.5.0-rc.2).

Settings survive reinstalls and updates. A 2.x version installed from the
Decky Store keeps its settings where 3.5 does not look, so 3.5 starts without
them. To bring them along: in 2.x, export your settings to a file; in 3.5, set
the interface level to Advanced, then in Settings → Advanced tools import that
file under Snapshots and restore it.

### Checking a download

Each release carries, beside the zip, a manifest of every file in it with its
origin and SHA-256 (`.manifest.json`), the list of the libraries it includes
with their licenses (`.cdx.json`, CycloneDX) and the sums of the three
(`.sha256`). With all four in one folder:

```bash
sha256sum -c deck-shelves-v<version>.sha256
gh attestation verify deck-shelves-v<version>.zip --repo santojon/Deck-Shelves
```

The second line checks that the zip was built by this repository's release
workflow; the manifest and the list can be checked the same way.

## What changes in 3.5

Deck Shelves 3.5 shows what 3.4 shows, but runs on the Deck Shelves core
package: the shelves, the panel, the editors and the settings come from it, and
this plugin fills in what only the loader and the Steam client can give. It
adds the play history, Statistics and Suggestions built on it, alerts, the
Rewind, shelf sharing and QuickLayer's fields.
[RELEASE_NOTES.md](RELEASE_NOTES.md) has the full list; the parts to know
before updating:

- **It is a release candidate.** 3.5.0-rc.2 is a pre-release, so the Releases
  page still marks 3.4.2 as the latest version until 3.5 is stable.

- **It needs a Steam client that runs ES modules.** 3.5 runs on the Steam
  client builds that run their interface as ES modules, under Decky Loader 4;
  on an earlier client build, keep 3.4.2.
- **Your 3.4 settings come along once.** The first start copies them into a
  `core` folder inside the plugin's settings folder and leaves 3.4's files as
  they were, so installing 3.4 again shows your settings as of the update.
- **Sync between 3.4 and 3.5 devices stops.** Update every device on the
  account to keep them in step.
- **Plugins built on version 4 of the Deck Shelves API** stop working until
  they move to version 5; see the [plugin API](docs/plugin-api.md) notes.

## Limitations

- **Steam updates can break things.** The plugin works inside Steam's own UI
  and depends on internals Valve can change at any time. After a Steam update,
  theme matching or navigation may misbehave until a plugin update follows.
- **Experimental features** (first shelf as Recents, screensaver, own Quick
  Access tab, cross-device sync) are off by default. Expect rough edges; the
  first two back off on their own when they fail.
- **Steam only reports what it has.** Conditions read the data the Steam
  client holds. Genres, categories and franchise need online features, and on
  a large library the first run covers part of the games.
- **Windows and desktop Linux** run through community Decky builds and are not
  tested as thoroughly as SteamOS. macOS is not supported.

## Privacy

Online features are off by default. With them on, the plugin reads Steam's
store and, for your wishlist, Steam's Web API: the wishlist is read with your
Steam session, and the backend's fallback sends your account's Steam ID, and
for a private wishlist your session's token, to that API. Artwork the Steam
client has not cached loads from Steam's image servers, as it does in Steam
itself. The update check (on by default, can be turned off) asks GitHub's
releases API. The play history, the Rewind and the discoveries are built and
kept on the device. There is no analytics, and your settings keep a salted key
of your account ID rather than the ID; [SECURITY.md](SECURITY.md) has the details.

## Documentation

- [Getting started](docs/getting-started.md): the first start and your first
  shelf
- [The Home](docs/home.md): shelves, cards, quick search, side navigation,
  screensaver and showcase
- [Quick Access panel](docs/quick-access.md): the panel, the side column and
  the client's own tabs
- [Settings](docs/settings.md): every tab and what it holds
- [The shelf editor](docs/shelf-editor.md): sources, look, decoration and
  rules
- [Profiles and backup](docs/profiles-and-backup.md): profiles, triggers,
  snapshots, files, sharing and accounts
- [Online features](docs/online.md): wishlist and store shelves, prices,
  friends
- [Alerts](docs/alerts.md): being told when a game enters a shelf
- [Deck Shelves Rewind](docs/rewind.md): the story of your year
- [Deck Shelves 3.5](https://shelveslabs.github.io/deck-shelves/) on the
  Shelves Labs site: what changes in 3.5
- [Troubleshooting](docs/troubleshooting.md): notices, Safe Mode and recovery
- [Developer tools](docs/developer-tools.md): the Developer tab
- [Architecture](docs/architecture.md): how the plugin is put together, data
  flow, Home internals
- [Filter system](docs/filters.md): conditions, groups, sorts, sources
- [Shelf templates](docs/shelf-templates.md): presets and setup packs
- [Smart shelves](docs/smart-shelves.md): every smart shelf and when it
  appears
- [Plugin API](docs/plugin-api.md): what the plugin offers other plugins,
  and moving to version 5
- [Styling the Home](docs/theming.md): what a theme can select on the Home
- [Development guide](docs/development.md): getting started, commands, checks
- [Device inspection](docs/cdp.md): DevTools on a running device
- [Performance](docs/performance.md): rules and measuring tools
- [QA manual](docs/qa-manual.md): release checklist

## Compatibility

Deck Shelves runs under Decky Loader, which is Linux-first and officially
supports SteamOS only. Deck Shelves 3.5 runs on the Steam client builds that run
the client's code as ES modules, under Decky Loader 4; 3.4.2 is the version for
earlier client builds.

| OS | Status |
|---|---|
| SteamOS / Steam Deck | ✅ Primary target |
| SteamOS-like Linux (Bazzite, ChimeraOS, HoloISO, Nobara) and desktop Linux | ✅ Works where Decky's install works; not official |
| Windows | ⚠️ Through a community Decky installer; unstable |
| macOS | ❌ Not supported (Decky does not run there) |

The compatibility suite checks the build toolchain, the loader seam and the
plugin's metadata, SteamOS 3.5–3.10 (including Gaming Mode), CSS Loader themes,
coexisting plugins, translations and the Python backend:

```bash
pnpm run validate:compat
```

It needs bash; on Windows, use Git Bash or WSL.

## Contributing

[![Issues](https://img.shields.io/github/issues/santojon/Deck-Shelves?color=%2344cc11)](https://github.com/santojon/Deck-Shelves/issues)

Bug reports and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md)
covers getting started, code style and how changes get released. Security problems go
through [SECURITY.md](SECURITY.md), not public issues.

## License

BSD 3-Clause. See [LICENSE](LICENSE). Credits to the projects this one builds
on are in [NOTICE.md](NOTICE.md).

## About

Deck Shelves is developed and maintained by me, [Jonathan Santos](https://github.com/santojon).
If it's useful to you, you can support it here:

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/santojon)
