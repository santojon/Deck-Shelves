# Development Guide

## Prerequisites

- Node.js 26+ and pnpm 12+
- Python 3.11+ with `ruff` and `pytest` (`python3 -m pip install ruff pytest`)
- For testing on hardware: a Steam Deck (or another device running Steam in
  Gaming Mode) with [Decky Loader](https://decky.xyz), reachable over SSH

Development works on Windows, macOS, SteamOS and other Linux distributions; see
[CONTRIBUTING.md](../CONTRIBUTING.md#getting-started) for what runs where.
The `pnpm` scripts find Python on their own through `scripts/build/py.mjs`; the
raw `python3 …` examples below assume `python3` on PATH (on Windows use
`python` or `py -3`).

## Getting started

```bash
node scripts/ci/siblings.mjs  # the libraries package.json links, beside this folder
pnpm install
cp .env.example .env          # set DECK_HOST and friends, see below
pnpm run deck:send            # development build, copied to the Deck
```

The `deck:*` commands take the host as an argument when `.env` doesn't set it
(`pnpm run deck:send steamdeck`). The send makes the plugin folder on the Deck
when it is missing.

## Environment variables (`.env`)

```
DECK_HOST=192.168.1.x      # Deck IP address or hostname, e.g. steamdeck
DECK_USER=deck             # SSH user
DECK_SUDO_PASS=            # only to fix plugin-folder ownership and restart the loader;
                           # leave empty and prefer SSH keys + passwordless sudo
DECK_CDP_HOST=             # debug endpoint host, defaults to DECK_HOST
DECK_CDP_PORT=8081         # 8081 for a Deck on the network, 8080 for local Steam
DECKY_PLUGINS_DIR=         # local Decky plugins folder for local:install (default ~/homebrew/plugins)
```

Every variable is optional: the scripts also take the host (and user) as
arguments, and an argument wins over `.env`. The debug endpoint is only needed
for device inspection; see [cdp.md](./cdp.md).

## Commands

### Build and package

| Command | What it does |
|---|---|
| `pnpm run build` | Production build (minified, `__DEV__=false`), plus the `py_modules/` and `defaults/` folders the package is laid out from |
| `pnpm run build:dev` | Development build: sourcemaps, `__DEV__=true`, debug logging |
| `pnpm run build:dev -w` | The development build again on every file change, on this machine only |
| `pnpm run package` | Packs the last `pnpm run build` into `deck-shelves-v<version>.zip`, with every Python file at its path in the repository, writes its manifest (each file's origin and SHA-256), its CycloneDX bill of materials and their SHA-256 sums beside it, checks the zip against them and starts its backend; refuses a development build, and a backend copy that is not the installed package's |
| `pnpm run core-backend` | Copies the installed core's backend into `src/backend/deck_shelves_backend/` and the data library's it runs on into `src/backend/shelveslabs_data/`; run it whenever the core's version changes |
| `pnpm run package:test` | Runs `package`, then writes a test zip beside it: the same files with package.json at `<version>-test.<UTC time>`, so the loader and the backend's log tell a test build from a release; its manifest marks package.json as stamped from the repository's |
| `pnpm run verify:package` | Checks an existing zip without rebuilding it, against the manifest beside it when there is one; a zip whose manifest names another commit or another core than this tree's is refused first |
| `pnpm run clean` | Removes build output |

### Send to a device

| Command | What it does |
|---|---|
| `pnpm run deck:send` | Development build, copied to the Deck over SSH |
| `pnpm run deck:send:hard` | The same, then restarts the plugin loader and Steam |
| `pnpm run deck:send:release` | Production build without the debug flag, then restarts: what users get |
| `pnpm run deck:send:win` / `:win:hard` | PowerShell version for Windows (OpenSSH, no rsync or bash) |
| `pnpm run deck:send:zip` | Copies the packaged zip to the Deck's `~/Downloads`, for testing "Install from zip" |
| `pnpm run local:install` / `:hard` | Installs into this machine's Decky (no SSH; see below) |

`:hard` kills Steam without waiting, so give a change you just made in the UI
a moment to save before running it.

### Device helpers

| Command | What it does |
|---|---|
| `pnpm run deck:check` | Tests the SSH connection and shows the Decky folders |
| `pnpm run fix:deck:perms` | Gives the plugin folder back to `DECK_USER` (after a failed install) |
| `pnpm run restart:steam` | Restarts Steam on the Deck |
| `pnpm run logs:decky` | Follows the Decky Loader journal on the Deck |
| `pnpm run deck:debug` | Opens the device's DevTools page list in the browser |
| `pnpm run deck:perf` | Battery, CPU and sleep-inhibitor test; see [performance.md](./performance.md) |

## Run locally (Decky already installed)

To work directly on the machine that runs Steam (a Deck, a Linux box or
Windows) that already has Decky Loader:

```bash
pnpm run local:install        # build + copy into this machine's Decky plugins folder
pnpm run local:install:hard   # + restart the plugin loader and Steam (Linux)
```

It never installs Decky. The default location is `~/homebrew/plugins`; if
Decky lives elsewhere, set `DECKY_PLUGINS_DIR=/path/to/homebrew/plugins` (or
`DECKY_HOME=/path/to/homebrew`) in `.env` or the environment. `--no-build`
reuses the existing `dist/`. After a plain `local:install`, reload from Decky
(Developer → Reload) or restart Steam; `:hard` does that for you on Linux
(needs passwordless `sudo` or `DECK_SUDO_PASS`).

## The debug flag

A development build sent or installed carries Decky's `debug` flag in the copied
`plugin.json`, so the loader reloads the plugin each time a new one arrives.
The committed `plugin.json` never carries it; don't add it by hand.

## Checks

```bash
pnpm run dev:check         # typecheck + lint + unit tests, the quick loop
pnpm test                  # Vitest only
python3 -m pytest src/test # backend tests only
pnpm run validate:compat   # the 38 compatibility checks under checks/
pnpm run docs:check        # docs against code, see below
pnpm run validate:ci       # everything CI runs
```

`validate:ci` runs typecheck, lint (ESLint, Biome and ruff), the copy of the
core's backend against the installed core's, the production build, Vitest,
pytest, packaging (which also refuses a file shaped like a secret or holding
personal data), the compatibility checks, the static build checks
(`scripts/build/validate.mjs`), `docs:check` and, last, `pnpm audit` at the
high level, the only step that needs the network. It needs
no device and no `.env`, and it is the command CI runs.

The compatibility checks are bash scripts (the loader seam and the plugin's metadata,
SteamOS 3.5–3.10, CSS Loader themes, coexisting plugins, the plugin's texts,
the Python backend, the build output). On Windows they need Git Bash or WSL.
The core's backend in `src/backend/deck_shelves_backend/` and the data
library's in `src/backend/shelveslabs_data/` are their packages' code: Ruff, the
file-size limit, the compatibility checks and `docs:check` leave them out.

### Docs check

`pnpm run docs:check` fails when the docs drift from the code:

- **Coverage**: every filter type and sort key of the game criteria the core is
  built on (`FILTERS` and `SORTS` of `@open-gaming-tools/game-criteria`) and
  every built-in source is documented in [filters.md](./filters.md); every
  smart-shelf recipe, the retired ones included, in
  [smart-shelves.md](./smart-shelves.md); every shelf and online template in
  [shelf-templates.md](./shelf-templates.md). The last three lists are the
  core's `EDITOR_IDS`.
- **Diagrams**: no HTML entities in diagram labels, fences balanced.
- **Icons**: the logo inlined as JSX matches `assets/icon.svg`. The tab icon is
  compared with the core's by a test.
- **Shipped text**: the README, changelog, release notes, docs and code
  comments contain no internal process or tooling words.

When the core gains a filter, sort, source, smart recipe or template, document it
in the same change that takes the new core. If a coverage check reports
`0 ids`, the list moved: update `scripts/ci/docs-check.mjs` instead of letting
the check pass empty.

### Dependency updates

| Command | What it does |
|---|---|
| `pnpm run update:check` | Lists outdated dependencies, changes nothing |
| `pnpm run update:safe` | Applies updates within the current major versions |
| `pnpm run update:major` | Applies the latest versions, majors included (asks first) |
| `pnpm run update:pnpm` | Upgrades pnpm itself and the `packageManager` pin |
| `pnpm run update:verify` | Typecheck, tests and build after an update |
| `pnpm run update` | All of the above in order, asking before pnpm and major updates |

`--yes` or `YES=1` skips the questions.

## Texts

Most texts are the core's: it ships a catalog per language, and
`src/texts.ts` loads each one but English as a chunk of its own when the
client's language asks for it. The plugin keeps only the texts that name the
loader or other plugins, in `texts/<locale>.json`, one file per language with
`en-US.json` as the base.

- A key of the plugin's catalog must exist in every language, with a text; a
  test fails otherwise.
- When a translation isn't ready, use the English text as the value; never
  leave a key out.
- Text that comes from Steam's own UI is not translated here: it is read from
  the Steam client's localization tokens at run time.
- Other plugins add their own strings at run time with the public API's
  `registerTranslations(locale, dict)`.

## Conventions

- 2 spaces, semicolons, double quotes; `camelCase` for variables and
  functions, `PascalCase` for components and types.
- Biome lints the entry, the bindings, the places, the update, the import and
  their tests (the files `biome.json` lists): a function's cognitive complexity
  stays at 5 or less, with no explicit `any` and no import cycle. Ruff holds the
  backend's own modules to the same complexity.
- Release-notes entries go under `## [Unreleased]`; the `CHANGELOG.md` sections
  and the version are written when a release is prepared, never by hand.
- PR titles follow Conventional Commits; see
  [CONTRIBUTING.md](../CONTRIBUTING.md#pull-requests).

### Diagrams in docs

Diagrams are written as Mermaid blocks in the Markdown, so they render on the
repository page with no build step. Keep them consistent:

- **Quote every label**: `id["Text"]`. Quoting lets a label hold `@`, `()`,
  `/` or `·`.
- **No HTML entities** (`&#64;`, `&amp;`). They show up literally wherever HTML
  labels are disabled. Write the real character inside quotes; `docs:check`
  fails on entities.
- `<br/>` for line breaks is fine; keep node text to two short lines.
- **Colour carries meaning**, and every class pairs a light fill with dark text
  so it stays legible in light and dark page themes:

  | Class | Meaning | Fill / stroke |
  |---|---|---|
  | `ds` | Deck Shelves' own code | `#dbeafe` / `#2563eb` |
  | `contract` | Published contracts (`@deck-shelves/api`) | `#e0e7ff` / `#4f46e5` |
  | `platform` | Steam / Decky host | `#ede9fe` / `#7c3aed` |
  | `data` | Local storage / caches | `#dcfce7` / `#16a34a` |
  | `ext` | Network or third-party | `#fef3c7` / `#d97706` |
  | `sensitive` | High-risk modules (thicker stroke) | `#fee2e2` / `#dc2626` |
  | `opt` | Optional / inert | `#f1f5f9` / `#94a3b8` |

- Say in the text what a colour means when it matters; colour alone is never
  the only signal.
