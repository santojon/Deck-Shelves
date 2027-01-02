# Security Policy

## Supported versions

| Version                 | Supported |
| ----------------------- | --------- |
| Latest `main` branch    | ✅         |
| Previous tagged release | ✅         |
| Older releases          | ❌         |

Fixes ship in a new release, so the safest place to be is the latest one.

## Reporting a vulnerability

Report it privately through GitHub Security Advisories:
[github.com/santojon/Deck-Shelves/security/advisories](https://github.com/santojon/Deck-Shelves/security/advisories).
If that isn't available to you, contact me directly before saying anything in
public. Please don't open a public issue for a vulnerability.

Include what you can of:

- the kind of vulnerability and its impact
- steps to reproduce, ideally a minimal case
- expected vs actual behaviour
- logs or screenshots
- a suggested fix (optional)

I look into reports as soon as I can, and may suggest a temporary mitigation
before a full fix ships. Please keep the details private until the fix is
released. Once it is, the fix is noted in the release notes or an advisory,
and I credit the reporter unless they prefer to stay anonymous.

## Scope

In scope:

- handling of plugin settings, imports and exports
- file parsing and metadata processing
- network requests and integrations with other plugins
- local filesystem access by the Python backend
- the update check and update download
- UI injection into Steam
- vulnerabilities in dependencies that affect what ships

Usually out of scope, unless they lead to a practical exploit:

- denial of service caused by unsupported modifications
- problems that only exist in outdated third-party environments
- attacks that need physical access to the device
- theoretical attacks without a realistic path

## How the plugin handles data

- **Local first.** Everything works offline. The online features (wishlist,
  store shelves, prices, game languages) are off by default; with them on, the
  plugin asks Steam's store (`store.steampowered.com`) and Steam's Web API
  (`api.steampowered.com`, for the wishlist and for how many people play a game
  a widget shows, asked with the game's id alone), and has the Steam client ask
  the store which languages your games list. Artwork the Steam client has not
  cached loads from Steam's image servers.
- **The update check is on by default.** It only reads this repository's
  public list of releases from GitHub's releases API (`api.github.com`), and
  sends nothing of yours: no account, no settings, no identifier. Turn off
  **Check for updates** in the panel's Additional features to stop it, or turn
  on **Offline mode** there to stop every request. A download started from the
  updates page asks GitHub for that version's release again and fetches only
  the package that answer names, one download at a time, from this
  repository's release assets on `github.com` and GitHub's asset hosts, and
  only a version newer than the one installed (a pre-release only with the
  pre-release option on), kept only when its SHA-256 matches the digest the
  same answer gives.
- **The wishlist uses your Steam session.** The plugin first reads the
  store's own record of the signed-in account, a request the Steam client
  sends with the cookies it already holds; the plugin's code does not see
  them. When that gives no list, the backend asks the Web API for the
  account's wishlist, with the account's Steam ID in the address. For a
  private list it then reads the session's cookie from the Steam client's
  cookie store (on Linux decrypted by `openssl`, its password on a pipe
  rather than the command line; on Windows and macOS with the key the system
  keeps for Steam) and sends the session's token in the address of that one
  request, the only form the API takes. The token is not kept, and
  the backend removes it from an error's text before logging it.
- **TLS is verified** on the backend's requests; the plugin's other requests
  go through the Steam client's own network stack.
- **Files.** The backend writes the plugin's settings, backups and
  snapshots in its settings folder, a copy of its settings in
  `~/.local/share/deck-shelves/core`, the files you export in Downloads,
  Desktop or Documents, and an update package in Downloads or Desktop.
  Imports and exports take only `.json` files in those folders or the
  plugin's own, without a symbolic link on the way, up to 16 MiB; a
  decoration card's image is read from those folders or Pictures, up to
  8 MiB. Besides those, the backend
  reads the settings Deck Shelves 3.4 left (never writing them), Steam's
  files it integrates with (non-Steam shortcuts' tags, library folders, the
  client's update channel, the
  cookie store for a private wishlist), the TabMaster settings file and the
  CSS Loader themes folder, and system readings for visibility rules and
  diagnostics (`/proc`, the device's identity, mounted drives, and the
  `bluetoothctl` and `wpctl` tools).
- **Your Steam account ID.** To keep settings per account, only a salted
  16-character key of it is stored. The salt stays on the device (in a file
  beside the settings file, not inside it, and in the Steam client's local
  storage), so the settings file, snapshots, exports, the cloud copy and
  reports carry the key and not the ID. The ID itself goes to Steam's Web API
  only for the wishlist, as above.
- **No analytics, and no code from the network.** The plugin runs no code it
  downloads; the backend runs the system tools named above. Other plugins run
  in the same Steam process: what the plugin offers them is its public plugin
  API, and any script there can also call the backend's methods, each of which
  checks its arguments as described above.
- **Few dependencies.** The frontend bundles the Deck Shelves core and the
  libraries it is built on (listed with their licenses in the package's
  `THIRD_PARTY_NOTICES`) and uses the Steam client's own React; the backend
  uses the Python standard library, plus `psutil` for performance readings when
  the system already has it. Each release's checks look up the locked
  dependencies in the registry's advisories, and dependencies are reviewed for
  supply-chain risk and maintenance status when they are updated.

## Limits

Deck Shelves runs inside Steam with the permissions Decky Loader gives every
plugin. Its security can't exceed that of SteamOS, Decky Loader and the other
plugins you install. Keep them updated, install plugins from sources you
trust, and avoid modified builds of this one.
