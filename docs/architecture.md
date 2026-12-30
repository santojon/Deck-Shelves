# Architecture

Deck Shelves adds your own game shelves to the Steam Deck Home screen. This page
describes how the plugin is put together and how its parts connect; it is meant
for contributors and for anyone debugging a conflict with another plugin or
theme.

<p align="center">
  <img src="../assets/screenshots/home.png" alt="Deck Shelves shelves on the Steam Deck Home" width="640">
</p>

## The plugin and the core

Almost everything Deck Shelves does lives in the **Deck Shelves core**
(`@deck-shelves/core`): the shelves and how they resolve, the filters, sorts and
smart shelves, the Quick Access panel, the settings page and every editor, the
settings document with its backups, profiles and sync, and the Python package
that stores it. The core draws its screens with `@shelveslabs/ui` and resolves
shelves with `@santojon/resolver` over the game criteria of
`@open-gaming-tools/game-criteria`.

The core never touches the plugin loader or the Steam client itself. It asks
for what it needs through **ports**: typed interfaces for the library, the Home,
the Quick Access panel, pages, the controller, storage, the backend and so on.
This repository is the plugin that runs the core under Decky Loader. It holds:

- the **entry** the loader calls and the activation that starts the core;
- the **bindings**, one per port, that answer the core from the loader and from
  the Steam client, whose stores and state they read only through the readers of
  `@open-gaming-tools/steam`;
- what the plugin adds to the core's screens (rows that name the loader or
  other plugins, the links, the problem report, the diagnostics' lines) and its
  own texts;
- its own **update check and download**, and the **TabMaster import**;
- the backend's **entry**, which runs the core's backend package in the folder
  the loader gives the plugin, beside the methods only this plugin has.

```mermaid
flowchart TB
    user(["Steam Deck user<br/>Gaming Mode"])

    subgraph client["Steam client"]
        home["Home, library, Quick Access,<br/>controller interface"]
    end

    subgraph loader["Decky Loader"]
        frontend["Frontend: plugin panel,<br/>router hook, toasts, file picker"]
        python["Python runtime"]
    end

    subgraph plugin["Deck Shelves"]
        entry["Entry and bindings<br/>(this repository)"]
        core["Deck Shelves core<br/>features, screens, settings"]
        backend["Backend: the core's package<br/>and the plugin's own methods"]
    end

    subgraph outside["Online, opt-in"]
        store["Steam store and community"]
        gh["GitHub releases"]
    end

    user --> home
    frontend -->|"loads"| entry
    entry -->|"ports"| core
    entry -->|"reads"| home
    core -->|"draws through the bindings"| home
    entry -->|"calls"| python
    python --> backend
    backend --> store
    entry --> gh
```

## Directory structure

```
main.py                 the backend's entry: the core's methods and the plugin's own
src/
├── index.tsx           definePlugin over the activation
├── edition.tsx         one activation: dispose the copy loaded before, bind the ports, start the core
├── texts.ts            the core's catalogs besides English, one chunk each, loaded on demand
├── constants.ts        the addresses the plugin links to
├── ports/              one binding per port of the core (a folder where a port has several parts)
│   ├── index.ts        the composition and the ports version the bindings are written for
│   ├── loader.ts       the loader as the bindings see it: UI library, toaster, router hook, call
│   ├── shape.ts        guards for values of unknown shape, and guarded calls
│   ├── library/        apps, collections, art, descriptions, friends, folders, screenshots,
│   │                   languages
│   ├── home/           the area and the block above the recents, the client's blocks it hides,
│   │                   the cards' look, themes
│   ├── recents/        the first shelf in the client's recents row
│   ├── app-menu/       the core's entries in the client's game menu
│   ├── sidecar/        the column beside the Quick Access panel
│   ├── own-tab.ts      the plugin's own Quick Access tab, placed by `@open-gaming-tools/steam`
│   ├── input/          the controller and the keyboard
│   ├── device/         battery, screens, controllers, performance, peripherals
│   └── …               lifecycle, environment, UI, pages, notifications, storage, network, …
├── client/             the Steam client's readers, the window's moves, focus, texts by token
├── places/             the plugin's rows in the core's screens, the report, the diagnostics' lines
├── updates/            the update check and the verified download
├── tab-import/         the TabMaster import, registered through the public API
├── shims/              React from the client and the loader's API and UI library, read at run time
├── runtime/            the loader seam (host/decky.ts), the logger and its diagnostics buffer
├── components/icons.tsx the plugin's own icons and logo
├── backend/            the backend modules only this plugin has (see below)
└── test/               Vitest suites (edition/) and pytest suites
texts/                  the plugin's own texts, one catalog per language
checks/                 the compatibility checks (validate:compat)
scripts/                build, package, release and device scripts
```

## Start and stop

`src/index.tsx` hands the loader a plugin object made by `startEdition` in
`src/edition.tsx`. One call is one activation:

1. **The copy loaded before goes first.** A record on the client's global object
   keeps each running copy's dispose, and the loader does not always dismount a
   copy it replaces, so the new one runs the recorded dispose before anything
   else. A running copy of an earlier 3.4 release is ended the same way.
2. **The bindings are built** over the loader (read through the seam, below) and
   the client's global object.
3. **The core starts** over the bound ports, with the screens of its
   presentation entry and the plugin's additions to them.
4. **The plugin object goes back to the loader**: its name, the panel's title,
   content and icon (holders that draw whatever panel the core put), and
   `onDismount`.

Dispose runs once: the bindings stop following the core, the core tears down
(the screens leave first, the features after), and the bindings stop.

## The ports

Every port of the core is bound. A binding takes what the loader or the client
gives as `unknown`, passes it through a guard and hands it on in the core's
types; a missing or misshapen value leaves that member, or the whole port, out,
and the core's own fallback applies. The core lists what is left out in its
diagnostics.

| Port | What the plugin binds it to |
|---|---|
| Lifecycle | a new id per activation, a new session per client start |
| Environment | the loader's name, the system from the user agent, the renderer's language and the language of the client's interface, clock, timers, randomness, SHA-256, the device's readings, the costly ones only for the fields the core says it reads |
| UI | the client's React, its mounted components (rows, buttons, fields, dropdowns and sections included) and its look; the loader's library for the menu, the modal stack, and the components, focus and button codes the client lacks |
| Quick Access | the plugin's panel in the loader's list, and the plugin's own tab when that option is on |
| Pages | pages under `/deck-shelves/` through the loader's router hook |
| Notifications | the loader's toasts, with the toast's own picture or the plugin's logo |
| Backend | the loader's call to the Python backend, held until the backend runs the same core as the bundle |
| Storage | the renderer's storage, under a prefix of its own |
| Library | the client's apps, collections, art, descriptions, friends, screenshots and recent games, the languages each game comes in (the store's lists only when the core asks for them), and the library folders and shortcut tags from the backend |
| Account | the signed-in Steam account |
| App events | games starting and stopping, suspend and resume |
| Roaming storage | the account's own storage in the client, which carries sync |
| Steam collections | the client's own changes to the user's collections, each made on the user's press |
| Earlier records | read-only access to what the 3.4 line kept in the renderer |
| Home | the area after the client's recents row, the client's blocks it hides, the look of the client's cards, the layer over the Home |
| Navigation | the client's controller navigation: a row, a card, the recents row, the side menus |
| Recents | a patch on the Home's route that draws the first shelf in the client's recents row |
| App menu | the core's entries in the client's own game menu, and that menu opened at a card; where it cannot be drawn, the core opens its own |
| Sidecar | the column beside the Quick Access panel |
| Tab sections | the core's sections in the client's own Quick Access tabs, placed by `@open-gaming-tools/steam` |
| Input | the controller's presses and the keys on the controller interface, and the on-screen keyboard |
| Client settings | the client's idle timeouts, for the screensaver |
| Appearance | whether a theme is on in the client's main window and whether the user asked for less motion, each unknown where the client does not tell |
| File picker | the loader's file and folder picker, where the core's own lists no folders |
| Host page | the system browser, and the plugin's update page |
| Network | the core's requests, sent by the backend to the hosts the core allows |
| Coexistence | the record that lets copies of the plugin in one client agree on who acts |

The core ships a kit that runs every port's checks against bindings; the
plugin's tests run it over its real bindings on a stand-in client.

## The loader seam

Only `src/runtime/host/decky.ts` imports from the loader, through one alias the
build resolves to `src/shims/host-api.ts`. The plugin takes from the loader
what a loader plugin needs: its registration, the call to the backend, the
router hook for its pages and for the Home area, the modal stack its dialogs
open on, the client's menu its dropdowns and row menus open, and the toaster
for its toasts. Everything else comes first from the plugin, the UI library and
what the client itself has mounted: navigation, the focus target and the table
of button codes, the rows, buttons, fields, dropdowns and sections the screens
draw, the class names of the client's cards and rows, and the roots the Home's
area and the tab sections draw in. The file picker is the core's
own, over the backend's folder listing. The loader stands in for each of those
only where ours gives nothing: its navigation where the client's window offers
no move, its focus target and button table while the client has none mounted,
its rows, buttons, fields, dropdowns and sections where the client has none
mounted, its class names where the client gives none, the client's `createRoot` where
the bound React DOM makes no roots, and its picker where the backend lists no
folders. The loader's library also gives the game menu's class and separator,
its entry and submenu while the client's own are not at hand, and the class
tables the theme marks read. The seam takes what the loader provides when the
plugin loads; nothing of the loader is bundled. The plugin works on the client
builds that load the client's code as ES modules, under the loader's 4 line.
React is the client's own: `react` and its JSX runtime resolve to the UI
library's stand-ins, which `src/shims/react.ts` binds to the client's React
before anything draws. The bundle carries no copy of React, and a check fails
the build if one ever gets in.

## The Home

The core's shelves go into one area, `#deck-shelves-home-root`, right after
the client's recents row, in every language of the client; the plugin keeps
no class name of the client for it. The area goes back into place each time
the client builds its Home again. From that area the plugin:

- hides the client's recents row and Home tabs when the settings say so; once
  the row is shown again, the focus goes to it, then again when the client's
  window gets the input back if another window had it;
- gives the plugin's cards the size and corner of the client's own;
- marks which themes style the Home, as attributes of the area's root, and
  adds one stylesheet that carries each theme's look over to the core's rows
  and cards;
- holds the layer over the Home where the core's search and shelf list open;
- puts a layer beside the client's own over the Home, one level above it and
  taking no input, where the core draws what has to show over the client's
  focus ring;
- tells the core when a side menu, the Quick Access menu or another of the
  client's windows takes the input while the Home keeps its focus.

The core's block for the top of the Home, the Rewind card in its season, goes
into a second root, `#deck-shelves-home-top`, right before the block of the
client's recents row and never inside it, so it stays when that row is hidden.
On a Home without the row it goes right before the area. It is on the Home
while the area is and goes back with it. Once drawn, it is placed against the
row right under it, the recents row while it shows, else the area's first. In
every layout the block reaches up to the window's top behind the client's
header: the root carries how far its top lies above the header's foot
(`--ds-home-top-reach`), where the content starts, and only the card's ground
lies behind the header, the client's bar across the top of the Home; a column
drawn beside the Home is not part of it. A row as tall as the client's large
art (the recents row in that layout, a shelf drawn full page, or the shelf in
the recents' place while the Home is laid out with large art, the client's or a
theme's) that the block would push past the window's foot keeps its place, and
the block lies over the top of its art. Any other row it would push past the
foot comes up under it until the row's cards start at the block's foot, or
stays where it stands without the block when that is lower: the block lies over
the row's label, on a layer above the highest of that row's, and the cards stay
whole. A row that fits stands as far from the block's foot as it stands from
the header's without the block, since the client's row keeps room for the
header above its label. The block keeps its place as the window, the block or
that row change size, the row's kind changes, another row comes under it, or
the client's header is drawn. The block is outside the client's navigation, so
the edition takes the D-pad there: down from the header and up from the first
row under the block land on it, and from it up and down go back to those. With
nothing drawn in the block and the recents row hidden, up from the first
shelf skips the hidden rows above it and lands on the header's search field.
Whatever brings the focus into the block, the page is scrolled back to its top.

With "Use shelf as Recents" on, a patch on the Home's route draws the first
shelf's games in the client's own recents row instead.

## The backend

`main.py` is the plugin class the loader runs. Every method the core's
settings backend (`deck_shelves_backend`) lists for the renderer is a method of
the plugin under the same name; the plugin's own methods come from
`src/backend/edition_methods.py`, each listed there with its kind: one that
reads, writes the log, reads another plugin's file or asks a server.
The repository keeps the core's backend in `src/backend/deck_shelves_backend/`,
and the data library's it runs on beside it in `src/backend/shelveslabs_data/`:
copies of the ones in the installed packages that `pnpm run core-backend` makes
again whenever the core's version changes, and `validate:ci` fails when they
differ. The core's files of history, restore points and full backups go in the
data folder the loader keeps for the plugin, outside its installation. The
plugin's own methods:

- the system readings (display, performance, Bluetooth and audio, the device's
  identity, the library folders), the shortcuts' tags, the CSS Loader themes on
  disk and TabMaster's settings file;
- the wishlist, for when the store's record of the session, read in the
  renderer, gives none: the Web API's answer for the account, then, for a
  private list, the session's token read from the client's cookie store, all
  within 15 s; and the update download, which takes a version, asks GitHub's
  API for that release again and takes from its answer the package's address,
  name and digest (a pre-release only with the pre-release option on), runs one
  at a time, checks the SHA-256 and the version, ends within 10 s for the
  question and 45 s for the file, and never overwrites a file.

`src/backend/loader_place.py` tells the core where it runs: the folder the
loader gives the plugin, where the core keeps its files in a `core/` folder;
the folders the 3.4 line used, which the core reads once, by copy, on the
first start and never writes; and the shared folder, where the core keeps a
copy of its record in a `core/` folder of its own (`~/.local/share/deck-shelves`
on SteamOS). Two installs of the plugin can sit in separate folders of the
loader; this copy is how each one finds the settings the other left. The bundle
asks the backend which core it runs (the core's own `core_version`) before its
first call; until the two match, every call answers "not ready".

## Texts

The core ships its catalogs in 19 languages; English is in the bundle and each
other language is a chunk loaded when the client's language asks for it. A
chunk carries its catalog as JSON text, read when it loads. In the bundle a
regional variant's chunk (en-GB, es-419, fr-CA, pt-PT) carries only the texts
that differ from the language it builds on, and that language's chunk loads
with it. The plugin's own texts, those that name the loader or other plugins,
are in `texts/`, one file per language, each carried whole as JSON text.

## Build and package

Vite builds `src/index.tsx` as an ES module library: `dist/index.js` and one
chunk per language of the core's catalogs, minified in production. The build
then lays out the package: the backend modules `main.py` reaches go into
`py_modules/` with the core's backend package, and the
icon, `NOTICE.md` and `THIRD_PARTY_NOTICES` (the licenses of the packages the
bundle carries, written by the build from what it bundled) go into `defaults/`.

`pnpm run package` zips that layout with the backend at its path in the
repository, `src/backend/`, so every Python file of the zip is a file of the
tagged tree, and writes beside it a manifest of every file's origin and
SHA-256 (for the core's backend also the core's package, version and file it is
a copy of), a CycloneDX bill of materials and their sums; `--verify` checks the
zip against them. The release workflows attest all four
files and publish only once the uploaded digests match.
