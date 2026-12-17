# Plugin API

Other plugins add to Deck Shelves through the **`@deck-shelves/api`** package:
shelf sources, data providers whose typed fields conditions and sorts read,
order providers, saved filters, import and export handlers, search and
side-menu entries, statistics and recommendations, translations, and reads of
the shelves, profiles, settings and environment. The package is the reference
for every call and shape, and its migration guide takes a plugin from version 4
to version 5:

- npm: [`@deck-shelves/api`](https://www.npmjs.com/package/@deck-shelves/api)
- moving from 4.x: [MIGRATING.md](https://github.com/shelveslabs/deck-shelves-api/blob/main/MIGRATING.md)

This page only covers what the plugin itself does with the contract.

## Versions

Deck Shelves 3.5 runs contract 5; 3.4.x runs contract 4 and is the last line
on it. An integration states the contract versions it works with in
`apiRange`, and `register` fills it in from the package's version when it is
left out. Deck Shelves mounts an integration only when its own contract version
is in that range. One without a range (anything registered through a 4.x
client) or out of range is refused: it is listed with the reason, and nothing
of it is registered. What a user saved with a refused plugin's entries stays in
their settings for when the plugin comes back on a version that fits.

## The runtime global

The running API is `window.deckShelves`. `register` from the package works
whether Deck Shelves loaded before or after the plugin: an integration
registered early waits and is mounted on the `deck-shelves:ready` event, and
every mount ends on `deck-shelves:teardown`. When two copies of Deck Shelves
run in one client, only the one that holds the global mounts integrations.

## Built-in entries

Deck Shelves' own filter types, sort keys and visibility rules are aliases over
its own fields, of the same shapes a plugin's data provider declares, so a
plugin's field filters and sorts the way a built-in one does. The built-in ids
are those of [filters.md](./filters.md) and [smart-shelves.md](./smart-shelves.md);
use a prefix of your own for yours. `listTriggerCatalog`, `listShelfTemplates`,
`listShortcuts` and `listKeyboardShortcuts` list the built-in rule kinds,
templates and shortcuts.

## The plugin's own integration

The TabMaster import is registered through this same API, as an integration on
contract 5: while that plugin is installed, an import type for the shelf list
and an import handler for a file show in the shelf list and in Settings → Data &
Backup.
