# Contributing to Deck Shelves

Thanks for taking the time. Commands are in
[docs/development.md](docs/development.md) and the code layout is in
[docs/architecture.md](docs/architecture.md).

## Getting started

You need Node.js 26+, pnpm 12+ and Python 3.11+ with `ruff` and `pytest`
(`python3 -m pip install ruff pytest`). To test on hardware, a Steam Deck (or
another device in Gaming Mode) with [Decky Loader](https://decky.xyz),
reachable over SSH.

```bash
node scripts/ci/siblings.mjs         # the libraries package.json links, beside this folder
pnpm install
cp .env.example .env                 # at least DECK_HOST
pnpm run deck:send                   # development build, copied over SSH
```

On a machine that already runs Steam with Decky, `pnpm run local:install`
installs into the local plugins folder instead.

On Windows, build, lint and tests work natively; the compatibility checks need
Git Bash or WSL, and `pnpm run deck:send:win` sends the build from PowerShell.

## Code

- ESLint, Biome and TypeScript enforce the style: a function's cognitive
  complexity at most 5 in the plugin's code (Biome) and in the backend's own
  modules (ruff), no explicit `any`, no import cycles, files at most 1000 lines.
  New lint suppressions are not accepted; split the code instead.
- Most of Deck Shelves (shelves, filters, the panel, the editors, the settings)
  is the Deck Shelves core package; this repository fills the core's ports from
  the loader and the Steam client. A change to a screen or a feature usually
  belongs in the core; see [docs/architecture.md](docs/architecture.md).
- Comments only where the code can't say it.
- The Home runs inside Steam's UI on a handheld: no polling where an event
  exists, every effect cleans up, stable props on cards and rows. See
  [docs/performance.md](docs/performance.md).
- The plugin's own UI text goes into `texts/<locale>.json` for **every**
  locale (use the English text where you have no translation). Text that Steam
  itself shows is read from the Steam client, not added there.

## Pull requests

1. Branch from `main`.
2. Add an entry under `## [Unreleased]` in `RELEASE_NOTES.md`, in words a user
   understands, without issue numbers.
3. Run `pnpm run validate:ci`; it is the same check CI runs.
4. Test on a device when the change touches the Home, the Quick Access panel or
   input ([docs/qa-manual.md](docs/qa-manual.md)), or say in the PR why it isn't
   needed.
5. Write the PR title as a [Conventional Commits](https://www.conventionalcommits.org/)
   summary, `type(optional scope): summary`, in lowercase and without a final
   period: the squash-merged title becomes the commit and its `CHANGELOG.md`
   line. Add "Closes #123" to the description for an issue it fixes.

A release is prepared by the Prepare release workflow: it writes the
`CHANGELOG.md` section from the commit titles, sets the version and, for a final
release, moves the `[Unreleased]` entries of `RELEASE_NOTES.md` under it. Then
it opens a release pull request. Once that is merged and CI passes on the merge
commit, CI tags it. The tag builds the package and publishes the release, whose
text comes from `RELEASE_NOTES.md`; a tag on any other commit publishes nothing. Don't edit the version in `package.json`, `CHANGELOG.md` or
the version headers yourself.

## Reporting issues

Use the issue forms. The plugin's **Report a bug** button, on its About page,
opens the bug form with the versions and the diagnostics filled in; add the
other plugins and CSS Loader themes you use, and the log if you can.

Security problems go through [SECURITY.md](SECURITY.md), not public issues.

## Maintainer scripts

- `bash scripts/dev/ensure-repo-settings.sh` checks and fixes the repository's
  merge settings (squash only, delete branch on merge); needs the `gh` CLI. A
  weekly workflow checks them, the rulesets and the security settings, and
  fails when one differs.
