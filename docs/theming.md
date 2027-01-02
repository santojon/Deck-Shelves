# Styling the Home

What a theme can select on the Home. Everything the plugin draws there sits in
one area, and the names below are attributes the plugin sets itself, so a rule
on them does not depend on the client's class names.

## The area and the layer

- `#deck-shelves-home-root` holds the core's shelves, right after the client's
  recents row, and goes back there each time the client builds its Home again.
- `#deck-shelves-home-overlay` is the one layer over the Home where the core's
  search and shelf list open, only on the Home.
- A block of the client's that the plugin hides (the recents row or the Home
  tabs, when the settings say so) carries `data-ds-hidden`.

## The parts of a shelf

- `[data-ds-card]` is a card; `[data-ds-no-art="true"]` is a card without art.
- `[data-ds-part]` names a piece: `row-cards`, `card-art`, `card-text`,
  `compat`, `hero`, `hero-art` and `single-hero`, the one art behind the whole
  Home.
- `[data-ds-recents="true"]` marks the area while a shelf replaces the client's
  recents row.

A card and its art also carry the client's own classes, so a rule on those gives
them its colours, corners and shadows. Their size stays the row's: with the
native size matched it follows the client's cards, and otherwise it is the
plugin's own.

The only piece selected by a class is the art of a row's end card, which has
no attribute of its own.

## Which theme styles the Home

Each CSS Loader theme that is on shows as attributes of
`#deck-shelves-home-root`. One stylesheet of the plugin then
carries each look over to the core's rows and cards.

| Attribute | Set when |
|---|---|
| `data-ds-theme-big-art` | the client shows its layout with one large piece of art: the shelf in the recents' place takes the window with its own, and the next shelf's art stays out of it |
| `data-ds-theme-no-hero-gradient` | a theme takes the fade off the art behind the recents row: every shelf's art loses its own and stays out of the shelf above, and the one art behind the whole Home loses its darkening |
| `data-ds-theme-hero-fullscreen` | a theme draws the recents row, or the art behind it, as tall as the window; the large-art layout keeps its own height; while the settings hold `forceThemeCss`, the shelves also leave no gap and the art there has no fade |
| `data-ds-theme-no-home-text` | a theme hides the names over the recents' cards; the shelf there hides its own |
| `data-ds-theme-tilted-home`, `data-ds-theme-tilt-method` (`skew`, `3d`), `data-ds-theme-tilt-direction` (`one-way`, `opposites`) | a theme sets `--ren-tilt-angle`: the cards are drawn at an angle |
| `data-ds-theme-gray-uninstalled` | a theme sets `--uninstalled-grayscale`: games that are not installed turn grey |
| `data-ds-theme-focus-round-compat` | a theme takes the client's focus mark off its cards and its ring |
| `data-ds-theme-clc` | a theme restyles the box of a card without art; one word per option it has on |
| `data-ds-slh` | a theme sets `--SLH-lift-hero-px`: the Home is held to the window's height, with the recents row at its foot |
| `data-ds-centered` | a theme sets its side padding variable |
| `data-ds-obsidian` | a theme sets `--obsidian-main-color`: the hero art turns grey |
| `data-ds-round`, `data-ds-round-ring` | a theme rounds the client's focus ring; the second says which ring it asks for |

The focus ring's marks also go on the page's root, since the ring is on every
page of the client. The client's heading colour and page background reach the
rows, the theme's corner reaches the panel, the dialogs and the cards, and the
fill and letters a theme gives the client's toggles reach the new badge. The
grey of uninstalled games stays off the store's games outside the library.

## The panel, the settings and the dialogs

Their switches, sliders, buttons, fields, dropdown rows and sections are the
client's own, so a theme that styles the client's controls styles them too.
What the plugin draws itself takes the client's colours, corners, font and focus
look, and follows a theme change at once.
