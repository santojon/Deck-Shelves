# Notice — Acknowledgements & Inspirations

Deck Shelves is built on the work of the Steam Deck homebrew community. This file credits the projects that inspired or enabled parts of it — and is explicit about **which parts**. Where Deck Shelves interoperates with another
plugin, it reads what that plugin saves, or writes in the Steam client, rather
than vendoring its code.

If you maintain one of these projects and would like the wording, link, or
attribution adjusted, please open an issue — this is meant as honest credit,
not a claim of endorsement or affiliation.

## Platform

- **[Decky Loader](https://github.com/SteamDeckHomebrew/decky-loader)** — the homebrew plugin platform Deck
  Shelves is built for. The plugin uses the loader's API and UI library, read
  when the plugin loads, for its Python↔frontend bridge, menus, dialogs, routing
  and toasts. Where the plugin's own way gives nothing, the loader stands in for
  navigation, the focus target and the controller's button table, the class names
  of the client's cards and rows, the client's `createRoot` for the Home's area
  and the tab sections, and the file picker. All of it goes through one
  adapter module (`src/runtime/host/decky.ts`).
  *Used throughout.*

## Inspirations & interoperability

- **[TabMaster](https://github.com/Tormak9970/TabMaster)** — inspired Deck
  Shelves' filter model: the nested **filter-group** shape (AND/OR groups of
  typed filters). Up to 3.4.1, Deck Shelves also carried some of TabMaster's
  CSS rules in its two stylesheets, and its filter editor, row action menus,
  action bar and name field followed TabMaster's components. In 3.4.2 those
  parts were removed and written again from functional descriptions by someone
  who did not read TabMaster's code, and an independent comparison found none of
  its code or structure in the result. Deck Shelves also reads the settings file
  TabMaster saves, so the tabs it holds can be imported as shelves; it does not
  read TabMaster's state while it runs.
  *Used in: the filter-group system (the Deck Shelves core, `@deck-shelves/core`)
  and TabMaster interop (`src/tab-import/` and `src/backend/tab_settings.py`: reading its saved
  file and turning each tab into a shelf).*

- **[UnifiDeck](https://github.com/mubaraknumann/unifideck)** — Deck Shelves
  interoperates with UnifiDeck, reading the collections and library tabs it
  publishes so shelves and filters can tell its games apart and the two coexist
  on the home. The store each of its games comes from is read, as data, from the
  collections UnifiDeck writes in the Steam client, by the fixed prefix of their
  names. *Used in: `src/ports/library/launchers.ts`, `src/places/parties.ts`.*

- **[SteamGridDB](https://github.com/SteamGridDB/decky-steamgriddb)** — Deck
  Shelves' compatibility checks validate that custom art applied by the
  SteamGridDB plugin still renders correctly on shelf cards.

- **[Non-Steam Badges](https://github.com/sebet/decky-nonsteam-badges)** — Deck
  Shelves detects and coexists with the non-Steam badge decorations it adds so
  its cards don't clash with them. *Used in: `src/places/badge.tsx`, `src/ports/home/theme-rules.ts`.*

- **Game-card menu pattern — [HLTB for Deck](https://github.com/hulkrelax/hltb-for-deck),
  [CheatDeck](https://github.com/SheffeyG/CheatDeck),
  [Pause Games](https://github.com/popsUlfr/SDH-PauseGames)** — these plugins
  established the additive way of adding items to Steam's game context menu:
  hook the menu's render, so a failed lookup is a harmless no-op that never
  breaks the native menu. Deck Shelves follows the same idea with an
  implementation of its own. *Used in: `src/ports/app-menu/`.*

- **Home-injection technique (Decky's `routerHook`)** — injecting custom shelves
  into the SteamOS home goes through the loader's own runtime API
  (`routerHook.addGlobalComponent`). *Used in: `src/ports/home/area.tsx`.*

- **[SDH-CssLoader](https://github.com/DeckThemes/SDH-CssLoader) and community
  home themes** — *ArtHero*, *Big Art*, *Centered Home*, *Clean Library Capsule*,
  *Gray Uninstalled*, *Hero Fullscreen*, *No Hero Gradient*, *No Home Text*,
  *Obsidian*, *Round* (focus highlight colour), *Switch Like Home*, and
  *TiltedHome / Renaissance* (on [DeckThemes](https://github.com/DeckThemes)).
  Deck Shelves detects these and visually mirrors their home treatments so
  shelves stay consistent with the active theme.
  *Used in: one rule per theme in `src/ports/home/theme-rules.ts`, detection
  in `src/ports/home/themes.ts`.*

## Steam / SteamOS

Deck Shelves integrates with Valve's Steam client and the SteamOS UI (the home,
recents, and Quick Access surfaces). Steam, SteamOS, and Steam Deck are
trademarks of Valve Corporation. Deck Shelves is an unofficial, community
plugin and is not affiliated with or endorsed by Valve.

## Online services

Everything works offline by default. Game artwork that Steam has no local copy
of is loaded from Steam's artwork CDNs. The opt-in online shelves (wishlist,
prices, deals) read Steam's store (`store.steampowered.com`) and, for the
wishlist, Steam's Web API (`api.steampowered.com`). Update checks ask GitHub's
releases API for this repository (the pre-release channel is opt-in), and a
download asked from the updates page fetches this repository's release asset
from `github.com` and GitHub's asset hosts. Those are the hosts the plugin's
code asks; the repository's `SECURITY.md` says what goes to each.

## Dependencies

The plugin's bundle carries the Deck Shelves core and the libraries it is built on.
`THIRD_PARTY_NOTICES`, beside this file in the package, names each of them with its version
and license, and holds its license text and its own notices, the icons they draw on among
them. React and the loader's UI library and API are the ones the Steam client and the loader
already run: the plugin reads them at run time and bundles none of them. The Python backend
uses only the standard library, plus `psutil` (BSD 3-Clause) for performance readings when the
system already provides it; it is not bundled. Build and test tooling (Vite, TypeScript,
ESLint, Biome, Vitest) never ships.
