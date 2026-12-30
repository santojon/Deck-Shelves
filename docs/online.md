# Online Features

Online features are off until you turn them on. They add Steam Store data to
Deck Shelves: your wishlist, the store's deals, and price and discount sorts.
Requests go only to Steam's own servers, the data is kept on the device, and
your shelves keep working offline.

<p align="center">
  <img src="../assets/screenshots/qam-online.png" alt="The panel's Online Features section" width="320">
</p>

## Turning them on

Open the panel's **Online Features** and turn on **Enable online features**.
The first time, a notice says what is fetched and what goes to Steam: your
Steam ID, and your session's token when your wishlist is private. Neither is
kept or sent anywhere else. The section then shows:

- **Wishlist source**, for shelves of your wishlist, read once a day.
- **Price / discount sort**, for the sorts by price and discount. Prices are
  read only when a shelf needs them and kept for six hours.
- **Non-Steam game metadata**, at the Advanced level: store details for
  non-Steam games, read only when the device does not have them.
- **Sync settings across devices**, which keeps your settings in sync through
  your Steam account (not Steam Cloud). It is still experimental.

**Offline mode**, in Additional features, turns every online request off at
once without changing these switches.

## Shelves from the store

**Add shelf** has an Online tab: all your wishlist, wishlisted games on sale,
wishlisted games that are free for now, and any store game that is free for
now. A shelf of your own can take the wishlist or the store as its source, with
price and discount ranges in its Online tab (see
[the shelf editor](shelf-editor.md)).

Cards in these shelves carry a discount badge, which can show the discount,
the sale price or both. **Exclude owned games** hides games with the same name
as one in your library, non-Steam shortcuts included.

Online shelves have **Refresh cache** in the panel's shelf menu, the card menu
and the card at the end of the row, which reads the wishlist, store and price
data again.

## Game languages

The **Game language** filter can tell a game's interface, subtitles and audio
apart only with online features on: the Steam client then asks the store which
languages the games of a shelf with that condition list, in the background, and
the plugin keeps the answers for two weeks. **Game languages** under **Cache
management**, in the settings page's Advanced tools, shows how much is kept and
clears it.

## Friends

With online features on, filters and smart shelves can use what your Steam
friends play: a game a friend is in now, one played lately, or one owned by a
number of your friends. The **Friends playing** smart shelf stays empty until
a friend plays something.
