# Release Notes

What changed in each Deck Shelves release. This is the text used for the GitHub
release and the announcements. Technical detail is in
[CHANGELOG.md](CHANGELOG.md).

## [Unreleased]

- **Installed means installed on this device**: a game that is only on another of your devices no longer counts as installed here. It leaves the shelves of installed games, the smart shelves and the Statistics count, and its card offers to install it. Ready to Play and the Remote Play location filter still find it. An alert on such a shelf does not tell these games as having left it.

- **Scheduled updates apart from pending ones**: a new filter, Update scheduled, finds the games whose update Steam left for later. They leave the shelves that filter by Update pending, which now shows only what is pending at the moment, and the Statistics count of pending updates. A card's icon no longer marks a game with a scheduled update as having one pending.

- **Filter by private games**: a new filter finds the games you marked as private on Steam, or leaves them out when negated. Your other shelves show them as before.

- **Two filters that do not guess**: while Steam has not said whether a game is private or has a scheduled update, that game is left out of the filter and of its opposite.

## [3.5.2] - 2026-12-24

- **Card shortcuts work again**: a combination of buttons (X + Y, L2 + R2, a button pressed twice), a stick's click or a key set to hide, highlight or launch the game with the focus does it again. A press that completes a combination runs only that action. The back buttons (L4, L5, R4 and R5) still do nothing.

- **Manual order stays**: saving a shelf in the editor no longer changes its order or loses the list of a shelf in manual order. An order already lost does not come back on its own; a restore point from before brings it back.

- **Edits over a profile a trigger holds stay**: what you change while a trigger keeps a profile on, such as "Hide recent games" or a new shelf, is still there after the second restart. A change an earlier version already put back has to be made once more.

- **Sync keeps every shelf**: joining the settings of two devices no longer drops a shelf saved without a date, a damaged synced copy no longer stops a device from syncing, and a device that could not read the synced copy no longer writes over it.

- **Full backup on more systems**: saving a backup or a picture works where the home folder is a symbolic link, as on some Linux distributions.

- **Play history**: changes to a shelf stay in the order you made them when the device was short of space, and the oldest month is no longer emptied on a device that keeps the history in Steam's own storage.

- **Back to View more and Refresh**: closing search or the shelf menu opened from the card at the end of a shelf returns to that card, not to the game beside it.

- **The Rewind at the Light level**: Settings → Statistics shows at Light too, with your Rewinds and their two switches alone, so past years can be opened after 6 January.

- **For plugin authors**: `getFocusedCard` answers no card while the focus is on View more, Refresh, the Rewind card or a decoration.

## [3.5.1] - 2026-12-23

- **Recently played updates without restarting Steam**: a game you just played moves up in the shelves sorted by last played as soon as you are back on Home.

- **A smaller download**: the package is over a quarter smaller, with the same texts in every language.

- **Back to where you were in each shelf**: moving up or down to a shelf returns to the last game you were on in it.

- **Online shelves no longer offer the library**: a shelf that joins only wishlist and store games no longer ends with a "View more" that opens your library.

## [3.5.0] - 2026-12-22

- **Steam client**: 3.5 runs on the Steam client builds that run their interface as ES modules, under Decky Loader 4. On an earlier client build, keep 3.4.2.

- **Play history with its own controls**: Deck Shelves keeps on the device which games you open, when and for how long, and how you use your shelves, and sends none of it anywhere. Statistics, Suggestions and the Rewind read it, and backups and restore points carry it. It is on by default; Settings → Data & Backup → Privacy and history turns it off, or removes a year or all of it.

- **Deck Shelves Rewind**: once a year, on one day between 15 and 23 December, Deck Shelves tells the story of your year of play, in chapters that end with the kind of player the year made you. A row in the panel opens it until 6 January, and a card at the top of the Home until you put it away. Each card can be saved as a picture or copied, the year's games can become a shelf, and past years stay in an archive in Settings → Statistics.

- **Alerts**: an alert follows a shelf or a saved filter and tells you when a game enters it, or leaves it if you ask, such as a wishlist game going on sale. Alerts are checked while you are not in a game, and the Alerts tab in Settings says where each one stands.

- **Statistics from your play**: the Statistics tab adds how you have been playing lately, from the play history, and the archive of your Rewinds.

- **Games to discover**: the Suggestions tab picks games from your library on the device (ones to pick up again, added recently, never started, like the ones you play most, and more), each with the reason it is there, and any set can be saved as a filter.

- **QuickLayer's fields**: with QuickLayer installed, shelves can filter and sort by the play it records on the device (sessions, time and days played, the average and last session, battery per hour), and "Played with QuickLayer" is a shelf source.

- **Sharing a shelf**: Share, in a shelf's menu, gives a short code; Import shared, in the panel and in Data & Backup, adds the shelf on another device. What only makes sense on yours, such as a condition on your friends, stays out.

- **Interface level**: the Light mode and Advanced mode switches are now one choice of three, Light, Normal or Advanced, picked right in the panel's row, and a search hit in another level offers to switch to it.

- **Data & Backup**: the Backup tab is now Data & Backup. It shows what the data takes, and **Export all data** writes one file with your settings, history and archived Rewinds that any device reads back.

- **Your 3.4 settings come along**: the first time 3.5 starts, it takes from 3.4 your shelves, smart shelves, saved filters, profiles, snapshots, statistics, play history, pinned games, queue and custom tags, with each Steam account's own shelves on a shared Deck, and says "Settings imported from Deck Shelves 3.x" once. Nobody is asked again which account owns which shelves. The update changes nothing of 3.4: its files, what it kept in Steam and its synced copy stay as they were.

- **Going back to 3.4**: installing 3.4 again shows your settings as they were the day you updated; what you changed in 3.5 is not there. Clearing the update, tabs, theme discovery or adaptive timeout cache in 3.5 also clears what 3.4 kept there, and 3.4 builds it again.

- **Updating again after going back**: 3.5 opens with its own settings, as you left them in 3.5. What you changed in 3.4 meanwhile comes over only when you ask: "Import from Deck Shelves 3.x" in Settings → Data & Backup shows when 3.4 last saved and what it holds, and takes a snapshot of your 3.5 settings before it brings 3.4's in.

- **Settings sync between 3.4 and 3.5**: with sync on, 3.5 reads the copy 3.4 synced once, at its first sync, and keeps a copy of its own after that. A device still on 3.4 and one on 3.5 no longer sync with each other; update both to keep them in step.

- **What 3.4 does not understand**: 3.5 keeps pinned games, the queue and custom tags with your settings, and saves conditions on data other plugins add; 3.4 reads neither, so a backup made in 3.5 and restored in 3.4 goes without them.

- **Plugins made for version 4 of the Deck Shelves API**: plugins that add shelf sources, filters or sorts through it stop working in 3.5 until they move to version 5. The shelves that use them keep their settings.

- **TabMaster tabs with a preview**: "Import from TabMaster" in the shelf list now shows every shelf it would create from your TabMaster tabs, in their order, with what did not come over exactly (a filter left out, a close match, a sort), and imports the ones you keep ticked after your shelves, in one go, with a snapshot first. Hidden tabs become hidden shelves, a tab that matches no game comes in turned off, and each tab keeps the kinds of apps and the hidden games setting it had. Settings → Data & Backup can also import a copy of the TabMaster settings file. Files from its 3.2 release come over too: a local collection becomes a copy of its games on the day of the import, said in the report; one this account does not have matches no game, so a tab that depends on it comes in turned off, with the reason and, when the file keeps it under another account, which one; local collections no tab uses are counted and left out; the Steam Machine and Steam Frame compatibility filters keep their level. Each of Steam's own library tabs a file can hold becomes the shelf source of the same rule, Ready to Play, Great on Steam Machine, Great on Steam Frame, SteamOS Compatible, Non-Steam and Soundtracks included; Collections is listed as skipped.

- **Deck Shelves in the Quick Access tabs**: the new "Native integrations" switch, right after Enabled in the panel, puts a Deck Shelves section at the top of the client's own Quick Settings tab, turned on by you after Deck Shelves asks. There you choose the active profile, turn automatic switching on or off, see the profile a trigger holds, and open Profiles.

- **Deck Shelves' own Quick Access tab**: with its option on, in Experimental, the tab sits in the block of plugin tabs after Performance, below QuickLayer's tab when both are installed, and a tab another plugin already keeps right after Performance stays where it is. Steam still knows it as the tab it knew in 3.4, so the menu opens on it again when you left it there.
- **The own Quick Access tab without a restart**: turning its option on or off shows or removes the tab right away, and Steam no longer asks to restart.

- **Update downloads**: Download fetches only a release newer than the one installed, a pre-release only with the pre-release option on, and opens only Deck Shelves' own release pages; pressing it again while a download runs does nothing, and a download that takes longer than 45 seconds stops. A download that fails says why in its notice and saves nothing; the release page opens only for a release without a package. Pressed with no newer release, or with no answer from GitHub, it says so. The package goes to your Downloads folder, or to Desktop without one. A file already there with the package's name is kept: the new package is saved next to it as `deck-shelves-v<version>-2.zip`, and the toast says where. At start, update checks stop retrying while update notices are off.

- **Your wishlist through your Steam session**: Deck Shelves reads your wishlist from the Steam store's record of your account, with the session the Steam client already has. Only when that gives no list does it ask Steam's Web API, with your account's ID and, for a private wishlist, your session's token, as before; that read gives up after 15 seconds.

- **Coming from a 2.x version of the Decky Store**: a zip's install does not find 2.x's settings on its own. Export your settings in 2.x, then in 3.5 set the interface level to Advanced and, in Settings → Advanced tools, import the file under Snapshots and restore it.

- **Fewer wishlist requests when they fail**: when your wishlist cannot be read (offline, no answer in time, or an error), Deck Shelves keeps the last list it read and waits before asking again, instead of asking at every refresh.

- **Safe Mode you can get out of on the spot**: leaving Safe Mode brings your shelves back to Home right away, without restarting Steam, and its notice goes only once that is saved; if Steam does not save it, Safe Mode and the notice stay. Safe Mode still turns on when Home did not finish loading on three of the last six starts, and a start where Home never opened no longer counts. Settings → Advanced tools → Diagnostics shows whether Safe Mode is on and how the last six starts went, and ends with a recovery that works even without Home: export everything first, leave Safe Mode, clear the start records (your settings, game lists, profiles, snapshots and accounts stay) and clear every cache, each saying what it clears before and what it did after. The Safe Mode notice offers the same, and "Report issue" there sends Safe Mode's state with the report. Clearing every cache now also clears what 3.4 kept in Steam and 3.5 no longer reads.

- **Bug reports fill the form**: "Report a problem" fills the interface mode, the Safe Mode line from Diagnostics and the version lines of the issue form, which arrived empty before.

- **Releases you can check**: each release's ZIP comes with a list of every file in it and where it comes from, a list of the libraries it includes with their licenses, and SHA-256 sums, and a release is published only after its build provenance checks out (`gh attestation verify <file> --repo santojon/Deck-Shelves`). Diagnostics also shows the core the backend runs, and says so when the plugin and its backend come from different builds.

- **"Force CSS Loader themes" is gone**: your CSS Loader themes reach every shelf on their own, so the Experimental section no longer has the switch.

- **Steam's own controls again**: the switches, sliders, buttons, fields, dropdowns and sections of the panel, the settings and the dialogs are Steam's own again, as in 3.4.2, so they follow the active theme. What Deck Shelves draws itself takes Steam's colours, corners, font and focus look, and a theme change reaches it at once.

- **Copied diagnostics in English**: the lines about Steam, the theme and other plugins in the text Diagnostics copies are in English, as in bug reports.

- **Filter shelves**: a filter shelf without any condition shows your whole library, minus the games you hid from it, instead of staying empty, and one without a sort of its own uses the sort chosen in the general editor. A shelf marked as manual stays in manual order even when its filter has a sort of its own, and the first decoration card in a filter shelf puts a manual order in the filter that the Home follows.

- **Composite shelves**: the filter for the children applies to every child, local and online, together with each child's own filter. In manual order without a base order, the games you did not place keep each source's order instead of going by name.

- **Sorting**: "Sort: descending" with no sort chosen changes nothing; it used to sort by name, backwards. Price sorts order by price wherever a price is known, in any source, and break ties by name. On a sorted library tab, of two shortcuts with the same name the shelf keeps the one that comes first in its sort.

- **Random orders hold still**: a shelf's random order stays the same for the time chosen in "Shuffle again" (24 hours by default), also after a Steam restart, past midnight and when another plugin refreshes the shelf; Refresh shuffles it right away, and a time of 0 shuffles at every start, as 3.4.2 did. The first start of 3.5 keeps the order 3.4.2 last drew while its 24 hours last. A random recipe's draw stays the same while the plugin runs.

- **Search**: the Quick Access panel, the settings and the documentation each have a search field at the top. It finds rows, sections, tabs, headings and your shelves and profiles by name, in your language and in English, and takes you there: it opens the sections on the way and moves the focus to what you picked. A row the panel hides is opened in the side column, and a row that only shows with another switch on leads to that switch. On the Home, search also finds your shelves by title and moves to the shelf's first game. Its field over the Home says "Search games" until you type.

- **Prices and "New"**: discount and price filters leave out games without a price; with no price known they used to show the whole library. "New" looks at the purchase date, or the date the game entered your library, so a recent update no longer makes a game look new.

- **Online metadata**: with it on, sorting by metacritic, review score or release date fetches the missing data on every kind of shelf (tabs, store, composite and filter shelves without conditions included), not only on filter, collection, recipe and list shelves. A store request that got no answer is asked again on the next pass instead of being kept as "no data" for 14 days, and in offline mode the screensaver no longer fetches store screenshots.

- **Hand-written settings**: filters and visibility rules with values no editor writes, by hand or by another program, are read as stored. A level outside the scale or a collection id with spaces finds nothing, a limit or an hour written as text counts as a number, and a value that cannot be read leaves its condition without effect.

- **Art you set for a game**: a cover, background or logo you set for a game in Steam shows on its cards, behind the shelf and in the logo's place as soon as Steam saves it, without restarting Steam.

- **Visibility rules**: the Holidays rule keeps its date ranges when saved and applies on the right days after a restart, a regular shelf's visibility rules apply on the Home too, and smart shelves that depend on the dock, charging or an external display show and hide the moment that changes.

- **Surprise Me** with an automatic count shows 2, 3 or 4 recipes a day instead of 1, 2 or 3, and with smart shelves on and no regular shelf, the Home shows the smart shelves.

- **"Use shelf as Recents" where there is no recent games row**: the row hides as with "Hide recent games", and a row another plugin has taken stays as that plugin left it.

- **Empty shelves set to collapse** ("Collapse when the shelf is empty") show their collapsed title, "+ title", while they have no games.

- **The focus after hiding**: hiding a game or a shelf from a card's menu moves the focus to the next card, or to the row below or above; before, no card kept it. A shelf's menu opened from the Quick Access panel closes the side column first and opens in front of it.

- **Side navigation and search**: the side navigation shows each shelf by its saved title, without the "+ " of collapsed shelves or the id of shelves that hide their title, and the D-pad goes through the plugins' entries below the shelves and wraps around. Search finds the games of the shelf shown in the recent games row, under that shelf's title, and with "Open virtual keyboard" off it no longer asks for the keyboard.

- **Screensaver**: in Safe Mode it leaves Steam's idle timers alone, so the screen dims as without the plugin, and with the plugin off it stops and Steam's idle timers come back. The button that wakes it only closes it, without launching the card's game or moving the focus; over a search or the side navigation it closes the search, keeping the text, and gives the focus back to the card. With no image to show, or where it cannot open, it tries again after your next input instead of every second.

- **Side column and editor**: the column's General tab has the "Show description" switch, and the eye on a lower row of the showcase, screensaver or search hides that row in the panel. The editor's tab list shows Steam's own tabs, Ready to Play (installed here or on another of your computers, without the games your account cannot play now), Soundtracks and the device and controller tabs among them, with collections under the Collection type (a shelf saved with a collection as its tab keeps showing it); a shelf made from the Favorites template keeps its tab when saved without opening the list; the "Library available" rule shows "Internal" instead of a key name; and a title of only spaces becomes "Shelf", like an empty one. The column now opens beside the panel rather than over it, so the panel stays in view and is no longer dimmed; the D-pad moves through the column's rows without scrolling the panel behind it, a left press goes back to the row that opened it, and a dropdown in it opens over it and returns to its control.

- **Importing by category** opens with the file's categories already ticked, again for every file you read.

- **Profiles that keep only some settings**, such as one imported with only "Hide recent games", change only those settings when applied.

- **Switching Steam account** while the plugin runs asks the account question at once, without waiting for a restart.

- **Snapshots**: restoring one first takes a snapshot of what it replaces ("Before a restore"), an exported snapshot leaves out the other accounts' settings on the device, and the list no longer shows the copies set aside as unreadable, which never restored.

- **Your Steam account ID stays on the device**: recipe answers no longer keep it and no plugin receives it; a plugin that gives data per account gets a value of its own instead. Right after Steam starts, until the account is recognised (5 to 15 seconds), recipe smart shelves ask again instead of reusing their kept answer, so a random recipe can change order in that moment.

- **Diagnostics** outside Linux, the copied text and the problem report no longer show the computer's name as its model.

- **Traditional Chinese** (Taiwan, Hong Kong and Macau) has its own translation.

- **For plugin authors**: `getIntegrations` lists the plugins registered through the API, once per name, as installed while they are mounted; plugins 3.4 found on its own no longer appear. `getEnvironment().isGamepadUi` is always true and `os` names the system Deck Shelves runs on. `getAssetUrls` answers the art Deck Shelves already has for an app: for one no card has shown yet the first read is empty and the next one has it, and the blurred hero and the store background are empty.

## [3.4.2] - 2026-12-01

- **Works on the current Steam Client Beta with the newest Decky Loader prerelease**: Deck Shelves' own Quick Access tab shows again, the settings sidecar uses the whole panel width, the first focus stays on Steam's recent games row when it is shown and on the first shelf when that row is hidden, one press moves from there, a card's menu is Steam's own game menu with the Deck Shelves entries (also with the recent games row hidden), the art behind a shelf used as the recents row is that shelf's first game, closing the shelf list without a pick returns to the card you were on, and the art behind a shelf shows the first time you select a game after a restart instead of only after moving away and back.

- **The Round theme reaches all of Deck Shelves**: cards, the selection marks in the editor preview, the focus ring, and the boxes and buttons of the Quick Access panel (the three buttons beside its title too), the settings pages and the dialogs follow the theme's corner radius. Steam's own controls outside Deck Shelves stay square on the current Steam Client Beta until the theme loader supports it.

- **A dot on the Deck Shelves icon when something needs you**: blue when an update is available, amber in Safe Mode and red when the Home shelves or the recents replacement failed, the same colours as the notices in the panel. It shows on the plugin's Quick Access tab and on its entry in the plugins list, and goes away when the notice does.

- **The first card keeps its focus after the Home opens**: a few seconds after start the first card could lose its focus for up to three seconds, and a D-pad press in that moment did nothing.

- **A game's menu opens on the first press**: with Steam's recent games row showing above the shelves, the first press of the menu button on a shelf card after Steam started only dimmed the Home, with no menu until you pressed B. It opens right away now.

- **Simpler text**: tips, descriptions and help pages are shorter and plainer in every language, and the Filters help no longer says that Store tag, Friends and Achievements filters don't work yet.

- **A new filter editor**: each condition is a section that opens to edit it. Closed, its header shows the type, the value, whether it is negated, and a check mark or an X beside the arrow for complete or not. Negate, remove and add are icon buttons, choosing whether all or any of the conditions must match takes one press, and the focus stays in the list as you add or remove conditions.

- **Any condition can be negated**: every filter type offers Negate, for shelves like "everything except…". The Integrations tab no longer marks filter types as invertible, and the source resolver inspector says "negated".

- **Grouped conditions stay safe**: a condition that holds others keeps them when you switch it to another grouping type, and it cannot change to a type that would drop them.

- **A cleaner Quick Access panel and dialogs**: list rows open their actions from a compact menu button, action bars spread their buttons evenly, and the panel, its lists and the dialogs are restyled. Collapsible sections in dialogs get the panel's look and a visible focus ring.

- **Clearer labels**: the shelf editors' title reads "Edit shelf:" with the shelf's name, the sort label reads "Order by", and the name field is the client's own labelled text field.

- **For theme authors**: several CSS classes have new names; the [CHANGELOG](CHANGELOG.md) lists each one.

- **Collection shelves show exactly what the collection holds**: the shelf reads the collection by its id from the Steam client and shows its current games, dynamic collections included. Collections with similar names no longer mix.

- **Sorting by size, release date, metacritic or review score works on the Deck** without the online enrichment, and the templates that pick small games or well-reviewed ones (Short battery, Travel mode, Low battery, Forgotten gems) find their games again.

- **Conditions, sort keys and templates read what the Steam client really has**: store tags (by name in your language or by id), friends who own a game, achievements (count, percentage, not completed), Family Sharing, the "at least N of", "any of" and "none of" groups, the Almost finished, Couch gaming, Co-op ready and Party games templates and the Dynamic collections source. Options that read data the client never provides are gone (launch counts, session length, install date, storage device, executable type, DLC and soundtrack ownership, the launcher libraries); duplicates are rewritten to the option they repeat when your settings load. A shelf that still names a removed option stays empty and shows "Unavailable" in the editor.

- **Dynamic collections are marked** with a bolt in the collection picker.

- **Steam features and purchase date conditions**: filter by the features Steam lists for a game (single-player, co-op, cloud saves, controller support…) and by the date you bought it; store tags can require any or all of the tags, and release dates can be "unknown".

- **TabMaster 3.1 tabs import whole**: every filter of a TabMaster tab becomes the matching condition here, dates, achievements, friends, tags, features, SD card and install folder included.

- **Pinned games first, then recently played**: a new "Source order" sort lists the sources of a shelf one after the other, each with its own sort, and built-in lists (pinned games, play history, the queues) and smart shelves can now be added as sources. Pinned games come last pinned first; reverse the sort to start from the first one.

- **A sort and a game limit for each source**: each source of a multi-source shelf can pick its own games with its own sort and limit, under any shelf sort, for example the three most played installed games and the two latest pinned ones; the shelf's sort and game limit then order and cut them all.

- **Arrange each source by hand**: set a source of a multi-source shelf to Manual, choose Arrange games and move its games in the preview, for example four chosen launchers first and then a collection by last played. The source's game limit keeps the first ones.

- **The Quick Access side panel opens again**: on the current Steam client the extra settings column next to Quick Access shows up again. Its dropdowns show their options over the Home, and the side panel comes back on that setting once you pick one or go back. The eye button of each section is centred on its row.

- **Hidden gems is back**: never-played games with a high review score, best first.

- **The discount badge can show the sale price**: choose the percentage, the price as the store writes it in your currency, price and discount, or discount and price, and choose separately what the selected card shows, for example the discount on every card and the price too on the one you select. Set it in the Visual settings for every shelf, or choose "Per shelf" there and set it in each shelf's Display tab. With both values the badge is a compact two-part tag instead of a long line of text.

- **The Home opens on the recent games row**: with "Use shelf as Recents" on, or with Steam's own recent games shown, the focus stays on that row when the Home opens, after a restart or back from a game, instead of jumping to the first shelf below it a moment later.

- **Back on the game you opened**: after opening a game from one of the plugin's shelves, the focus returns to that game's card when you come back within ten minutes, instead of landing on the recent games row or the first shelf.

- **"Use shelf as Recents" works when the first shelf is empty**: if your first shelf has no games at the moment, for example one that lists downloads and updates, the row shows the next shelf that has games, and goes back to the first one as soon as it fills.

- **A manual order keeps your top games when you lower the game limit**: the games you placed first stay first and the limit cuts the end of the list. Before, they could move to the end of the editor preview with a "+" mark and disappear from the Home.

- **The side navigation looks like Steam's own Settings list**: the row under the cursor gets Steam's highlight, and themes that restyle Steam's list apply to it too, while the shelf on screen reads in bold. The recent games row is listed again whenever it shows on the Home, also when a shelf fills it. The tab at the top of the Quick Access side panel looks like Steam's page tabs.

- **Settings save with only smart shelves**: after every regular shelf was removed, a smart shelf with its own sort made every change fail to save.

- **Filter shelves keep the order you chose**: sorted by Deck compatibility, controller support, app status, friends, achievements or Family Sharing, a filter shelf was listed by name.

- **Focus stays on the card you came back to**: right after Steam starts, or after opening the same game twice in a row, the Home no longer moves the focus away from it.

- **Turning off Hide recents always brings the Recent Games row back**, also after a plugin reload or update in the first seconds after hiding it.

- **Shelves stay below the Recent Games row** when one of your shelves has "Recent Games" in its name.

- **Offline mode stays offline**: Deck Shelves no longer looks up missing descriptions, ratings or platform data on the Steam store; what was fetched before is still shown.

- **Clearing the theme class cache** in Advanced settings no longer drops the native card look from shelves until the next restart.

- **Other plugins fit in**: filter types, sort options and smart-shelf modes added by other plugins appear in the shelf editors beside the built-in ones. A shelf that uses one shows "Unavailable" and stays empty while that plugin is not running, and keeps the setting for when it is back. The "External source" type appears only when a plugin provides a source, and shelves that picked a built-in list there now show that list.

- **Non-Steam games in smart shelves**: Roulette, Daily Pick and Weekly Rotation include them; Recently Played, Long Sessions, Backlog Rescue and Rediscover when Steam tracked their play time; Couch Gaming, Party Games and Co-op Ready when Steam reports the store category; On Deck and Picks for this device when the minimum compatibility is Any. Shelves that need an empty play history, disk size, ratings or the purchase date leave them out.

- **Filter the combined result of a multi-source shelf**: "Combined result filters" in the editor's filter tab apply after the sources are joined or intersected (for example Wishlist + Store at 30 % off or more, then only shared or split screen games), and saved filters work there too. Games whose store data has not arrived yet are left out until a later refresh, and the preview says so. With Online features off or Offline mode on, only data already on the device is used. An earlier version that opens and saves the shelf drops these filters.

- **Play together**: conditions for local multiplayer, local co-op and local versus on the same screen (LAN, online-only and Remote Play Together games never count), for your library and Store games. Templates build shelves from them for My library, Steam Store or both, optionally only borrowed games in the library part, and a Borrowed games template lists what your Steam family lends you. Store games come from the deals, free and popular lists Deck Shelves already reads.

- **Store prices keep your currency**: discount and price shelves no longer switch a game's price back to US dollars after the store list is read again.

- **Online shelves fill sooner after you connect**: a wishlist or store shelf that came up empty while offline or before sign-in tries again after about a minute instead of ten.

- **Moving a shelf from a game's menu on the Home** follows the same list as Quick Access: with the unified list on, every shelf can move, and Move up or Move down steps past shelves that are hidden or have nothing to show, so the shelf really moves on screen. The focus stays on the same game.

- **Big Art with a shelf logo**: the first shelf stays where it was and the logo sits in the art above the shelf title, instead of pushing the games under the button bar.

- **Back on the same game with "Use shelf as Recents"**: coming back from a game's page to a shelf below the recent games row puts the focus on that game again instead of on the row.

- **Store shelves cope with Steam's request limit**: when the Steam store stops answering game details for a while, Deck Shelves waits before asking again instead of asking on every refresh, and Refresh cache on an online shelf reloads the store list together with the game names.

- **A shelf's menu from the Quick Access side panel** closes the side panel first, so the menu shows over the Home and Quick Access steps aside, as it does for Steam's own menus.

- **One look for the Quick Access notices and the library location icons**: the update, safe mode and error notices share the welcome notice's layout (title, short text, Steam's buttons) and keep their own colors; the update notice has short Download and Dismiss buttons side by side, and the library location condition shows drive, SD card and network icons instead of emoji.

- **Cloud sync no longer saves over and over**: on a device that synced a shelf or profile deletion more than 60 days ago, settings kept being saved several times a second; they now settle after one round.

- **Safer updates**: an update download is checked against the published release and discarded if it doesn't match.

- **A smart mode as a shelf's source**: a new regular shelf can take a smart mode, such as Recently played or Hidden gems, as its main source, with the shelf's own sort and look.

- **The editor preview shows your discount badge choices** (price, discount or both, and the selected card's style) while you create or edit a shelf.

- **A roomier shelf editor**: it uses the dialog's full width and scrolls to every option and to Save and Cancel with the controller. Options are grouped by what they change: Source for which games show (now with "Deduplicate by name"), Visual and Display for the look, and a new Auto tab for auto-pin and auto-collapse.

- **Smaller fixes**: Move up and Move down in the unified shelf list keep the shelf within that list, as dragging does, and the profile row's button hint reads Actions instead of Apply.

- **Daily Pick and Weekly Rotation change at your midnight**: they used to change at midnight UTC (for example 21:00 in Brazil).

- **Both shelf editors are laid out the same way**: in the smart shelf editor, "Deduplicate by name" is in Source and auto-pin and auto-collapse are in the Auto tab, as in the regular editor; dialog buttons keep Steam's own size; and the editor tabs have shorter names (Online, Extra, Smart, Auto) so they fit on one line. The tabs are centred with L1 and R1 hints at the ends, L1 and R1 cycle from the last tab back to the first, and the title, name field, result count and preview line up with the options.

- **Readable drive names in the library location condition**: a drive shows its volume label, and an SD card with no name shows Steam's own "MicroSD Card" instead of a long id.

- **Fewer pointless prompts and toasts**: a clean install no longer asks whose settings to use when there is nothing to adopt, that question no longer stays on screen after the plugin reloads, and "Settings updated from another device" only shows when something you can see changed, and a profile switch toast only appears when the profile actually changes. After closing a question at startup, or when the shelf used as Recents fills in, focus stays at the start of the Home instead of jumping to the second shelf.

## [3.4.1] - 2026-11-02

- **Profiles say whether they switch your shelves**: a profile that also switches your shelves is marked "Includes shelves", you can turn that on or off at any time, new profiles include the shelves by default, and every profile text and prompt now says what applying it really does.

- **A restore point before every risky change**: switching profiles (by hand or by a trigger), importing anything and signing in with a different Steam account first save a snapshot, labelled with what made it.

- **Snapshots are easy to find**: the Backup tab explains backups and snapshots, says when the last one was made and has a **Restore a snapshot** button; recovery notices lead there. The snapshot screens say when snapshots are made and how long they are kept.

- **No more leftover files**: unreadable settings copies and interrupted writes no longer pile up, and **Delete all** clears every snapshot and leftover while keeping your current settings.

- **Importing is clearer**: **Choose file…** comes first, the screen shows whether the file is there before you confirm, a missing `deck-shelves-shelves.json` falls back to your full `deck-shelves.json` backup, and failed imports say why.

- **Each Steam account keeps its own shelves**: on a shared Deck, every account that signs in gets its own shelves, smart shelves, saved filters and profiles, and switching accounts swaps them (with a snapshot first). A new account is asked whether to copy the current shelves or start fresh; nothing is ever deleted. Prefer one set for everyone? Turn off **Separate settings per Steam account** in Settings → Backup. Your account ID is never stored or sent, and clearing the Steam client's storage no longer makes every account choose again.

- **Updates on your other devices show up right**: a game installed only on another device offers that copy's Update or Pause, as Steam's menu does, instead of Stream, and a game updating on the Deck appears on update shelves even when Steam marks it as unsupported there.

- **Steam and Quick Access buttons work in games started from the Home (#135)**: launching a game from the Home no longer leaves both buttons doing nothing until the game is closed.


## [3.4.0] - 2026-10-23

- **The Quick Access tab stays on after the restart it asks for**: turning the own tab on and choosing "Restart now" no longer brings it back switched off, and a setting changed right before Steam restarts is no longer undone at the next start.

- **Games waiting for an update update instead of launching**: on a game with a pending update, the View button and the game menu now start with Update, as in Steam's own menu, and the "Update pending" filter also finds games whose update is required.

- **Showcase mode stops on any input**: the keyboard, the mouse and the Deck's touch screen now stop it as the controller does, and it no longer starts while you are using them.

- **Turning the plugin off and on in Decky Loader works**: Deck Shelves comes back right away instead of staying stopped until Steam restarts.

- **The menu button behaves normally with "Use shelf as Recents"**: it opens Deck Shelves' menu only on the replaced row and on Deck Shelves cards; everywhere else Steam handles it.

- **Settings from older versions load cleanly**: shelves saved with old on/off flags no longer cause a validation error at every start.

- **Reordering by touch or mouse keeps every move**, and Steam's logs no longer fill with a navigation warning.

- **"Add to shelf" in every game menu**: Steam's library menus keep the plugin's entries while the menu redraws, and no longer lose them on the first menu after Steam starts when other menu plugins are installed.

- **Store game names read correctly**: names with "&" no longer show as "&amp;" on online shelves, and such games are matched to your library when owned games are hidden.

- **"Use shelf as Recents" works on the Steam Deck's beta client**: Steam's Recents row shows your first shelf, keeps the focus when its games change, and goes back to Steam's own games as soon as you turn the option off.

- **Add a game to a hand-ordered smart shelf from the library**: the library card's menu now lists smart shelves that keep a manual order, for adding and removing.

- **Games you hid in Steam stay off your shelves**, as in Steam's own library: shelves built from a library tab or a collection leave them out (a shelf on the Hidden tab, or filtered to "Hidden only", still shows them), and smart shelves without a visibility condition (the ones you created before 3.3.4) gain the same visible "Exclude hidden" condition new ones have — once; remove it afterwards and it stays removed.

- **Hide a game on a smart shelf too**: the card's X button and the game menu's Hide now work on smart shelves, and so does removing a game you added to one.

- **The refresh card reshuffles every time**: on the Roulette and any shelf in random order, each press of the refresh card or of the shelf's Refresh action gives a new order.

- **Shelves in the right place on the beta client's Big Art home**: the current-game row is now recognised in every language and the shelves sit right after it.

- **Safe mode catches a home that fails every other start**: the shelves switch off when the home screen failed to finish loading on three of the last six Steam starts; leaving safe mode starts the count over.

- **Better bug reports**: System information and the pre-filled bug report now say how the session booted (origin, phase timings, the startup guard's verdict, long tasks, seeded cache), warnings and errors always reach the Diagnostic log, and an empty wishlist shelf always says why there.

- **Lighter visibility rules**: performance and peripheral checks behind visibility rules are answered from a short-lived backend cache instead of re-reading the system on every evaluation; System information still reads the hardware live.

- **Shelves placed right in every Steam language**: the Home now recognises Steam's own rows and tabs in any language, not only English and Portuguese.

- **Game pages open with the focus on them**: opening a game from the Home no longer leaves its page with nothing selected.

- **Tags stay on the card you touch**: discount and "New" tags no longer vanish from a card you touch or point at with a mouse.

- **Shelf look settings and global ones work together**: the global section only overrides what you set there, every global choice can go back to "Per shelf", and a reset button returns the whole section to its defaults.

- **Smart shelves use their own settings**: the logo, description, layout and hide options and the auto-pin and auto-collapse rules you set on a smart shelf now work on the Home, the same as on a regular shelf.

- **Game names line up with the card**: centre and right alignment now match the card exactly, and game info shown above the card follows that alignment without leaving the screen.

- **Highlight as many games as you like**: shelves with six or more highlighted games no longer show empty spaces where cards should be.

- **The Installed filter and tab are right for non-Steam games**: Unifideck's games count by their real install state with or without its collections, manual shortcuts, Heroic and emulators keep their own, and Proton / runtimes stay out of the Installed tab.

- **Back from a game page, the focus returns to the same game and shelf**, also when that shelf is further down the page and still loading, and scrolling sideways no longer jumps to another shelf.

- **The wishlist shelf fills after a slow start too.** A slow first answer from the backend no longer leaves it empty for ten minutes.

- **The Steam menu and Quick Access open again while a game is running.** The Home no longer pulls the controller focus back to a shelf card behind the game, and it runs no timers at all while a game runs — non-Steam shortcuts included — while the screen is off or while the device sleeps.

- **Game info above the cards no longer repeatedly rebuilds its own label.** Late-arriving titles and status changes still update, and toggling the option back on restores the label.

- **Smoother controller navigation on custom Home shelves.** Remove a focus-border adjustment that could repeatedly recalculate styling across the whole Home screen. Steam's native focus border is retained; the Recents replacement and Round Compatibility setting still work as before.

- **A "Show or hide settings" row under the master toggle opens or closes the quick-settings sidecar**, the same panel the double dpad-right opens, for anyone who prefers a tap. The sidecar is titled "Show or hide" in a tab header, and Ctrl+Shift+S opens it by default.

- **Quick Search lands on the game every time**, including games further along a row or on a shelf below the fold, and reopening it keeps the previous text selected instead of appending to it.

- **Pinned games, play history, queues and custom tags now work.** Once a shelf, smart shelf, saved filter or profile uses one of these sources, the game menu of a shelf card gains a **Lists** submenu that pins a game, queues it for this session or until you play it, and edits its tags; play history fills by itself, and Parser categories reads the categories your ROM manager or launcher integration gave each shortcut. Profile triggers now keep the settings you change while they are active, and the shortcut editor takes up to three buttons and can be cancelled.

- **Typing in Quick Search with the on-screen keyboard works again**, and profile triggers are more dependable: switching them off restores your previous settings, they survive a restart, and they wait for real readings before acting. Update notifications can now be muted like the other areas.

- **Fixes for profiles, sync and shortcuts.** Linked profiles keep applying their shelves after a restart; cross-device sync keeps your latest profile and saved-filter edits and, with a different profile active on each device, one device's look no longer overwrites the other's; keyboard shortcuts keep working in long sessions; Quick Search no longer pops up during a game; a back-grip shortcut no longer makes another shortcut fire twice; turning off the sidecar's button shortcuts now sticks.

- **Safer settings.** A damaged settings copy can no longer replace your last good backup, exports are written safely, and turning the screensaver off after a factory reset gives Steam back its own idle timeout.

- **A bit lighter in the background.** Features you don't use (friends, launchers) no longer keep polling, and update downloads are checked more strictly.

- **Reorder shelves with a controller row by row**: in the Quick Access lists, A on a shelf's name grabs it, the D-pad moves it, A saves and B puts it back, with those buttons shown in Steam's button bar while the row is held. Touch and mouse dragging work as before.

- **Games without artwork look like they do in Steam**: when a cover can't load, the card shows Steam's own dark tile with the game's name.

- **Deck Shelves' own Quick Access tab was rebuilt (experimental)**: under Decky Loader you can turn it on to get Deck Shelves as its own tab right after Performance; restart Steam after enabling. If another host already shows a Deck Shelves tab, that one is used instead.

- **Under the hood, the home-screen rendering code, the plugin's startup, the library code that builds every shelf and the game-menu code were reorganized into smaller pieces, with no change in behavior** — verified on a real Steam Deck. Reloading the plugin now also cleans up its Settings page route.

- **Release builds are a little leaner: diagnostics meant only for a debugger now stay in development builds.** Nothing visible changes.

## [3.3.4] - 2026-10-11

- **On a standalone host that knows its own hardware, the plugin now trusts the host's device identity.** When the host reports what device it's running on (and which plugin version it loaded), device-aware shelves use that, falling back to the plugin's own detection otherwise — and the Diagnostics panel and bug-report text now show the host's device and that version too.
- **A new Performance panel (Settings → Advanced → Developer mode) shows how busy the home-screen layer is** — boot/mount timing, how many timers and observers are active, and how often the home screen is re-checking itself — for anyone helping diagnose a slowdown. It only updates when you press Refresh, just like the existing System Information panel.
- **Lower background CPU/battery use on the home screen.** Several background checks that used to run on a fixed timer (to keep the native Recents row hidden correctly and to highlight the focused game) now only run in response to an actual change, and every shelf shares one check instead of each running its own. Highlight tracking also fully pauses while you're in a game. No visible change to behavior — just less work happening when nothing's changing.
- **New smart shelves no longer show your hidden games by default.** A shelf like "Recently Played" or "On Deck" used to treat a hidden game the same as any other — now it's filtered out from the start. It's a regular, visible filter on the shelf, so you can open the shelf's filter settings and remove it (or set it to "any") if you want hidden games back on that one. Shelves you already created aren't affected.
- **A faster startup.** A few background trackers that aren't needed for the home screen's first paint now start a beat later, once things settle, instead of competing with it right away. No visible change otherwise.
- **More resilient startup.** If the home screen's shelves ever fail to finish loading, the plugin now backs off automatically after 20 seconds — restoring Steam's own recents row too — so Steam's own home stays usable, instead of potentially getting stuck.
- **Fixed a shelf reading from a Steam collection sometimes showing incomplete content for a few seconds right after restarting Steam**, then correcting itself a moment later. Most noticeable on a composite shelf that combines a collection with other sources.
- **Fixed the home screen's hero background sometimes briefly showing the wrong game's art while things are still loading on restart**, before settling on the right one a couple of seconds later.
- **The home screen no longer visibly reorganizes itself while shelves finish loading after a restart.** Steam's own home now stays fully visible and usable the whole time; your shelves then appear all at once, already in their final order, instead of shifting around as each one finishes loading.
- **Shelves built from a Steam collection — on their own or combined with other sources — now show up noticeably faster after restarting Steam**, and smart shelves remember their last result across a restart instead of recalculating from scratch every time. Combined, these measurably shorten how long the home screen takes to settle after a restart.
- **The Performance panel's numbers are now color-coded** (good, fair, poor), matching the same color language as the existing on-screen debug overlay, so you don't have to know what "normal" looks like to spot something off.
- **Fixed a few Performance panel labels showing up in English regardless of your chosen language, and one label missing everywhere, including English.** Both are now fixed across all supported languages.
- **Fixed the home screen sometimes sitting on Steam's plain home for a few extra seconds before your shelves appeared, and gamepad focus occasionally getting stuck with nothing selectable afterward.** Both are fixed together — the shelves now appear as soon as they're actually ready.
- **Shelves that pull from your wishlist or the Steam store now load noticeably faster when you return to the home screen**, instead of waiting on the network every single time.
- **Fixed gamepad navigation occasionally freezing completely after returning to the home screen** — shelves visible, but nothing selectable and no way to move focus. This could repeat on every return until Steam was restarted; it's now caught and avoided.
- **Fixed shelves disappearing for an entire session after restarting Steam while you were in a game, the Quick Access panel, or settings**, instead of on the home screen. A safety feature meant to catch a genuinely stuck startup was mistaking "home hasn't been opened yet" for "home is stuck" — it now waits correctly.
- **With cloud sync on, one device's profile no longer bleeds its settings onto another** (e.g. a docked machine's "Showcase" profile no longer shows up on a handheld running its own profile).
- **Game artwork no longer re-downloads every time you return to the home screen**, which was adding avoidable delay — your custom artwork still updates instantly when you change it.
- **Fixed a card's "Update" hint sometimes still showing after the update had already finished**, making the quick-launch action look like it launched the game instead of updating it — the action itself was always correct, only the label was stale. It now stays current.
- **Even less background work while you're in a game.** Two more Home-screen helpers (the card badge overlay and the Side Nav panel) now pause entirely while a game is running, instead of continuing to look for changes with nothing to show — picking back up the moment you return.
- **Coming back to the home screen is now fast — about a second instead of five or six — and it no longer shows Steam's plain home first.** Whether you return from a game's page, the Library or anywhere else, your shelves appear complete right away and your previously selected game stays selected.
- **Snappier home rebuilds in general:** a few per-card costs (price lookups, layout checks, animation sampling) now happen once per rebuild instead of once per game. Once your shelves are in place, the plugin also follows changes in the home area only, instead of the whole screen, so returning home is quicker still.
- **A safety net for bad starts.** If the home screen fails to finish loading on three Steam starts in a row, the plugin steps aside on the next start — Steam's own home stays usable — and tells you in the Quick Access panel, with a "Leave safe mode" button to try again on the following restart.
- **Even less idle work:** background checks for friends activity and launcher catalogs now run only if something you've set up actually uses them, and the hero background pauses its focus tracking while you're in a game.
- **New: Frame and Machine awareness** — card badges and two new filters use the compatibility rating of the device you are on, the VR filter distinguishes VR only / supported / none, and ARM64 is built and tested in CI.
- **New: Setup wizard with setup packs** — nine starting points (quick presets, situation packs, by device) applied in one step with a preview, recommendations from your library statistics and a one-tap undo; the first-run tour now ends with "configure now / default / from scratch".
- **Standalone hosts can now ride the plugin's cloud sync for their own settings**, merged key by key so no device ever rolls another one back. Nothing to configure; it stays empty until a host uses it.
- **Groundwork for cooperative plugin auto-update.** When a standalone host that can run its own copy of the plugin is the chosen owner and carries a version at least as new, the loader's copy steps aside instead of running twice, and takes over again on its own if the host's copy never shows up. Off until a host turns the capability on.
- **A host running inside a VR headset session now counts as a VR-capable device** for device-aware shelves, and the Performance panel's observer counts now cover the shelf and card observers too.
- **The first-run tour lost its redundant "Feature tour" heading, stopped cutting off the top of its screens, and now covers everything.** Back moved to the dialog's own button row, and four screens were added for the home layout and themes, shortcuts, statistics and suggestions, and the optional extras.
- **Two VR shelf templates, and setup packs that fit their device.** "VR games" and "VR only" join the templates; the Frame pack starts from them, and the Machine pack now switches on the full living-room look. "Deck Verified", "Deck Playable" and "Deck Picks" are now "Verified / Playable / Picks for this device": they follow the rating of the Steam device you are on, so they make sense on a Steam Machine or a Steam Frame too. On a Deck, nothing changes.
- **The Setup wizard got a real face.** Packs are tiles with icons under three groups, picking one shows exactly what it adds with counters and a check on what you already have, and applying ends on a done screen with Undo right there. It also stopped taking a row of the Quick Access list: open it from the wand icon in the title bar, or from the first-run banner on a fresh install.
- **Compact title-bar icons, and a Skip that lands on the closing choices.** The wand, docs and settings icons are small squares now, so the title no longer wraps next to Decky Loader's back arrow; Skip in the first-run tour goes straight to the "how do you want to start" screen instead of closing the tour.
- **No more second tour on a two-host install, and a one-button welcome banner.** With Decky Loader and the standalone host both delivering the plugin, a second copy of the first-run tour used to appear right after finishing the first; only the owning copy opens it now. The welcome banner offers just the Setup wizard (the default shelves stay available from the tour's closing choices), and its text was reworded to match.
- **Under the hood: a housekeeping sweep.** Dead code and an unused dependency removed, the video scenario tooling unified, and 25 functions simplified into small helpers with no behaviour change; lint suppressions dropped from 46 to 19.
- **Under the hood, round two.** Lint suppressions down to 10, the duplicated regular/smart dialogs and cards merged into shared pieces, the placeholder card's quick-launch hint now stays current, a legacy filter flag no longer trips settings validation at boot, and the compatibility checks pass again.
- **The Living room setup pack turns on the whole living-room look** (hero art everywhere, full-page shelves, featured first game, logos), like the Machine pack, with its own shelves.
- **Suggestions update themselves while you look at them**, and anything you have not seen before is marked "New".
- **Under the hood, theme compatibility and plugin integrations were reorganized** so each supported theme and each third-party plugin is one self-contained piece. Nothing changes on screen; it makes supporting the next theme faster and safer.
- **Shelves re-resolve only for the data that changed** — refresh signals are tagged (library, collections, friends, online, clock, session), fan out gradually, and slow down on battery.
- **Returning to the Home is about twice as fast** — rows mount only the cards you can see (plus a margin) and far-down shelves wait as placeholders until you get near; your selection is still restored.
- **Input and refreshes scale with what is on screen, not with your library** — one input dispatcher for all cards, and a refresh re-renders only cards whose own state changed.
- **Cold boot shows your shelves sooner** — cards paint from the last session's data before Steam's library finishes loading, then refresh in place; shelves still resolving show a skeleton in their final spot instead of a spinner.
- **Clean Library Capsule theme now styles the text cards on your shelves** — background, bold, outline, color and the hide option, driven by the theme's own settings.
- **Gray Uninstalled theme now dims not-installed games on your shelves** — same opacity and grayscale as native capsules, driven by the theme's own settings.
- **Fixed native recents reappearing after leaving the plugin's settings page** — a stale check could un-hide them on the way back.
- **Fixed the first shelf sitting too high with native recents hidden** — the header clearance margin was cleared by a later check; it now sticks, so the Home looks the same on every boot.
- **Fixed the native recents row and its Big Art hero showing through above the first shelf** — the shelf container could be placed inside the recents block on a fresh Home; it now always sits next to it.
- **Fixed the Switch Like Home theme hiding every shelf but the first** — the others were squashed underneath it; they now sit below the first block and scrolling reaches them. Its hero art also bleeds up under the header again instead of leaving a black band.
- **Focus lands on a shelf card after a cold boot even when your first shelf is empty** — the boot focus claim now targets the first shelf that has cards and keeps trying until a card actually has focus.
- **Fixed shelves disappearing from the home screen while a game runs in the background** — going Home with a game open showed Steam's plain in-game home until the game was closed. The shelves are there now.
- **Shelves show up as they load, top to bottom, instead of all at once at the end.** The first shelf appears as soon as it's ready and the rest follow in order — nothing ever jumps in above what you're already looking at.
- **The hero zoom now pauses when you leave the home screen idle** (after a minute without input) and picks up again on the first press — the same behavior as Steam's own home, and no more background work while the Deck just sits there.
- **Fixed the first shelf sitting glued to the top of the home screen on installs without a CSS Loader theme** — it now has the same hero band above its title as the native recents row.
- **Fixed gamepad focus sometimes getting stuck in Steam's search box after a restart** — shelves visible but impossible to reach with the d-pad until Steam was restarted again. The plugin now reliably moves focus onto the first card once the shelves are up.
- **Fixed the home screen occasionally coming up completely blank after a Steam restart** — no shelves, nothing to select, and only another restart would bring them back. Two of the plugin's own startup paths could collide and one wiped the other's shelves; they can no longer touch each other.
- **Much lower battery drain while the home screen just sits there.** Two things kept Steam's renderer busy the whole time the Home was open — a loading shimmer that never stopped on cards outside the visible area, and the slow hero zoom redrawing a screen-wide image 60 times a second. The shimmer now ends on its own and the zoom drifts in small steps that look the same, so an idle home screen costs a fraction of what it did.
- **On an install with two hosts, saving settings no longer logs occasional "mirror write failed" errors** when both hosts happen to save at the same moment.

## [3.3.3] - 2026-10-01

- **Fixed a private Steam wishlist always loading empty, with no error shown.** A past security improvement accidentally broke it for anyone with a private wishlist — it's fixed now, with the same protection against the token ever showing up in a log.
- **The System Info panel (Settings → Advanced) now shows whether your Steam client is on the Stable, Beta, or Preview channel**, next to its version number.
- **The Diagnostics panel and bug-report text now show which standalone host is running the plugin**, with its version, when the host supports reporting it.
- **Releases now include a `SHA256SUMS` file** so you can verify a download wasn't corrupted or tampered with. Also fixed the site's "Install from URL" link getting stuck on an old version.
- **The first shelf now looks right under Steam's native "Big Art" beta home layout**, the same way it already adapts to the ArtHero CSS Loader theme — full hero art behind the row and the focused game's info shown above it — if you've hidden the native shelf without a native-style shelf of your own in its place.
- **Fixed a shelf-positioning issue under the Switch Like Home theme on newer Steam builds with a redesigned library layout**, where a shelf could sit too high or overlap other elements instead of sitting in the native Recents row's place.
- **Fixed a smart shelf's descending sort order not applying on the actual Home shelf**, even though it showed correctly in the editor's preview.
- **A game installed only on another device (via Remote Play) now correctly shows "Stream" as its card action**, instead of the wrong hint it could show before.
- **The screensaver's "include online screenshots" toggle is now handled the same reliable way as every other screensaver setting.**
- **Fixed a cleanup gap that could leave a stale third-party integration registered after a hot-swap** (e.g. a standalone-host update applying without a full restart).
- **Fixed shelves staying visible after switching from Big Picture to the regular desktop view.** They're built for the gamepad Home and now correctly disappear the moment you leave it, instead of lingering behind.
- **Fixed Showcase mode continuing to run after you switched to another app.** It now also stops when the window loses focus, not just on real interaction with Steam itself.
- **Fixed shelves occasionally rendering twice on Home after navigating away and back.** Only happened on some setups when the plugin's two mounting paths raced each other; the second copy is now caught and removed automatically.
- **Fixed a rare, hard-to-hit case where the SteamOS compatibility badge could read the wrong value** on very old Steam clients without the newer compatibility getters.
- **Fixed a profile trigger (e.g. "dock to an external display") that could resolve the right profile but not actually reapply it**, if `activeProfileName` already named that profile from before — most likely after your settings synced from another device. The trigger now always reconciles the real settings, not just the profile's name.
- **Fixed the View-button hint disagreeing with the game's own right-click menu.** A game also installed on another device could show "Stream" even though it's perfectly installable on this platform too (should've said "Install", like the right-click menu does) — and a game the right-click menu has no install option for at all could still show "Install" on the View button. Both now match the right-click menu's own first action.
- **Fixed shelves sometimes staying absent after a slow restart, showing regular Steam content in their place until you manually turned the plugin off and back on.** The plugin now keeps trying instead of giving up too early on a boot that's taking a bit longer than usual.
- **Fixed shelves getting stuck fully hidden on a Steam beta build's reworked home layout, even across restarts, if Hide Recents was on.** A one-time detection mistake could end up treating the shelves' own container as if it were the native recents row and collapsing it right along with recents. It's now caught and corrected automatically.
- **Fixed the gamepad sometimes landing on the native search field on boot instead of your shelves, on the same Steam beta's Big Art home**, with no way to dpad into your games at all. The plugin now claims the first card itself if Steam's own boot focus doesn't land on one of yours shortly after starting up.
- **Fixed the promoted first shelf sitting well below the top of the screen under native Big Art**, instead of the full-screen hero layout it already gets under the ArtHero CSS Loader theme.
- **Fixed native Big Art's own background sometimes staying visible over everything even with Hide Recents turned on.**
- **Fixed the promoted shelf's title crowding right under the top icons under native Big Art**, instead of the same clearance native content keeps there.
- **Fixed the promoted shelf sitting stacked near the top with a large empty gap below it, on ArtHero as much as on Big Art** — it now sits anchored to the bottom the way native content does, matching what already worked for one specific theme combination.
- **New Visibility Rules / profile trigger conditions: "Device kind" and "Input mode."** Build shelves or auto-switching profiles that react to the device you're on (Steam Deck is reliably detected today; other kinds show as "Unknown" rather than a wrong guess) or to whether you're currently using a gamepad or a pointer. Developer mode also gets a "simulate device / pointer input" control for testing these without owning every kind of hardware.

## [3.3.2] - 2026-09-26

- **New setting to hide the shelf options from each game's right-click menu.** If you only want the quick per-card actions there, you can now turn off the fuller Sort/Management/Display/Visual/Decoration/Compose-with group — it's on by default so nothing changes unless you turn it off.
- **New switch to turn off card-action shortcuts.** The gamepad/keyboard shortcuts for hiding, highlighting or quick-launching a card can now be disabled all at once, for anyone who only wants those actions through the card's own menu. On by default; Quick Search and Side Navigation shortcuts aren't affected.
- **The Steam library location filter can now mix specific storage devices, not just Internal/External/Network.** Pick exactly which libraries a shelf pulls from — an SD card and a USB drive, say, but not the network share — instead of one broad category.
- **Remote Play filter: new "Only on this device" option**, mirroring the existing "Only on another device" — for a shelf of games installed here and nowhere else.
- **Settings are more resilient to data loss.** A field your build didn't yet recognize — from a newer version, another device, or after a downgrade — used to get silently dropped on save; those now round-trip untouched. A corrupted settings file could previously destroy its own backup on the next save, losing both; it's now quarantined and recovered from automatically instead, with a one-time notice if it happens. An in-place update on the standalone host could also leave a stale copy of the plugin running alongside the new one — fixed.
- **"Export All" now actually exports everything.** Around 60 settings — Showcase Mode, the screensaver, developer options and a few others — were silently left out of Export/Import/Reset even when selected; every setting is now covered. Exports also carry a version stamp for future compatibility, though older export files still import fine, and importing now takes a safety-net snapshot of your current settings first.
- **Developer/debug settings and the "own QAM tab" toggle are now device-only.** Switching profiles, an automatic profile switch, a factory reset, or a cross-device settings sync used to be able to flip these — they no longer do, since they're specific to this install, not something a profile or another device should carry.
- **Fewer redundant update checks when running through the standalone host.** It already checks for updates and lets you know on its own, so the plugin no longer also checks and shows its own banner there — only when running through a plugin loader, where nothing else is checking.
- **Fixed: a smart shelf's per-day hour overrides (e.g. Spare Time open all day on weekends instead of its usual short windows) turned into a plain everyday time window the moment you saved**, and the "allow day overrides" switch looked like it had turned itself off. Saving now keeps the day restriction.

## [3.3.1] - 2026-09-24

- **A profile switched on automatically (by a trigger like docking or charging) could revert a Smart Shelf's settings even when you'd chosen not to link shelves to that profile.** Fixed — auto-switched profiles now leave your shelves exactly as they are, same as switching manually.
- **Card shadows and theme compatibility improvements.** The drop shadow under each card now matches the artwork exactly instead of extending past it. Fixed a couple of related visual issues that showed up with certain CSS Loader themes (Switch Like Home / Switch-like Banners): cards now correctly match the theme's resized native look, and "Use shelf as Recents" no longer renders invisibly off-screen or leaves the row's title stuck on the default text under the SLH theme.
- **Screensaver improvements.** It now shows a fair mix from every shelf instead of mostly the first one, resumes where it left off instead of restarting each time, and can optionally show the game's description next to the logo (above or below, with an adjustable gap). A new setting also lets you control how many games it pulls from each shelf at a time. Fixed a bug where, with 2 or more shelves enabled, none of them could ever show their own full configured number of games. It can also now optionally include each game's official online screenshots, not just ones you've captured yourself (requires Online features to be on).
- **Compatibility icons that fit your device.** On a Steam Deck / SteamOS, cards still show the Steam Deck compatibility rating; on macOS, Windows and desktop Linux they now show controller-support icons (full or partial) — the same thing native Steam shows there — instead of a Deck rating that doesn't apply. It's the same "compatibility icons" toggle you already have, per shelf or globally.
- **Settings sync across devices is much more reliable.** If you use the optional cross-device sync, two devices now merge their changes shelf by shelf instead of one overwriting the other, and a bug that could make synced shelves disappear (or the whole plugin read as turned off) is fixed. If the same shelf was created separately on each device, they'll show as two — delete the extra once and it stays gone.
- **Your active profile now stays on the device it belongs to.** With cross-device sync on, a profile that switches on automatically for that machine — a *Showcase* profile when you dock, say — no longer follows the sync over to your other devices and flips them into it too. Each device keeps its own current profile (whether it switched by a trigger or you picked it by hand), while your underlying settings and the profile list still sync as before.
- **System information and bug reports now show your SD card and USB/external drives too, not just internal storage.** Each detected external drive gets its own free/total space readout.
- **New filter: Steam library location.** Build a shelf from games installed on internal storage, an external drive (SD card / USB / external SSD), or a network library. Pairs with a new Visibility Rules / auto-switch trigger condition — e.g. auto-pin a shelf or switch profile the moment your SD card is connected.
- **New shelf action: Compose with.** Open a shelf's "…" menu — or right-click any game and open its "Shelf" submenu — and pick "Compose with" to merge another shelf's games straight into it — the two become one shelf, and the one you merged from is removed. A backup is saved automatically first.
- **The site now shows release notes and the full feature list in Portuguese too**, switching live with the existing language toggle — automatically falling back to English for anything not translated yet. The README, changelog and every guide page also now have a Brazilian-Portuguese version, linked from each English page.
- **Fixed a brief visual flash when pressing down past the last shelf.** It could momentarily show a sliver of the first shelf's background art before snapping back — that flash and snap no longer happens.

## [3.3.0] - 2026-09-16

### Added

- **Every gamepad shortcut can now also be bound to a keyboard key.** In the bindings screen, each action (card hide/highlight/quick-launch, Quick Search, Side Nav, Sidecar open/close) has a second capture slot for a keyboard key — bind one and either the gamepad combo or the key triggers the same action. Supports modifier combos like Ctrl+F, and never fires while you're typing in a text field.
- **New, optional toggle: sync your settings across devices on the same Steam account.** Uses your account's own cloud storage (not Steam Cloud, no sign-up, no extra cost) to keep shelves, filters, profiles and every other preference in sync between your Decks/PCs, with a status line showing when it last synced. Off by default, still experimental — if two devices change settings while offline, the most recent change wins.
- **New, optional toggle: Deck Shelves' own idle screensaver.** Instead of Steam's built-in one, show a slideshow of everything your home screen displays — Recents and shelf games — optionally mixing in your local screenshots (shown with the game logo too, when there's one to show) — with your own start delay, time per image, and an optional game-logo overlay you can resize and reposition to any corner. Still experimental. Off by default.

- **Five new filters: Review score, Release date, Coming soon, Demo, and SteamOS compatibility.** Filter a shelf by a Metacritic or Steam-review threshold, by release date (before/after a day you pick), to unreleased titles only, to demos only, or by the SteamOS verified/playable/unsupported rating (separate from the Steam Deck one). The score/date filters use the same online data as the online sort options, so Online Features needs to be on for those.
- **Importing a shelf from TabMaster now brings across your filters properly.** Tabs using regex, tags, playtime, size, review score, release date, "coming soon", demo, streamable, SD-card or SteamOS-compatibility filters used to import as an unrelated name filter; they now convert to the matching Deck Shelves filter instead.
- **Two new sort options: "Games I own" and "Family-shared games."** Handy for shelves that mix your library with a wishlist or store source — sort by what's already yours, or by what's shared through Family Sharing.
- **Filters like genre, category, franchise, VR support and multiplayer type now actually work on wishlist/store cards you don't own yet**, not just on your own library. Build a shelf that mixes your library with the store, filter both sides for multiplayer games, and it now filters correctly on both — the plugin fetches and caches the needed Store data automatically the first time you use one of these filters (Online features must be on).
- **Genre, category and franchise now show the same online badge as other online-only filters, and only appear once Online Features is on** — they need it now, wherever you use them, since they never had usable local data to fall back on.
- **The project's usage numbers are now public.** The README and the [website](https://santojon.github.io/Deck-Shelves/) show Decky Store installs, GitHub traffic and npm downloads, refreshed weekly — no account or external analytics involved. Larger figures now read compactly (`16.7k` rather than `16,692`).
- **New, optional toggle: your own Deck Shelves tab right in the Quick Access Menu, next to Notifications and Settings** — no more opening Decky's plugin list first. Off by default; enable it under Experimental and restart Steam (turning it off prompts for a restart too — the tab only fully clears after one). Still experimental — leave it off unless you're comfortable testing something new.
- **New, optional toggle: Showcase mode.** When you leave the Home idle, Deck Shelves slowly cycles through your shelves like a screensaver, panning across each shelf's own games before moving on — any button, touch or scroll stops it immediately. Configurable delay and per-shelf timing. Off by default.
- **New on the website: a guide page for each plugin and theme loader Deck Shelves works with**, each with a step-by-step on how the integration works.
- **The QAM and sidecar's "Additional Features" section was getting crowded, so it's now four smaller sections**: Additional Features, Navigation & Search, Online Features, and Experimental. Nothing about your settings changed — just how they're grouped.

### Fixed

- **On the Steam Beta client, a selected card's "New"/discount badge disappeared while it had focus on the Home.** The badge that floats above the focus ring wasn't tracking controller focus on the Beta; it now does, so the badge stays visible.
- **On the Steam Beta client, a game's context menu was missing the Deck Shelves rows ("Add to shelf", "Highlight", "Hide") when running under the standalone host.** They're back.
- **The System compatibility filter on macOS now correctly hides games that aren't available on your platform — and no longer blanks Steam's store pages.**
- **A card's "New" or discount badge could vanish for good the moment you selected it inside the shelf editor's preview or the manual reorder list.** It's meant to hide there in favor of a floating version drawn above the focus ring — but only on the actual Home screen, which is the only place that floating badge exists. Fixed so the badge always stays visible everywhere else.
- **On a Steam restart, focus could land on an online (wishlist/store) shelf instead of your actual first shelf**, briefly scrolling there before you'd navigated anywhere. Local shelves can take a moment longer to load right after a restart, and an online shelf could win that race purely by loading faster — not because it's actually first in your shelf order. Fixed.
- **If the settings panel ever crashed, its error screen showed a Portuguese title regardless of your language.** Fixed.
- **A profile switched on by a display, controller or charging trigger could stay stuck active after your Deck slept and woke up in a different state.** The trigger now checks display, controller and battery again as soon as the Deck wakes, instead of waiting for the next real change to notice.
- **The multiplayer filter never matched a single game already in your library — only games from the store you don't own.** It was reading data your Steam client simply doesn't provide that way for games you own; now it reads the right thing, so multiplayer filtering finally works on your own library too.
- **Genre, category and franchise filters never matched anything, for any game, anywhere.** They now work on your library too — the first time you use one of these on a large library, it may take a couple of refreshes to catch every game while the needed data gets fetched and cached, but it'll get there.
- **"Friends playing now", "most friends own" and "trending among friends" now show up as sort options on any shelf, not just wishlist/store ones.** They only ever needed your Steam friends list, the same thing the home screen's own "friends playing" overlay already uses — nothing online-only about them. The matching friend-activity filters are no longer hidden outside online shelves either.
- **Translations touched up across all 17 non-English languages**, including a couple of sections — the in-app feature tour and the About page's online-features guide — that had never been translated at all in some of them.
- **If your shelves ever look wiped after a settings reset or restore, the first-run screen now offers to bring them back.** Previously it only offered to create new default shelves; now, if the plugin can tell this isn't actually a fresh install, it also shows your saved snapshots to restore from.
- **Sorting a shelf by more than one criterion (for example "games I own" as a tiebreaker) could silently ignore some of the newer sort options and fall back to alphabetical instead.** A shelf mixing your library with store suggestions, sorted to prioritize your own games, could end up showing store items only. Fixed — every sort option now works correctly as part of a multi-criteria chain, not just on its own.
- **The live preview in the shelf editor could show a different order than what actually appears on your home screen**, for a shelf that combines a filter source with another source (like a library + store mix). The preview now matches the home exactly.
- **A shelf combining your library with another source (like the store) could leave out a game that genuinely deserved to be there**, cut before it ever got a fair comparison against the other source's games. Fixed — every eligible game now gets a real shot at making the final list.
- **A shelf's background art could get stuck showing a game that's no longer actually in that shelf** (hidden, filtered out, or just corrected after boot), sometimes for a while until something else happened to fix it. It now corrects itself right away instead of waiting.
- **Pressing Up or Down right after a game closed could get ignored and snapped back to the previous card about a second and a half later.** Fixed.
- **The built-in "Default" profile, and the "(copy)" label on duplicated or imported profiles, always showed in Portuguese no matter your UI language.** Fixed — now shown in your own language, in all 19 supported locales.
- **The "New" and discount badges could show unreadable white-on-white text with CSS Loader's Colored Toggles theme (White color option).** Fixed.
- **Navigating a shelf quickly and then moving up or down right after could snap you back to the row you just left.** Fixed.
- **Scrolling through a shelf had a noticeable delay compared to Steam's own rows.** Cards now hold off on fetching descriptions and warming their images until they're actually close to the visible area, instead of every card in the row doing that work at once — scrolling should feel noticeably snappier, especially on long shelves.
- **On the current Steam Client Beta, the SteamOS and Deck compatibility filters stopped working, reading every game as "Unknown."** Fixed — both filters read correctly again on the beta, with no change on the stable client.
- **On the current Steam Client Beta, Home shelves could render completely empty.** Fixed.
- **On the current Steam Client Beta, shelves could render but not be reachable with the gamepad — and once that was fixed, cards had no visible highlight, wouldn't center on screen, scrolled unevenly, and hero art never updated.** All fixed — shelves are now fully gamepad-navigable, with focus highlighting, centering, smooth scrolling and hero art all working again, on both the stable client and this beta.
- **On the current Steam Client Beta, Showcase mode could run at the same time as the beta's own new screensaver.** Showcase now steps aside automatically whenever the native screensaver takes over, and resumes on its own once it's genuinely idle again.

## [3.2.1] - 2026-08-15

### Fixed

- **The first-run tour could get stuck reopening every time you closed it, with no way to reach the toggle that turns the plugin on.** A backend bug threw away the saved "tour seen" flag whenever you hadn't enabled the plugin or added a shelf yet — exactly the state right after seeing the tour for the first time. Fixed.
- **The "Report an issue" button on the About page could quietly do nothing.** It now works reliably, and asks what kind of report you're filing — **bug**, **enhancement** or **feature request** — before opening the matching GitHub form pre-filled with your details.
- **The About page now leads with "Support the developer"**, with the community links below it.

## [3.2.0] - 2026-08-14

### Added

- **A much bigger toolbox for building shelves.** Dozens of filters, sorts and ready-made sources that the plugin already understood were never offered anywhere in the interface — now they all are. Filter by genre, category, franchise, VR support, multiplayer type, family sharing, DLC or soundtrack ownership; by how you actually play (launch count, average session length, achievement progress, never finished, installed but never touched, played once, recently abandoned); by where a game is installed and how much space it takes; or by which launcher a non-Steam shortcut belongs to (EmuDeck, RetroDECK, Heroic, Lutris, Chiaki, Moonlight). **Every filter can be inverted**, so any of them also works as "everything except this".
- **New ways to sort** — most or least launched, longest or shortest sessions, closest to completion, rarest achievements, newest or oldest installed, oldest unplayed, biggest or smallest install, internal storage or SD card first, and what your friends are playing or own. Each one flips direction with the existing arrow.
- **Ready-made shelf sources.** A new **Built-in source** option in the shelf editor fills a shelf from your dynamic collections, followed or ignored games, DLC, soundtracks, pinned games, play history, recently updated games, games with events or workshop updates, full-controller-support titles, or a specific launcher's library — no filters to configure.
- **Combine conditions in more powerful ways.** "At least N of these conditions", "any of these" and "none of these" now work with **any** filter you can pick, so you can express things like "installed, and at least two of: Deck Verified, never finished, under 20 GB".
- **Read the release notes for the version you are running**, straight from the About page.
- **A fresh, clearer icon.** The plugin's icon in the Decky menu is now a simpler shelf-of-books mark that's easier to spot, and a matching full-colour version shows on notifications and in the browser tab.

### Changed

- **Update notifications now download the update for you.** Tapping the update banner, the header icon or the notification saves the release package to your Downloads folder instead of just opening a web page — you install it yourself from there, as before. Nothing installs or updates automatically.

### Fixed

- **The architecture diagram in the documentation showed raw markup** instead of the diagram.
- **Documentation caught up with the plugin** — the filter, smart-shelf and template references were missing entries that already shipped, and a new automated check keeps them from falling behind again.
- **The next shelf's title could end up overlapping the Recents row** when "Use shelf as Recents" was turned on.
- **Shelves could stay missing from the home screen** after returning from a game or a game's details page, until you happened to change a setting.
- **Buttons in the shelf editor's sort section could get cut off at the edge of the panel**, most noticeable on ultrawide displays — the dropdown now shrinks to make room instead.
- **The highlight ring around the first card in the shelf editor preview could look cut off.**
- **"Use shelf as Recents" could take a moment to catch up** after a change, sometimes needing a trip away from and back to the home screen.
- **The card menu could show the wrong options (missing "Update", for example)** when "Hide native Recents" was on.
- **Switching profiles could unexpectedly bring back the first-run feature tour** — even between two profiles that had both already completed it. Once seen, it stays seen.
- **The per-area notification toggles now only show up when they can actually do something** — while the master "disable notifications" toggle is on.
- **Enabling the plugin with no shelves set up, or opening a game's details, could leave the native home unable to scroll to the highlighted card**, and disabling shelves while focus was on one left you navigating blindly. Both are fixed.
- **The description text size slider, a shelf-title position option, and background dimming for legibility** are already in the shelf editor for anyone who asked for more readable text.

## [3.1.0] - 2026-07-20

### Added

- **Conditions for your peripherals.** Show a shelf — or switch a profile — when a controller is connected, when headphones are plugged in, or when a specific Bluetooth device is connected, plus the inverse of each.
- **Works across your devices.** The battery, CPU, memory and external-display conditions now also work on Windows and macOS, not just the Steam Deck.
- **System information now shows your real operating system** — SteamOS, your Linux distribution, Windows or macOS, with version and architecture — so the one-tap bug report is accurate wherever you run it.
- **Online features authenticate on every desktop OS** — Linux, macOS and Windows — instead of Linux only; if anything can't be read they fall back to the public data.
- **Report a problem in one tap.** The About page's report button now fills in a bug report for you — your device details and recent logs included — so filing an issue takes seconds.
- **Smarter shelf visibility.** A shelf can now show up only when the conditions you choose are true — time of day, day of week, and now your device's state: low battery, charging, offline, docked / on an external display, or a given screen resolution or ultrawide display. Mix several with "match any" or "match all", or start from an Evenings / Weekends preset.
- **Even more visibility conditions.** Weekend vs weekday, part of the day (morning / afternoon / evening / night), season, and your own holiday date ranges; whether the last game you played was a Steam or non-Steam game, or whether a game is currently running; and — read only when a shelf actually needs it — high CPU or low memory.
- **Profiles that switch themselves.** Give a saved profile a trigger (the same conditions as above) and turn on auto-switch: Deck Shelves applies that profile on its own when the trigger matches — a "Docked" profile when you dock, a "Battery saver" profile when the battery runs low. The auto-switch toggle is in the Quick Access panel, the sidecar and Settings → Profiles, and each profile sets its own triggers.
- **Five new filters:** keep only games that run on your current platform, filter by Remote Play (installed here, on another device, only remote, or both), by a price range in your own currency, by what you've **played in the last two weeks**, or by games you've **neglected** (played before but not lately).
- **Shelves that jump to the top when you need them.** Give a shelf an auto-pin condition — the same conditions as visibility rules — and it floats to the top of your home while the condition is true (a "Docked" shelf when you dock, a "Battery saver" shelf when the battery runs low), then drops back when it clears.
- **Shelves that tuck themselves away.** Turn on Auto-collapse, then give a shelf conditions (or "collapse when empty") — it folds down to just its title in that context and expands again when it clears.
- **See when a profile switches itself.** When an auto-switch trigger applies a profile, a quick notification tells you which one. Prefer silence? A new **Disable notifications** toggle turns off Deck Shelves' own notifications only.
- **Recover from a crash with one tap.** If the settings screen ever fails to load and you have snapshots saved, it now offers **Restore a snapshot** so you can roll back to settings that worked.
- **The plugin version now appears on every settings page and in the Quick Access panel**, so it's always easy to find when filing a bug report.
- **System information now shows your real CSS Loader themes** — the actual active theme names and how many are installed.
- **A quick feature tour.** The first time you open Deck Shelves it walks you through the main features — shelves, smart shelves, filters, personalization, search, side navigation, profiles & triggers, online features and advanced tools. Skip it anytime, and replay it whenever you like from the **Replay feature tour** button on the About page.
- **Discord and Reddit links** on the About page, next to the GitHub and report-issue buttons.

### Changed

- **Profiles: link your shelves only if you want to.** When you save a profile you can now choose whether it carries your shelves. Linked profiles switch the shelves shown on the home; unlinked profiles change everything else but leave your shelves as they are.
- **The "Default" profile is gentler.** It restores default settings but keeps the plugin turned on and, unless you tick **Also reset shelves**, leaves your shelves in place.
- Auto-pin and auto-collapse rules are now available on every shelf, and the global **Auto-collapse** and **Disable notifications** toggles live under **Behaviour**.
- **Store prices and featured games now use your country's Steam store** instead of always the US one.
- **Auto-switch profiles now switch back.** When a trigger stops matching, the profile returns to whatever you had before it fired — it's a temporary override, not a one-way change. You can also use any condition inverted now ("stopped charging", "went online", "no external display"), the Default profile can have its own trigger too, and the notification only shows when the profile really changed.
- **The condition editor is tidier** — conditions are grouped into collapsible sections by type (time & date, session, power, connectivity, display, performance), each with its own icon.
- **Every confirmation can be confirmed with the Menu button**, and all of Deck Shelves' notifications now share the same branded look.

### Fixed

- **The Quick Access sidecar behaves properly.** It no longer collapses on its own a moment after you open it, it comes back **closed** after you open the Steam menu and return, and pressing **B** now closes it (staying on the Deck Shelves tab, like the left-D-pad) instead of jumping back to the plugin list.
- **Your settings are safer.** A single bad value can no longer reset everything to defaults — the plugin keeps what it can read and leaves the rest of your settings intact.
- **The first shelf no longer sticks to the very top of the screen when you hide the native recents.** It now keeps the same top spacing the native recents row had, instead of gluing its title to the top edge.
- **The price-range filter now works for the store games you don't own.** A store or wishlist price shelf is meant to show games you can buy — but it used to list **every** unowned game regardless of price, including free-to-play ones. Games you don't own now appear only when their real price falls in your chosen range, so the shelf stays a proper buy-list and free titles no longer show up in a paid range.
- **Fixed a recurring stutter on the home.** Every ~30 seconds the interface could freeze for a couple of seconds — sometimes swallowing a button press so navigation felt stuck on a shelf. Deck Shelves now reuses the parsed price data instead of re-reading it for every game, so the home stays smooth.
- **Profile auto-switch triggers now work on the home**, not only while the settings panel is open.
- **The "apply / delete profile" confirmation now works with the controller**, so you can't trigger it blindly by accident.

## [3.0.2] - 2026-07-10

### Added

- **Snapshots — automatic backups of your settings.** Deck Shelves keeps a rolling history (one a day, plus any you save yourself). Restore, export or delete them from Settings → Advanced, and undo a restore if you change your mind.
- **New power-user tools (Settings → Advanced).** Clear caches, read a copyable **System information** summary, and turn on **Developer mode** for an on-home debug overlay and the plugin log.
- **Adjustable description text size.** A slider scales the shelf description text from 100 % to 200 %, globally or per shelf.
- **More charts in the Statistics tab.**

### Changed

- **Consistent icons** across the settings pages and the Quick Access panel.

### Fixed

- **Full-page hero shelves no longer bob a few pixels up and down as you move between games.**
- **Update notifications show up again** — and the online wishlist / price features work again — after fixing a connectivity check that was wrongly failing.
- **The on-screen keyboard now closes after you pick a game in Quick Search.**
- **Card badges and "friends playing" avatars no longer cover the search keyboard** or the Side Navigation panel.

## [3.0.1] - 2026-07-05

### Added

- **Run Deck Shelves on the machine you're developing on.** If your Deck / Linux PC / Windows PC already has Decky Loader, one command builds and installs the plugin straight into it — no SSH, no second machine. It never installs Decky for you; point `DECKY_PLUGINS_DIR` at your install if it's in a non-standard spot.
- **Other plugins can now offer their own export / import formats.** When a companion plugin adds one, it shows up under Settings → Backup, so you can move your shelves, smart shelves and saved filters between tools without losing anything.

### Changed

- **The "See more" tile is smarter now.** It only shows up when your shelf actually holds more games than it can fit — so a shelf that already shows everything no longer ends with a pointless "See more". You can still hide it yourself whenever you like.

## [3.0.0] - 2026-06-30

### Added

- **Statistics and Suggestions are now two separate tabs, with real charts.** Suggestions live in their own tab (grouped into "Creation" and "Cleanup"). The Statistics tab gains trend cards (this week vs last, with an up/down arrow), a daily-activity chart with trend lines, stacked and cumulative charts, and pie charts for your card and shelf breakdowns. A `#`/`%` button flips every chart between exact counts and percentages, and your choice is remembered. Every chart is gamepad-focusable.
- **See what your shelves are made of.** New breakdowns show your cards by type (games, non-Steam, **store, wishlist** — counted even when they live inside a multi-source shelf and you've never opened them), by state (normal, featured, decorative, hidden), and your shelves by kind (normal vs smart) and by source (collection, filter, store, wishlist, composite, …) — where a composite shelf also counts each of its parts. The Usage section now lists everything, uncapped.
- **Remap the sidecar open/close shortcuts.** "Open Sidecar" (default dpad-right ×2) and "Close Sidecar" (default dpad-left) are now in the Shortcuts tab and can be remapped to any combo. The Shortcuts tab is split into "Card actions" and "Navigation", each with its own reset button, and every shortcut now shows its default on screen even if you've never changed it.
- **"Show all logs" switch (Advanced → Logs).** Turn it on to route every log — including developer-only ones — into the on-device log list, so you can inspect what the plugin is doing without a PC console. Off by default.

- **New Statistics tab in Settings.** See your library at a glance — total/Steam/non-Steam/installed/favorite games, playtime totals and averages, Steam Deck compatibility breakdown — plus shelf metrics: how many shelves you have by type (filter, tab, collection, wishlist, store, composite, smart), how many cards are decorative, and averages tracked over time. The page is fully gamepad-navigable and translated into all 19 languages. Up to five contextual suggestions (e.g. "you have N never-played games") appear as cards you can select to add a matching shelf in one press. Other plugins can add their own statistics areas to this page.
- **Two new shelf templates: "Never Played" and "Deck Playable".** Quickly build a backlog shelf of games you own but never launched, or a shelf of everything rated Deck Playable.

- **Integrations page shows every provider type.** The Settings → Integrations card now lists side-menu providers, context providers, widgets, shelf renderers, metadata providers, statistics providers and recommendation providers in addition to the existing shelf sources / smart sources / filters / sorts / importers / search providers — each with its own group heading. Translations land in all 19 locales.
- **About → How to: closing paragraph.** Added a focusable closing step after the existing tip and note so the page ends on plain text instead of two stacked callouts.
- **Quick Search / Side Nav close ambient menus before opening.** When you trigger either combo on the home, Deck Shelves now closes the QAM, the Steam main menu and any open context menu first, then opens the overlay. You no longer have to manually dismiss those before triggering the combo.

- **Remap (or disable) the gamepad buttons that trigger shelf actions.** New Shortcuts card in Settings lets you change which buttons fire: hide/remove a card, toggle highlight, quick-launch (Install / Play / Resume / Uninstall / Pause), open Quick Search, open Side Navigation. Defaults match today's layout (`X`, `Y`, `View`, `L1+R1`, `L1+L1`). Pick a row → "Capture", press your new combination (single button, two-button chord, or double-tap of the same button), and it persists. Card-level shortcuts can be disabled entirely if you don't want them at all. Navigation shortcuts can be remapped but not disabled (they're the only entry point to those features). `A`, `B`, `Menu`, `Steam` and the screenshot button are reserved by the system and rejected — even in combinations.
- **Drag-and-drop reorder for the unified shelf list.** With "Unified list" on, each row in Settings → Shelves now has a `⋮⋮` handle on the left. Grab it and drop the row anywhere in the list — the order persists across restarts. The ↑ / ↓ buttons stay put so gamepad-only users keep a fast path.
- **External launcher game discovery.** If you've installed EmuDeck, RetroDECK, Heroic, Lutris, Moonlight, or Chiaki, Deck Shelves now reads their game lists in the background (read-only — no writes, no telemetry) and surfaces them through the matching shelf sources (e.g. "Heroic library", "EmuDeck collections"). Games that you've already added as non-Steam shortcuts show up; the rest stay cached for a future "import as shortcut" surface. Reading them never blocks plugin boot, and a launcher you install mid-session is picked up within 15 minutes without restarting Steam.
- **76 new built-in filters + sorts + shelf sources.** Filter games by genres, categories, franchise, VR support, multiplayer type, family sharing, DLC ownership, soundtrack ownership, launch count, average session length, never completed, recently abandoned, installed but never played, played only once, achievement percentage range, storage device (SSD vs SD), installed size, compat data quality, EmuDeck/RetroDECK/Heroic/Lutris/Chiaki/Moonlight launchers, executable type, launch option tags, custom tags, parser categories, hidden launcher shortcuts. Sort by most/least launched, longest/shortest session, most ignored, rediscovered recently, completion %, closest to completion, rarest achievements, newest/oldest installed, oldest unplayed, newest purchased, largest/smallest install, SSD/SD priority, friends playing now, most friends owning, trending among friends, plus 5 randomisation variants. Use new shelf sources: dynamic Steam collections, followed games, ignored games, DLC, soundtracks, pinned games, history, session queues, recently updated games, games with events, games with workshop updates, controller-specific. (External launcher sources show up but need the next backend release to populate their game lists.)
- **Composite filter modes.** New "Weighted filter" (sum-of-weights ≥ threshold), "Priority filter" (first-match wins), "Exclusion group" (any match excludes). Each wraps multiple child filters with a different combination policy than the existing AND/OR groups.
- **Built-in chip on every Deck Shelves first-party integration.** Open Settings → Integrations and you'll see a green BUILT-IN tag on every entry shipped by Deck Shelves itself, distinguishing them from third-party plugins.
- **Profiles export to file + import from file.** Move profiles between Steam Decks or back them up before reinstalling. Files land in your Downloads folder by default (`deck-shelves-profiles.json` for the whole list, or `profile-<name>.json` for a single export). Importing a file you already have on the same device de-duplicates names automatically.
- **"Default" profile at the top of the list.** Always-present read-only entry that resets every setting to factory defaults when you Apply it. Your saved profiles stay intact (nothing is wiped). Marked with a built-in chip so you can tell it apart from your own.
- **Scannable Ko-fi QR on the Support page.** A 128×128 QR code now sits next to the Ko-fi button in the About → Support tab. Point your phone camera at it to open the donation page without leaving the Deck.
- **Integrations panel toggles every plugin on or off.** The Integrations card now lists every registered descriptor (built-in OR third-party) with a toggle. Flip an integration off and any contributions it makes (search hits, custom shelf sources, etc.) drop out of the runtime until you flip it back on. A green "BUILT-IN" chip marks Deck Shelves' own entries.
- **"Add shelf" picker has Standard + Smart tabs when unified is on.** With "Unified shelf list" enabled, picking "Add shelf" opens a single modal with two tabs covering every template at once. Off, it's the original separate flows.
- **Reorder shelves directly from the Settings page.** Each row in the Shelves detail panel (in unified mode) shows ↑ / ↓ buttons that reorder the shelf on the spot. Saves immediately; reflects on the home next time you open it.
- **"Features" section in the QAM hides whole surfaces.** New section with 5 toggles: Regular shelves, Smart shelves, Filters, Synthetic cards, Plugin API integrations. Each is on by default; turning one off hides every related UI surface (data is preserved — re-enabling restores everything).
- **"Network features" section consolidates the online toggles.** All four network-gated toggles (online features master + wishlist + price sort + hide-owned) now live in one labeled block instead of being scattered.
- **Light mode hides more advanced surfaces now.** With "Light mode" on, the QAM/sidecar additionally hides: smart-shelves at bottom, surprise-me, the four global visual sliders (logo size, logo top offset, description height, description-logo gap). Eight advanced controls vanish; values stay persisted.
- **Profiles in the QAM.** New collapsible "Profiles" section sits above Behavior. Shows up once you have at least one shelf. Save your current settings with one tap (➕), or pick a saved profile from the dropdown to apply it instantly. "None" detaches the active marker without changing anything.
- **About page redesigned to match the new Settings page.** Same back arrow, same title typography, same trailing icon slot — they read as a pair now.
- **Unified shelf list actually renders on the home.** With "Unified shelf list" on, the home merges regular + smart shelves using the order you set in the Shelves detail panel. New shelves you create fall to the end until you place them.
- **Light mode hides the first advanced toggle.** With "Light mode" on, the "Force CSS Loader themes" advanced toggle disappears from the QAM/sidecar. More advanced sections gain Light Mode treatment in upcoming releases.
- **Usage profiles.** Save all your settings (every toggle, every shelf, every saved filter) as a named profile from the Settings page → Profiles card. Apply switches your current settings to the saved snapshot in one tap (with a "this will replace everything" confirm). Duplicate forks a profile, Rename relabels, Delete removes the snapshot. An "Active" badge marks whichever profile is currently applied; Detach unties without losing anything.
- **Shelves detail does full CRUD now.** Add / Edit / Delete buttons inline on every shelf (the same modals the QAM list opens). Regular and smart shelves side by side, with a small Normal / Smart chip on each row so the type is obvious at a glance.
- **Unified shelf list toggle (preview).** New toggle under Smart shelves: "Unified shelf list". Off by default. Flipping it on for now changes the Shelves detail to a single merged column ordered by `allShelvesOrder` — the home itself stays split until the next release ships the merged render path.
- **Light mode toggle (preview).** New toggle under Smart shelves: "Light mode". Flipping it on persists, but doesn't hide anything in the QAM yet — the per-section visibility gates ship in the next release.
- **Settings page detail panels.** Picking a card now opens a detail panel from the right edge instead of the "Coming soon" placeholder. The four newly-wired panels are:
  - **Quick settings** — a focused checklist that lets you flip "show in QAM" for every toggle and section. Values stay on; this is just visibility management.
  - **Shelves** — list of every shelf with title + source description.
  - **Backup** — three rows (regular shelves / smart shelves / full settings) with Export + Import buttons each. Files land in your Downloads folder by default.
  - **Advanced tools** — diagnostic log viewer (last 50 plugin events with timestamps, levels, and clear button) plus the three factory-reset shortcuts (shelves only / smart only / everything). Reset still asks for confirmation.
- **Settings page is on by default now.** The gear icon next to the docs icon in the QAM opens the new page out of the box on first install / upgrade. If you'd previously turned the feature off explicitly, that choice is preserved.
- **Dedicated Settings page (two-pane shell).** Gear icon in the QAM opens a new Settings page laid out as a two-pane view: the left side mirrors every toggle from the sidecar (flipping one mirrors instantly in QAM / sidecar), and the right side adds a 2×3 card grid with deep destinations — **Quick settings**, **Shelves**, **Profiles**, **Integrations**, **Backup**, and **Advanced tools**. Picking a card slides in a detail panel from the right; B closes it back to the grid. Shelves and Integrations ship with their existing content right away; the other four cards land in the next release.
- **Two new Quick Search options.** "Open virtual keyboard" (on by default) keeps the auto-popup behaviour you already had. Turn it off if you type on a physical keyboard and don't want the on-screen one in the way. "Search only on Enter" (off by default) replaces the wait-and-search timer with an Enter-only trigger — type as long as you want, the search only fires when you press Enter. Both toggles appear under the Quick Search section and respect the hide-from-QAM eye button just like every other setting.
- **Quick Search finds more games.** The search now scans every game across every shelf you have on screen — including cards below the fold or still loading their metadata. Accented names match their unaccented spelling (e.g. "café" ↔ "cafe") automatically. If you hit a game whose card isn't mounted yet, the activator scrolls the owning shelf into view and waits for the card to appear before focusing it.
- **Search keyboard exits cleanly.** Closing the search (via R1+L1, B, finding a match, or no-match timeout) now also dismisses the on-screen keyboard. The shelf you came from gets focus back.
- **Side Nav opens on your current shelf.** Pressing L1 twice now lands the panel's focus on the row matching the shelf you were on, not the first one. Three retries cover the brief window where Steam's nav tree is still indexing the new panel.
- **Side Nav goes dark.** The backdrop is a deeper black-tinted wash with stronger blur. The focused row uses a black gradient with a theme-coloured left edge bar (Steam's `--gpSystemLighter` accent) so it stands out without shouting white over your wallpaper.
- **Logo / description / icon banner on every shelf.** Turn on "Show logo" and the focused game's clear-logo art appears prominently above the cards (per shelf, or globally for every shelf). Pair it with "Show description" and the Steam store snippet sits right under the logo. A second "Description below logo" toggle decides whether description follows the logo or stays under the playtime row of each card. Width is capped to roughly four normal cards so long snippets ellipsis cleanly instead of pushing other rows around.
- **Position + sizing controls for everything visual.** New left / center / right dropdowns for: logo position, description position, shelf title position, game name position, and the playtime row. Plus sliders for logo size (50-200%), top offset, and (when description is under the logo) how many lines tall the description block is (1-6). Set a default globally, override per shelf — globals win when configured.
- **Small game icon next to the card label.** "Show icon" overlays the game icon to the left of the name + playtime block. A new "Icon vertical align" dropdown picks top / center / bottom alignment for it.
- **"Full-page shelf" toggle.** Promotes any shelf to the same full-screen hero layout the first shelf gets when "Hide recents" is on. Available per shelf, with a global override. Sits last in the QAM Visual section and as the penultimate item in the Edit Shelf modal (right before the per-card highlights).
- **Slider values now show next to their labels.** Every slider in the plugin (QAM, sidecar, edit modal, smart-shelf modal, filters) renders the live value flush-right above the bar. The redundant `(value)` we used to embed in some slider labels is gone — the value is shown automatically and is no longer cut off on narrower surfaces.
- **Logo, icon, and description caching.** Logo and icon URLs now go through the shared image-blob cache, so once you focus a card the assets land in memory and the next focus on the same card is instant. Descriptions are saved to local storage too — reopening the plugin keeps the snippets you already saw rather than re-fetching them from Steam.
- **Full-page Settings route.** Turn on `settingsPageEnabled` and the gear icon in the QAM opens a dedicated page with five tabs: General (mirrors every side-panel toggle), Shelves (list with edit / delete + add-shelf entry), Filters (saved filters list), Templates (browse the full library and open the editor pre-populated), and Integrations (snapshot of every plugin that registered shelf sources, smart sources, filter types, sort options, or importers via the public API).
- **Context Search overlay.** Anywhere on the home, start typing and a centered overlay appears with the typed buffer highlighted. When you stop typing, the plugin searches the games currently rendered in your shelves and shows ranked matches. Picking a match focuses the exact card in its shelf (scrolling it into view). Enter activates the top result; Esc / B closes.
- **Side navigation on dpad-left.** Press left on the first card of any shelf and a side panel slides in listing every visible shelf (regular + smart) — pick one to jump straight to its first card.
- **`pnpm pnpm:upgrade` / `pnpm pnpm:upgrade:api` scripts.** Pin Corepack to the latest pnpm in one command, for the plugin repo and the standalone API package.
- **Crash protection for the side panel.** A render error inside the quick-settings panel no longer kills the whole panel; an inline error box appears instead while the rest of the QAM keeps working.

### Changed

- **CSS Loader themes can now restyle every text colour in the plugin UI.** The about pages, settings details, error / warning banners and filter helpers used to hard-code shades of white and grey; they now read from the `--ds-text` / `--ds-text-dim` / `--ds-text-faint` / `--ds-danger` / `--ds-warn` / `--ds-link` CSS variables. Default appearance is unchanged unless a theme overrides those tokens.
- **External plugins built against `@deck-shelves/api` now receive correctly-shaped game data.** The published contract promised a clean `PublicAppMeta` (with `isSteam`, `playtimeMinutes`, …) but the runtime was handing plugins Steam's raw object (`is_non_steam`, `playtime_forever`, …). Filter predicates and sort functions from external plugins effectively ran on the wrong shape. Fixed at the runtime boundary; first-party Deck Shelves filters keep working unchanged. No action needed from you — anyone shipping a plugin against the api package will see correct values starting in this build.
- **Devkit lives in its own folder.** The development-only tooling (device diagnostics, screenshot pipeline, perf bench) moved into a folder of its own. End-user impact: nothing — your installed plugin doesn't ship it. Contributors using `pnpm devtools:cli`, `pnpm screenshots`, `pnpm perf:bench`, `pnpm uitests` use the new paths transparently (the npm scripts were updated).
- **Side panel title leads with the gear icon** so the panel reads as a settings surface at a glance. The behavior section icon was swapped to a sliders pictogram so the gear is reserved for the full-page Settings entry.
- **Side panel background matches the QAM theme.** Previously the side panel forced a fixed dark colour even when the QAM around it was themed; now it lets whatever theme the QAM is using show through.
- **Visual fields grouped by their owner.** In the Edit Shelf modal, the QAM Visual section, and the side panel, each parent toggle is immediately followed by its dependent controls and they only appear once the parent is turned on. No more hunting for the "logo position" dropdown three rows below the "Show logo" toggle.
- **Sliders in narrow surfaces never trip the side panel.** Holding right on a slider while adjusting its value no longer pops the side panel open.

### Fixed

- **The View-button hint said "Pause" on games with a queued update.** When a game (or a tool like Proton Experimental) had an update waiting but not actively downloading, the hint read "Pause" instead of "Update". It now reads "Update" until the download is genuinely in progress.
- **Hero art jittered up and down as you moved between cards.** With per-shelf hero art on, the background image alternated between two slightly different vertical framings card-to-card. Both cross-fade layers now use the same framing, so the hero stays steady while you browse.
- **Focus could get stuck in the native recents row when trying to come back down to Deck Shelves.** After pressing UP into the system search bar / native recents, pressing DOWN three times would occasionally hop between hidden shells above the shelves instead of landing on a Deck Shelves card. The focus bridge now detects this case and routes you straight into the first DS card.
- **Quick Search wasn't navigating to the game it found.** The overlay was restoring focus to the card you opened the search from right after the activator moved focus to the hit — so the visible result was "search closed, nothing happened". Reordered so the overlay closes first, then the activator runs after a short pause.
- **R1+L1 stopped closing the search overlay once you'd typed something.** While the input held the navigation focus the home button bus didn't fire, so the chord was silently ignored. The pill now also subscribes directly to the controller bus so R1, L1, or B always close it.
- **Side Nav toggle didn't actually disable it.** Flipping the toggle off used to leave the panel responsive to its L1-twice trigger until a reload. Now it stops listening immediately and snaps the panel closed if one is open.
- **Shelves vanishing after enabling logos.** Some shelves disappeared from the home until the QAM was re-opened because the new position fields rejected the `null` returned by the settings sanitizer. The schema now accepts the missing case cleanly.
- **Side panel could be pushed below the visible area** with logo + description on. Promoted (full-page) shelves no longer add extra padding for the logo zone — the logo composes inside the existing hero area instead of pushing the card row off the screen.
- **Accidental side panel open** when moving onto the rightmost button in a row. Pressing right twice on the same focused element is now required to expand the panel; the first press just lands the focus there.

> Plugin API changes (`registerSearchProvider`, `registerSideMenuProvider`, new descriptor types, public registry getters) are tracked in api/RELEASE_NOTES.md.

## [2.4.3] - 2026-06-12

### Added

- **Expandable side panel for Settings.** Pressing right on the rightmost item of Deck Shelves' QAM tab now expands the QAM the same way Friends & Chat does and slides in a side panel titled "Settings" — a single scrollable view that mirrors every toggle from the regular DS panel. Built so it stays out of the way until you actually want it: no extra dpad-right means no expansion.
- **Hide individual toggles or whole sections from the QAM.** Every toggle and section in the side panel has an eye button next to it. Tap it and that toggle (or the entire section) disappears from the regular QAM but stays accessible in the side panel. Hide a parent like "Hide recents" and its sub-toggles (`Hero background`, `Recents replace source`) also drop from the QAM automatically. The master "Enable" toggle is exempt — you can't hide that one.
- **Pause hint on the View button.** Game cards showing a paused / queued / actively-downloading state now display "Pause" on the View button hint (was "Update" or "Install" depending on state), with the same action mapping the native context menu uses to resume the download.

## [2.4.2] - 2026-06-10

### Added

- **Random featured cards (`highlightRandom`).** A new visual toggle that randomly featurises ~25 % of the cards on a shelf — gives the home a mix of large and small cards without manually picking each one. Available on every shelf's context menu, in the edit modal's Visual tab, and as a global toggle in the QAM Visual section. The pick is deterministic per shelf so the same cards stay featured between sessions (no random jiggling).
- **Heroes load instantly for owned games.** The plugin now uses Steam's own cache URL (`steamloopback.host`) for hero art instead of the public CDN — heroes pop up in 3-9 ms when you focus a card instead of fading in over 200-500 ms. Apps Steam hasn't cached yet still fall through to the CDN.
- **`@deck-shelves/api` package.** Other Decky plugins and themes can now integrate with Deck Shelves through a tiny npm package — `npm install @deck-shelves/api`, then `import { register } from '@deck-shelves/api'`. Register sources, smart-shelf templates, filter types, sort options, import handlers, saved filters. New in this release: subscribe to focused-card changes and ask Deck Shelves to build the right asset URL for an appid without re-implementing the loopback / CDN chain. Ships from the `api/` folder in this repo.
- **Centralised image-URL provider.** All asset URLs (hero, portrait, landscape, logo, icon, and the new blur placeholder and store-page background variants) come from a single module with a consistent loopback-first, CDN-last chain. Logo and icon getters are exposed even though no current feature uses them — they're ready when a future spine layout or list view wants them.

### Changed

- **Card focus animation now matches Steam's own.** Cards transition over 400 ms with Steam's slow-out curve instead of the previous snappy 160 ms — feels less abrupt during navigation. Focus pop reproduces native's perceived zoom via a 1.02× scale.
- **Horizontal nav no longer swallows every other press.** Holding right (or rapid taps) now moves the focus continuously instead of dropping half the presses — the previous transform transition was conflicting with Steam's nav controller's debounce window.
- **D-pad Down from native Steam recents reliably enters DS shelves.** Some users were getting stuck pressing Down from the native recents row with nothing happening; the bridge that walks focus into the DS shelves was bailing too eagerly. Fixed.
- **Hero art no longer goes black during a swap.** Navigating between cards used to flash a 200-500 ms gap while the new hero loaded; now the previously loaded hero stays painted until the new one is ready, then they cross-fade smoothly.
- **Badge positioning matches native Steam exactly.** The NEW / discount tag sits the same distance from the card edge as Steam's own native shelves, including the slight sink-in when the card is focused. The unfocused offset was also tightened by 2 px to feel less floaty.
- **Focus ring slightly further from the cover art.** Bumped the outline gap from 1 px to 2 px for a roomier focus indicator.
- **Update check is instant when you're online.** Before, the plugin remembered the last result for 24 hours — so a release published mid-day wouldn't show up until the next day. Now it always asks GitHub when there's internet, and the cached result is only used when you're offline.

### Fixed

- **Boot freeze regression.** A description-warmup added in an earlier iteration of this release fired ~100 store-data requests + polling timers at shelf mount; reverted so descriptions are only fetched on demand (e.g. when a future tooltip / detail view actually needs the snippet).
- **"Installed games" template no longer produces an empty shelf.** When Steam's library tab system hadn't populated the installed tab yet (boot-timing or certain theme combos), the template just showed nothing. Now falls back to the `installed: true` filter, which always works.
- **Random featured toggle persists.** The toggle was visually flipping on then reverting to off after closing/reopening the modal or QAM because the Python backend wasn't whitelisting the new field — fixed for both per-shelf and global scopes.

- **NEW / discount badge no longer disappears on some focused cards.** The overlay that draws the badge above the focus ring only read the badge state once, so games whose info landed a moment later (online shelves, store prices) ended up without a badge. Now the overlay listens for late updates and re-renders automatically.
- **Refresh card missing on combined shelves with online sources.** A shelf that mixed online (wishlist or store) with offline sources didn't show the refresh card at the end of the row, even though the cache could be stale. Now the card appears whenever any source needs a manual refresh — same rule as the menu action.

## [2.4.1] - 2026-06-06

### Changed

- **Combined shelves with two online sources now have one filter block per source** (Wishlist + Store gets separate panels, each with its own discount %, price range, etc.). Same for the "Ignore games I already have" toggles — one block per online source so you can mix-and-match.
- **New shelves open with no tab pre-selected.** The preview stays empty until you pick one, instead of showing every game from the default "All games" tab. Editing an existing shelf keeps whatever you had selected.
- **QAM reorder follows the moved row.** Pressing up/down in reorder mode used to stick focus to the slot you started at — the next press would swap a different row instead of the one you just moved. Focus now travels with the moved item.
- **Shelf actions menu shows the shelf name as the title** (was "Actions").
- **"Open shelf options" tooltip shortened to "Options".**
- **The online indicator (cloud icon)** on shelves in the QAM now also appears for combined shelves that have at least one online source.
- **Filter source with no criteria now shows an empty shelf** (was showing your entire library).
- **Selecting "Filter" as a source no longer pre-fills the "Installed" criterion.** You start with a blank filter and add what you want.

### Fixed

- **"Refresh cache" option missing on combined shelves with online sources.** The action only showed up for pure wishlist / store shelves — picking a composite shelf that included a wishlist or store source from the card menu had no way to clear the cached results. Now the option is back in the Shelf → Management submenu whenever any online source is involved.
- **NEW / discount badge no longer disappears or duplicates on the focused card.** A recent change removed the dedicated overlay that drew the badge above Steam's focus ring; the in-card badge alone is painted under the ring, so the badge looked like it had vanished the moment a card was selected. Bringing the overlay back without coordination left both copies stacking visibly. The overlay is back AND the inline copy is hidden on focus, so exactly one badge shows in every state.
- **Home lag (#81).** Each card with a "NEW" or discount badge was running its own DOM observers and focus listeners to track the QAM/modal overlay state. On a home with 30+ visible cards, that turned into dozens of observers all reacting to every DOM change. Now a single shared detector serves the whole home — idle CPU drops noticeably.
- **Random-sorted shelves now actually re-shuffle (#82).** The previous build cached the shuffle for 24 hours, and the cache survived Steam restarts — so a shelf with random sort would stay frozen in the same order until the next day. Now the cache is wiped at every plugin boot and on every shelf refresh.
- **View button on running games no longer shows "Application already open".** Pressing View on a game that's running now correctly returns you to the game without the error toast — same behaviour as picking the menu's first item manually.
- **View button on update-pending runtimes no longer fails with "Invalid game configuration".** Non-launchable items like Steam Linux Runtime / Proton Hotfix now route through the menu's actual "Update" action instead of trying to launch.
- **View button now also works on cards without library art.** Some games (notably Steam runtimes) show a placeholder background; pressing View on those cards used to do nothing. Same dispatch as a regular card now.

## [2.4.0] - 2026-06-03

### Added

- **Two new filters for friend activity.** "Friends playing now" matches any game at least one Steam friend is in right now. "Friends played recently" matches any game a friend was seen playing in the last N days (1–30, default 14). Both work in any regular shelf and inside composite — e.g. "games in my Backlog collection that any friend played this week". Both are invertible (use as exclude). Requires the Online features toggle to be on.
- **Smart-shelf mode is now editable.** The Source tab of the smart-shelf editor has a mode dropdown (was read-only). Change the data source of a smart shelf without recreating it.
- **Combine smart-shelf modes.** A new "Combine modes" picker on the smart-shelf editor lets you mix multiple smart modes into one shelf — pick Union (any mode matches) or Intersection (all modes match). Same mental model as combining sources on regular shelves.
- **Press View on a focused game card to Play or Install** — invokes the game's first context-menu action directly. Steam picks Play (if installed) or Install (if not) — same call the menu's first item makes. The on-card legend reflects the dynamic label. Only shown for games in your library (wishlist / store / decoration cards don't get the View glyph since there's no install / play target).

- **Y button label is now constant ("Toggle") on every card** instead of flipping between "Highlight" / "Remove highlight" based on whether the card is currently featured. Less visual noise on the legend; the action still toggles the highlight as before.
- **"Options" tooltip on the menu button** — the start-button glyph at the bottom of the screen now shows "Options" when a game card is focused, matching the X / Y / A / B legends already shown on shelves.

- **6 new smart-shelf templates** that read live device + Steam data:
  - **Low battery mode** — when the Deck is on battery below 30% (tunable), surfaces the smallest, shortest-playtime games first. On AC / unknown battery, falls back to the Short battery candidates so the shelf isn't empty.
  - **Almost finished** — games with achievement progress at or above 70% (tunable). Best-effort: relies on Steam achievement data being cached for each game.
  - **Couch gaming** — games tagged with Shared/Split Screen multi-player.
  - **Co-op ready** — games tagged with Co-op or Online Co-op.
  - **Party games** — games tagged with Local Multi-Player / Local PvP / Party.
  - **Friends playing** — games your Steam friends are playing right now (or, optionally, played in the last 14 days). Shows games you own AND games you don't — non-owned cards link to the store. Requires Online features to be on; reuses the existing Online toggle.
  - The category-based templates depend on Steam's store category data being reachable. First paint may be empty; subsequent refresh ticks populate.

- **Decoration cards.** A new "Decoration" tab lets you pin fixed-slot cards in any shelf: a text label, an image banner, a focusable URL shortcut, or a transparent gap that focus skips over. New cards land at the slot you focused in the preview, and the shelf auto-switches to manual sort so you can drag them around later.
- **Combine sources in a single shelf.** Pick a primary source, then "+ Add source" stacks extras inline. A Union / Intersection toggle appears as soon as a second source is added.
- **Multi-key sort (primary + tiebreakers).** "Add secondary sort" adds extra keys; e.g. picking `discount %` + `metacritic` orders by discount with metacritic breaking ties. Each key has its own asc/desc toggle. `manual` and `random` only valid as a single primary.
- **Four media-focused smart shelf templates:** Soundtracks, Videos, Demos, and Cloud games (non-Steam shortcuts in Unifideck-style cloud collections). Game-focused templates (Quick Play, Recently Played, Long Sessions, Daily Pick, Random, Spare Time, etc.) now exclude non-game entries so they only surface real games.
- **Three heuristic smart shelf templates:** Backlog Rescue (installed-but-stale games on rotation so the shelf advances instead of pinning the same five), Forgotten Gems (owned-but-never-played titles with strong reviews), Weekly Rotation (a different slice of your library every week). Each ships with tunable knobs (cooldown, staleness window, minimum review score, rotation cadence).
- **Saved smart shelf templates.** Smart shelves can be saved as reusable templates and read back via the public API.
- **Add to shelf, from any game's context menu.** Both DS shelves and the native Steam library expose "Add to shelf" — the list only shows shelves that still have room and don't already contain the game (per-shelf limit + 50-card cap).
- **Y-button quick action** toggles the per-card highlight without opening the context menu.
- **"Decoration" entry on the shelf context menu** jumps the edit modal straight to the decoration tab. Decoration cards expose their own fallback menu since they aren't real apps.
- **More filter options.** "Shortcut type" gained 10 more Steam app types (Demos, DLC, Music / Soundtracks, Videos, Comics, Guides, Drivers, Configs, Hardware, Betas, Applications). "App status" gained 10 fine-grained statuses (Launching, Reconfiguring, Validating, Downloading active, Staging, Committing, Update queued, Update paused, Not installed, Installed idle).
- **"Online filters" tab on shelves with online sources.** When your shelf uses wishlist / store directly — or combines several sources and at least one is wishlist / store — a new "Online filters" tab appears in the editor with the online-only predicates (discount %, price ranges). On a combined shelf the online filters apply AFTER the sources are merged, so the same rules hit every contributing source.

### Changed

- **All preview tabs now look and behave the same.** Source, Filters, Visual, Display, and Decoration tabs of both shelf modal types render through one preview component — same cards, same hide flags, same trailing cards, same focus and scroll behaviour. Manual sort on the Source tab is just an interaction layer on top of the same render.
- **Always-on selection marks in preview.** Highlighted games show a green check, hidden games show a red ✕ with a dim overlay, and games you added manually via "Add to shelf" show a blue +. Marks appear in every tab whether the picker for that mode is open or not, so you can see at a glance what's highlighted / hidden / added.
- **"Decoration" entry on the shelf context menu** sits at the same visual level as Display and Visual, no longer buried under Management.
- **"Blank shelf" button in the template picker now stands apart** from the categorised template grid — full-width row with a thin separator and a plain text label, matching how the Smart shelf editor renders its "Custom / Blank" entry. Reads as the obvious "skip the templates and start empty" escape hatch instead of looking like just another template tile.

### Fixed

- **Combined shelves were dropping nearly every item when the "Online filters" tab had any filter on it.** The online filter (e.g. discount %) was being applied to every merged item — including games from collection / tab / filter sources that have no online price data — so collection items silently disappeared from the row. Now each source applies its own criteria first (online filters only run against wishlist / store children), then everything merges and the parent sort applies. Matches the "each source does its own thing, then we combine" model.
- **Combined shelves with the "exclude owned" toggle on were also hiding games from the collection / filter children** even though those are obviously games the user owns and put there on purpose. Render-time hide now scopes to items that came from an online child only.

- **Combined shelves with a non-manual sort were rendering out of order.** When a shelf merged several sources (e.g. two collections + a wishlist) and was sorted by something other than manual, the final row interleaved each source's own ordering instead of applying the sort across the whole merged set. Combined shelves now re-sort the merged result so the order matches a single-source shelf with the same sort.
- **Combined shelves with an online (wishlist / store) child are now showing the "Exclude games I already own" toggles** in the editor — AND the toggles now actually filter the row at render time. Before, the per-child propagation existed but the render-time owned-filter (the one that hides wishlist items you own via other storefronts by name) only ran for direct online shelves, not for composites. Wishlist items you already own elsewhere now disappear from combined shelves too when the toggle is on.

- **Composite shelves with a wishlist or store child** were showing those cards as `#12345` instead of real game names, and showing the install indicator + "Not installed" status text that made no sense for games you don't own. Names now come from the Steam Store API (same path wishlist / store shelves already use), and the install state visuals are hidden ONLY for the actually-non-owned cards — owned cards in the same composite keep their playtime and install state.

- **Hero art on the first shelf occasionally flashed a broken-image icon for a frame** when that shelf was promoted to the recents slot. The fade-out between hero URLs (when a fallback URL kicks in) is now instant; only the fade-IN remains.

- **"Shelf as recents" (experimental) was still forcing alphabetical order on shelves using manual sort.** Now the promoted shelf honours your manual order AND falls back to your chosen `manualBaseSort` (with per-key asc/desc and multi-key chains) for items outside the manual order — exactly matching what you see on the home.

- **New smart shelves weren't saving.** Creating any of the new templates (friends playing, low battery mode, almost finished, couch / co-op / party games, short battery, long session night, travel mode, hidden gems, never touched classics, recent hidden installs, monthly spotlight, seasonal rotation) failed silently — the shelf disappeared right after clicking Save. The Python backend's mode allow-list wasn't updated when those shipped; it now matches the TypeScript enum.

- **"100% off" / "Free now" store shelves still missed currently-free games after the previous fix.** Steam's specials endpoint silently caps each query at ~100 rows regardless of what we asked for, so only the first 100 specials were ever reaching the shelf — anything past that, plus titles tagged Free Weekend (a separate Steam taxonomy from regular discounts), never made it in. We now read 3 pages of specials plus the Free Weekend category alongside the existing free-price endpoints, and force the store cache to refresh on next mount so existing users don't wait on the old cache.

- **Returning from a game detail page no longer "reloads" everything.** Previously, navigating to a game (or any other screen) was destroying the entire home React tree, so coming back triggered every shelf to re-resolve, every card to flash through the shimmer, and every hero art to re-fetch. Now the tree stays alive while the home is invisible — when you come back, everything is exactly where you left it, instant.
- **"Add to shelf" actually adds the game.** The library context menu's "Add to shelf" wasn't taking effect — the appid was being silently dropped because it wasn't in the shelf's underlying source. Menu-added games now appear at the end of the shelf (and the preview shows them with the new blue + marker).
- **X button on a card is now context-aware.** On a game you added manually → "Remove from shelf" (the card disappears). On any other card → "Hide from shelf" / "Show in shelf". The previous unconditional remove was bouncing drag-ordered cards back to a different position when you pressed X.
- **Library card menu shows DS submenus on every game.** "Add to shelf" and "Remove from shelf" now appear on every card in the native Steam library, not just on cards inside DS shelves. (The previous bail-out happened on modern Steam clients that don't expose `_owner.pendingProps.overview.appid`.)
- **Per-shelf hero art is faster to appear**, especially on home boots with multiple hero shelves. Multiple optimisations: one shared discovery of the active CSS Loader theme (was N parallel scans, one per hero shelf), throttled mutation observers, asynchronous image decoding off the main thread, persistent image cache (heroes you've seen before show instantly across sessions), short cross-fade.
- **No more broken-image-glyph flash before a card or hero loads.** Eviction from the in-memory cache no longer invalidates the URL while a card is still using it (revocation is deferred 30 s), and the cache is now sized for populated homes (320 entries instead of 120). Cards also walk the URL fallback chain at mount time and start at the cached URL directly, skipping the 1-2 useless local-path 404s every remount used to pay.
- **Home no longer locks the UI thread.** A storm of mutation events (shimmer pulses, focus class flips, label resolutions) was running the full set of patch installations synchronously on every event — hundreds of times per second on a populated home. Now coalesced to at most once per frame. Navigation feels noticeably snappier.
- **Decoration / synthetic cards and menu-added games appear correctly in every preview tab** (they were only showing in the Source tab before). All previews are now strictly consistent across tabs and shelf types.
- **No discount badge on shelves where you already own the games.** Preview now matches the home: only wishlist / store / composite-with-online-child shelves can show the % off badge.
- **Library context menu items no longer appear twice** ("Add to shelf" 2× / "Shelf" 2×) on certain games.

- **Online shelves no longer hide games you don't actually own.** On devices with many cloud-play shortcuts (cloud-play catalogues surfaced via Unifideck, etc.), the wishlist / store-on-sale rows were name-matching against those cloud entries and hiding wishlist items that share a title with a game you have access to via subscription but don't own. The name-based dedup now respects the same "include cloud-play games" toggle the appid-based dedup uses, and ignores punctuation differences (so a title written with a colon still matches the same title written without one cleanly).
- **Wishlist + store shelves with a price-based multi-key sort.** The shelf was returning zero games after a recent change; it now ranks the full row by the price key first (with the secondary key as a real tiebreaker) instead of only ordering the local subset.
- **Filter shelves with multi-key sort + reverse persist correctly.** Both per-key and uniform reverse flags reach the resolver for filter shelves of every schema vintage.
- **Collection picker in the Edit Shelf modal no longer stays empty after Steam boot.** A 30-second refresh + modal-local re-fetch fills the picker as soon as Steam exposes the data.
- **QAM action row alignment.** The `+ / import / export` row above each shelf list now keeps the right buttons inside the QAM edge, regardless of Steam version.
- **Edit Shelf preview now shows the discount + NEW badges**, sized to the smaller preview cards, never clipped at the top, and sitting cleanly above the focus indicator.
- **Home-shelf badges no longer jitter with scrolling.** Per-frame badge tracking was removed; badges re-anchor on scroll, resize, focus, and blur only.

## [2.3.2] - 2026-05-27

### Added

- **Separate toggles for the NEW and DISCOUNT tags** — globally (QAM Visual section) and per-shelf (Edit Shelf / Smart Shelf Display tab and per-card menu). You can now hide one without hiding the other.
- **Hero art behind shelves now shows a subtle shimmer placeholder while loading** (same look as the game card shimmer), and a corrupt response from Steam's CDN is now treated as a load failure — so a broken image never paints, even briefly.

### Fixed

- **Update notification works again after you self-upgrade.** Previously the daily cache could "remember" the version you just installed and silently report "no update" for up to 24 hours. The notifier now refreshes its cache before the boot check (whenever the Steam Deck is online), so a fresh release shows up the next time Steam starts. Toggling the notification OFF and back ON inside the QAM (with network) does the same — and now also clears any previously-dismissed version, so a release you dismissed earlier (or hit dismiss on by accident) can resurface. The boot check is also delayed a few seconds so the network has time to come up.

## [2.3.1] - 2026-05-27

### Changed

- **No more discount tag on games you already own.** The green % off badge stops appearing on cards from your library — only games you don't own (wishlist / store) keep showing the discount.
- **"Open options" hint is now translated.** The action label next to the ⋯ button on each shelf now shows in your language instead of plain English.
- **"Reorder" / "Save Order" X-button hints on the QAM shelves list are now translated** across all 19 supported languages, matching the rest of the QAM.
- **Import / Export now points to the right Downloads folder on Bazzite and other non-SteamOS systems.** The defaults stopped assuming the user account is named `deck` — the modal opens at your actual `~/Downloads` regardless of distro or login name.
- **Wishlist on Bazzite (Flatpak Steam) now works.** Steam cookie and user-ID lookups now also check `~/.var/app/com.valvesoftware.Steam/...`, so wishlist-sourced shelves resolve on systems shipping Steam via Flatpak.

### Fixed

- **Refresh on a shelf now shows a brief visual dim on that one shelf only** — so you can see the click took effect even when the cached result hasn't changed, without the whole home flashing at once.
- **Cards no longer vanish mid-refresh on online shelves.** Cards that survived a refresh stay visible while new metadata loads, instead of momentarily disappearing and reappearing on scroll.
- **The per-card "Refresh" entry on online shelves now reads "Refresh cache" — and was already actually clearing the cache.** The label said "Refresh" but the underlying action was the same cache-clear used by the QAM shelf menu. The label now matches what the action does.
- **Crash on shelves backed by a Filter source after a while.** Some filter results match games whose artwork all fall back to a placeholder; that path was hitting a React rendering error after some time and freezing the row. Fixed — the placeholder cards now render cleanly without ever tripping the error.

## [2.3.0] - 2026-05-24

### Added

- **Hero art behind your shelves (#41).** Each shelf (regular or smart) has an "Enable hero art" toggle in the edit modal's Visual tab — turn it on and the focused game's artwork appears behind that shelf, following it wherever it sits. A new global toggle in the QAM (Visual section) turns hero art on for *every* shelf at once.
- **Game name above the shelf, like native Recents.** With an ArtHero-style CSS Loader theme active, each full-page shelf shows the focused game's name and info above its row — the same effect Steam's native Recents shelf has, and the label follows the game you're on.
- **Cloud-play sub-toggle for the online shelves** (QAM Online Features + Edit Shelf modal). Cloud-only catalogue entries — like cloud-gaming catalogue entries surfaced via Unifideck — are now kept visible on your wishlist / store-on-sale shelves by default, even with "Include non-Steam shortcuts" on. Locally-installed non-Steam games (from other storefronts) still count as owned. Flip the new sub-toggle on if you want cloud-only entries treated as owned too.
- **Theme integration for your shelves.** Themes installed via CSS Loader now reach Deck Shelves' promoted shelves automatically: **No Hero Gradient** clears the hero mask; **Hero Fullscreen / Art Hero FullBG** snaps the shelf to 100vh with the hero filling the screen; **No Home Text** hides DS card labels (only under "Force CSS Loader themes"). **Transparency Tweaks** dims unfocused card portraits; **Round / More Round** rounds the NEW and discount tags.
- **"Force CSS Loader themes" only shows when CSS Loader is installed.** No more dead toggle on devices without the plugin.
- **Focus Highlight Color theme support.** Install the theme and Deck Shelves auto-adjusts: with Round Compatibility enabled, DS card focus disappears (matching the theme's native behaviour); without it, the colored animated outline shows behind the NEW / discount badge with a clean 1 px gap on every side.
- **Game Cover Shine Animation Color theme support.** The shine sweep on focus reaches Deck Shelves cards automatically — no extra configuration needed.
- **NEW / discount badges always on top.** Badges now render in a separate overlay above the entire UI, so they stay in front of theme focus rings and other Steam overlays no matter the theme combination.

### Changed

- **"Force CSS Loader themes" now applies to every shelf** — and works whether you keep the native Recents row visible or hide it. Themes like ArtHero reach all your shelves consistently.
- **Online owned filter rewritten** to use Steam's own library collections directly, instead of guessing by whether Steam has cached metadata for a game. Wishlist results that Steam happens to know about (because you viewed them in the store) no longer disappear from your "on sale" shelves.
- **Online shelf size respects your configured limit.** The resolver now fetches a buffer above the limit so the shelf still fills to N games after owned/name filtering, instead of dropping below the limit.
- **The Edit Shelf modal "found X games" count and preview now match the rendered shelf.** Toggling per-shelf "Ignore games I own" or the new cloud-play sub-toggle inside the modal updates both immediately.
- **Online sub-toggle descriptions removed** so the QAM and Edit Shelf modal feel less cluttered. The main "Online features" toggle still carries its description.

### Fixed

- **Hero art briefly flashing then vanishing as you d-pad between cards** (with the "Force themes" toggle OFF). Smoothed out.
- **"Force themes" with full-screen hero themes — first shelf hero no longer sits below the header.** Each promoted shelf now fills the viewport cleanly; the next shelf's hero no longer peeks into the bottom of the one you're viewing.
- **Inter-shelf hero blending refined.** With recents hidden, the first DS shelf's hero reaches the top of the screen, and the transition into the second shelf has a subtler fade. With native recents visible, the first DS shelf hero overlaps native with a smoother fade instead of a black band between the two arts.
- **NEW and discount tags now round under Round / More Round themes** — they were stuck at 0px corners even with the theme installed.
- **Unfocused card portraits respect "Transparency Tweaks"** (dim while unfocused, full opacity when focused). NEW / discount tags now stay fully visible regardless of the card's dim state.
- **Game labels no longer show on every card all the time** — only on focus, as before.
- **The purple cover-shine gradient no longer locks on every card.** "Game Cover Shine Animation Color" plays its focus animation as intended instead of leaving the gradient visible everywhere.
- **"Hide non-Steam cloud-play" toggle now stays as you left it** instead of resetting to off on every restart.
- **"Force CSS Loader themes" and the global hero toggle now stay on.** They were being lost on every save; fixed.
- **D-pad up no longer makes the home flicker / reload.** Pressing up from the top shelf used to dip into the hidden Recents row and jolt the screen — focus now stays on your shelves.
- **No more flash of reloading shelves on the first move after a Steam restart.**
- **The hero art and name no longer show a game you've hidden** (with "ignore games I own" on) — they follow the first game actually shown.
- **Leaving a shelf keeps the last game's hero art** instead of snapping back to the first game.
- **Online shelves: the game name no longer gets stuck as a "#number"** while it loads — the real name appears once fetched.
- **Force themes + ArtHero: shelves no longer overflow the screen.**
- **Online shelf context menu now shows the game's name** as its title instead of "Shelf".
- **Highlighted-card size and TiltedHome card spacing** are correct again with "Match native card size" on.
- **Refresh works on smart shelf cards** from the long-press / Menu context menu.


## [2.2.2] - 2026-05-15

### Fixed

- **"Use shelf as Recents (experimental)" no longer crashes the library after a Steam restart (#60).** With the toggle on, opening Library on a fresh boot could show Steam's error page (`An error occurred while rendering this content`). The injection now waits for Steam's library catalog to be ready before it touches the recents shelf, and only ever sends games you actually own — wishlist / store entries you don't own are skipped automatically. If your first shelf is a wishlist or store shelf, recents falls through to the next visible shelf instead of trying to use a non-owned game (which is what caused the crash).
- **"Use shelf as Recents" applies without needing to restart Steam.** Toggling the option on now updates the recents shelf as soon as Steam has finished loading your library — usually within a few seconds — instead of requiring a restart for the swap to take effect.

## [2.2.1] - 2026-05-14

### Added

- **Two-step "Hide owned games" — Steam first, non-Steam optional.** Both the global toggle (in the QAM, under Additional Features) and the per-shelf toggle (on each wishlist / store shelf) now reveal a sub-option when turned on: the main toggle hides games you own on Steam, and the sub-toggle also hides non-Steam shortcuts (games you added manually that share a name with a store entry). Useful when you want a clean wishlist without losing track of games you only run via a launcher.

### Changed

- **Wishlist / store shelves now show owned games by default.** The "Hide owned games" toggles (global and per-shelf) start off — you'll see your full wishlist or store list, including games you already have, unless you opt in to filtering. Existing users who already enabled the toggle keep their setting.

### Fixed

- **Global "Hide owned games" toggle now does what it says.** Turning it on in the QAM correctly hides owned games across every wishlist / store shelf, and turning it off shows them. Previously the global toggle had no visible effect — owned games were always hidden regardless. The sub-toggle for non-Steam shortcuts also works correctly now and no longer turns itself off after saving.
- **Per-shelf "Include non-Steam shortcuts" sub-toggle reflects in the preview.** Toggling it on in the shelf editor now updates the preview immediately, matching what the home shelf will show.

## [2.2.0] - 2026-05-14

### Added

- **"Additional features" section in the QAM.** Plugin-wide extras now live in their own collapsible section (between Behavior and Shelves) — Check for updates and Online features (with sub-toggles for Wishlist / Price sort / Hide owned). The update notification banner also moved above the main on/off switch, so update reminders stay visible no matter which section you have collapsed.
- **Browse / wishlist as a shelf — built-in Steam Store integration.** Turn on "Enable online features" in the new Additional Features section (off by default) and create shelves backed by your Steam wishlist or by currently-discounted Steam Store games. You'll see the privacy notice first so you know exactly what Deck Shelves contacts and how often. Two new sort options let you order by **Price (low to high)** or **Discount (high to low)**; four quick templates are added: "Wishlist", "Wishlist on sale", "Free wishlist", and "Free now" (any Steam game temporarily free — wishlist not required).
- **Exclude games you already have.** Per-shelf toggle on wishlist / store sources. Turn it on and the shelf hides any game whose exact name matches a title in your local library — including non-Steam shortcuts that share a name with a Steam Store entry. Useful for "discovery" shelves where you don't want to see what's already in your library.
- **Discount badges on cards.** Cards in online shelves show a green badge in the corner (e.g. "75% off") whenever the game is on sale. The badge stays visible even on placeholder cards (when the artwork is still loading or unavailable).
- **A-button opens the Steam Store page on wishlist / store cards.** Press A on any card in a wishlist / store shelf and Steam jumps straight to that game's store page in the overlay browser. "View more" on a wishlist shelf opens your full wishlist; "View more" on a store shelf opens the Specials page.
- **Refresh action on every shelf.** Online shelves expose "Refresh cache" (clears the wishlist / price caches and re-fetches); random and smart shelves expose "Refresh" (re-shuffles the source). Available from the QAM action menu, the shelf-card menu, and the trailing refresh tile.
- **Artwork falls back through more variants.** Newly released games sometimes ship to the Steam Store before their standard portrait artwork is generated (a few recently-released titles were the prompt). The plugin now tries a wider set of Steam CDN variants (high-resolution portraits, multiple capsule sizes, the landscape header) before falling back to a name placeholder — and the placeholder still shows the discount badge.
- **About page — new "Online" tab.** Documents the online features end-to-end: how to enable, the privacy bound, the wishlist + store sources, the online templates, the price/discount sorts, the "Exclude owned games" toggle, the discount badge, and the refresh / cache behaviour. Translated across all 19 languages.
- **Your Steam wishlist, as a shelf.** Turn on "Enable online features" in the QAM Additional Features section (off by default) and you can create a shelf that shows your Steam Store wishlist — automatically synced once a day. You'll see the privacy notice first so you know exactly what Deck Shelves contacts and how often. Two new sort options let you order the wishlist by **Price (low to high)** or **Discount (high to low)**, and three quick templates are added to the shelf picker: "Wishlist", "Wishlist on sale" and "Free wishlist". Wishlist shelves show a small globe icon next to their name in the QAM list so they're easy to spot.
- **Shelf action labels are now clearer.** The Hide / Show / Delete actions in the shelf card menu now say "Hide shelf", "Show shelf" and "Delete shelf" (translated across all 19 languages), so it's obvious they apply to the shelf and not the game.
- **Update notifications inside the QAM.** Deck Shelves now checks GitHub once a day for a new release and shows a small banner at the top of the QAM panel when one is available, with quick links to view the release or dismiss it for that version. The check runs only when you have it enabled (toggle in Behavior; on by default), only when you are online, and never gets in the way.
- **Right-click / Menu shortcut on shelf cards — `Deck Shelves > Shelf > …`.** Long-press or press the menu button on any card in your shelves to get a Deck Shelves submenu with **Edit · Duplicate · Collapse / Expand shelf · Hide / Show · Move up / Move down · Delete** — the same actions you already have in the QAM list, available right where you are.
- **More native-style entries in the fallback menu.** When Deck Shelves can't extract Steam's full native menu (older builds, unusual configs), the fallback now also shows **Verify integrity of installed files**, **Uninstall** and **Browse screenshots** alongside Play / Properties / View Details — same `SteamClient` calls Steam uses, so the behaviour matches the native menu.
- **Three new "Sort by" options.** The sort picker in the shelf editor now includes **App Status** (Running / Installing / Downloading first), **Deck Compatibility** (Verified → Playable → Unsupported → Unknown) and **Controller Support** (Full → Partial → None). All three support the ascending / descending toggle already available for other sorts.

### Fixed

- **Edit modal preview now matches the home shelf — full overhaul.** A pile of small differences between the preview and the real home shelf are gone in this release: switching tabs no longer leaves the preview showing the old game count; the "See more" and refresh tiles now follow the same rules as the home shelf and appear in the right order (refresh, then "See more"); name-only placeholder cards stop overshooting their neighbours; "See more" / refresh tiles no longer steal gamepad focus; the faint blue/gray gutter around featured cards is gone; the focus highlight now hugs the image instead of floating around it; game names and playtime show only on the focused card (matching home); card sizes stay consistent when you switch to manual sort, the highlight picker or the hidden-games picker. The Refresh tile in the preview also actually re-resolves the shelf now (random / smart shelves visibly reshuffle), with cache scoping that doesn't disturb your saved home shelves.
- **Focus returns to the right game when leaving a game's page.** The home screen no longer snaps focus back to the first game when you exit a game's view — it stays on the card you came from, even when "Show first shelf background art" is off (which used to be a workaround).
- **Collection filter — better behaviour and easier to configure.** Two paired improvements: (1) shelves with a Collection filter no longer mix in random library entries when the collection name didn't resolve to any games (reported on Bazzite — empty result is now visible instead of leaking the whole library); (2) the input is now a dropdown populated with your real Steam collections (same source as the Source picker), so name lookups are bypassed entirely. The invert toggle is also now available for Collection filters — useful for "everything except this collection" shelves.
- **Settings save reliability hotfix.** A regression in this update could cause shelves to "disappear" on the next load (in fact they were silently reset to defaults because the new update-notifier settings were rejected by the loader). Fixed before release; existing shelves are preserved.
- **Smart shelves now respect "Match native size" on first appearance.** Previously, a smart shelf could render at the default card size when it mounted later than the rest (e.g. smart shelves gated by visibility windows), even with the global "Match native size" toggle on. They now pick up the native dimensions on the first frame.
- **`appStatus = running` filter picks up running games promptly — and no more empty "loading gap" between shelves.** Two paired fixes for the same area. The plugin now subscribes to Steam's game-launch event and re-reads the live state right away (debounced 1.5 s so the multi-event launch sequence coalesces into one refresh) — Running shelves update without waiting for the 30-second poll. And the transient spinner that used to flash between shelves on every refresh (visible as a 30 px empty band) is now reserved for the very first load; subsequent refreshes keep the prior content visible until the new metadata lands.
- **Shelf-card menu — the `Deck Shelves` entry reliably appears in the native menu (across SteamOS 3.5 → 3.9).** Long-press or press the menu button on any card in your shelves and the full native Steam menu (Play, Manage, Properties, achievements, friends playing, etc.) now opens with the Deck Shelves submenu appended at the bottom — not replacing the native entries. Menu labels follow your language instead of falling back to English. The DFL fallback menu (when the native one can't be reached) was also enriched with Verify integrity / Uninstall / Browse screenshots so it matches the native menu more closely.

## [2.1.1] - 2026-05-09

### Added

- **D-pad now stops on collapsed shelves.** Vertical navigation with the D-pad now lands focus on the `+ Title` line of a collapsed shelf instead of skipping over it. Press A to expand. Mouse / touch click still toggles as before.
- **British English and Canadian French.** The plugin now supports `en-GB` (British English — "Favourites", etc.) and `fr-CA` (Canadian French — corrected accents and Canadian vocabulary). Both are selected automatically based on the Steam Deck's system language.
- **Traditional Chinese** (`zh-TW`) translations added.
- **Filter by app status.** New filter type with four toggles: **Downloading / Updating** (update actively in progress), **Queued / Paused** (update pending but not yet running), **Installing** (first-time install), **Running** (currently launching or playing). Default selection is both download states, enabling a "Download Queue" shelf out of the box. Extends the existing boolean "Update Pending" filter with per-state granularity.

### Fixed

- **"New" badge window corrected to 14 days.** The badge filter was using 30 days internally while the shelf renderer already used 14 — now both match, consistent with Steam's native "new to library" badge.
- **Hero art not restoring after returning from a game.** Cover art could get stuck showing the last-played game instead of updating when you returned to the home screen. Fixed.

## [2.1.0] - 2026-05-08

### Added

- **Filter by shortcut type.** New filter type in the shelf editor: pick which kinds of library entries to include — **Games** (Steam games), **Software** (Steam apps like Streaming apps), **Tools** (Proton, runtimes, redistributables), or **Non-Steam links** (shortcuts added outside Steam). Mix and match; each kind has its own toggle.
- **Deduplicate by exact name.** New toggle in each shelf's Display tab (and a global counterpart in settings). When on, if two entries share an exact name, only one is kept — Steam wins over non-Steam shortcuts.
- **Manually hide games per shelf.** New "Hide specific games" toggle (last entry in the Display tab) reveals a mini-card picker where you tap a game to exclude it from that shelf. The shelf still targets the configured number of visible games — extras are fetched automatically to fill the gap.
- **Narrow collection and tab sources with filters.** When a shelf's source is a collection or library tab, a dedicated **Additional Filters** tab appears in the shelf editor with a full filter panel — same options as the regular Filters tab, applied on top of the source results (e.g. source = Favorites collection, refine to installed only).
- **Per-day schedule for smart shelves.** A new **Allow per-day schedule** toggle in the Smart Filters tab opens a dedicated **Overrides** tab where you can set different hour ranges for specific weekdays — e.g. "10:00–12:00 on Mon/Wed/Fri but 18:00–22:00 on weekends". The Overrides tab shows a summary of the configured days/hours at the top and per-weekday hour-range editors below. The basic visibility settings (restrict by hour, default hour ranges, days of the week) now live at the bottom of the Smart Filters tab itself.
- **Live preview of how each shelf renders.** The preview area in both shelf editors now shows real cards as they appear on the home: cover art, **game name**, **status line** (playtime / install / update), **compat tier badges** (Verified / Playable / Unsupported), and the **New** badge — with the **shelf title** above and the **See more** / **Refresh** trailing tiles where applicable. Every Display-tab toggle updates the preview instantly, so you can see the effect of "hide compat icons" / "hide game names" / etc. as you flip them.

### Changed

- **Edit modals — taller content area.** The edit modals are ~60–80px taller and the scrollable tab content has matching extra room, so configuring a shelf with many filters or smart-shelf params no longer feels cramped.
- **Faster shelf load after a Steam restart.** Each shelf's per-game metadata lookups now run in parallel instead of sequentially. On a cold cache (typical right after Steam restart) this collapses populate-time from "N games × per-call latency" to roughly "the slowest single call", so artwork / playtime / status appears with much less staircase.

### Fixed

- **Shelves with time windows now disappear on time.** A combination of a 60-min resolve cache and a missing re-render step could keep a shelf visible up to an hour after its configured window ended. Visibility is now re-checked immediately at the boundary, caches are flushed, and modes with built-in time logic (e.g. Spare Time) are also covered even when no explicit schedule is set.
- **Days of week — empty selection now warns instead of silently meaning "every day".** When you uncheck all 7 weekday chips, the picker shows an orange warning that the shelf will not appear. The default for new shelves is still all 7 days checked.

## [2.0.1] - 2026-05-06

### Added

- **Cancel really cancels — for every template.** Adding a shelf from any picker entry (Blank, every regular template, every smart template, Custom) now opens the editor against a draft — nothing is created in your shelves list until you press **Save**. Closing the modal or pressing Cancel discards the draft, so the prior "empty New shelf" leftovers no longer show up after browsing the pickers.
- **Per-shelf hide toggles for "See more" and the refresh tile.** Two new toggles in each shelf's Display tab and global counterparts in the QAM Visual section. The shelf still recomputes / refreshes on its normal cadence; only the visible trailing card is suppressed.
- **Sort direction toggle.** Each sort dropdown in the shelf and smart-shelf editors now has a small **↓ / ↑** button next to it that flips between descending (the natural order) and ascending. Hidden for **Manual** and **Random** where direction has no meaning.
- **Icons on Steam Cloud and Deck Verified template buttons** in the shelf-template picker (☁️ and 🛡✓), matching the visual style of the other template entries.

### Changed

- **Up to 50 cards per shelf.** The per-shelf limit slider now goes to 50 in both the regular and smart shelf editors.
- **"New" tag matches the native one.** Themes that recolor the native SteamOS "Novo / New" badge (Colored Toggles, Obsidian, Outrun, etc.) now tint our badge in the same color automatically, with nothing to set. Without a theme it stays the native Steam blue.
- **Random isn't offered as a base sort under manual order.** Manual order + random would re-shuffle the shelf on every render, defeating the explicit ordering. Existing shelves that had this pairing keep their stored value; the option is just hidden from the dropdown.
- **Less Proton / runtime noise in smart shelves.** Quick Play, Deck Picks, Rediscover and On Deck now skip non-game entries (Proton, Steam Linux Runtime, redistributables, tools) so the shelves surface real games even when your library has a lot of system-managed installs.

### Fixed

- **Merge filter is editable again.** Picking **Merge** as a filter type now opens an inner panel where you can add, remove and reorder its child filters and pick its own AND/OR mode. Nesting Merge inside Merge works as well — useful for "Steam installed **or** any non-Steam shortcut" in a single shelf.
- **Unifideck shortcuts no longer always count as installed.** Shortcuts registered by Unifideck used to report as installed even when the underlying app wasn't on disk. The plugin now checks the `[Unifideck] Installed` collection (with size-on-disk and last-played as fallbacks) so the **Installed** filter and indicators reflect reality.

## [2.0.0] - 2026-04-30

### Added

- **Custom smart shelf.** New "Custom / Blank" entry at the top of the smart-shelf template picker. Build a smart shelf from scratch with your own filters and sort — same flexibility as a regular shelf, but it lives in the smart-shelf section.
- **Time-of-day visibility for smart shelves.** Each smart shelf can now restrict itself to one or more hour ranges (e.g. show "Spare Time picks" between 06–09, 12–14 and 19–22) and / or to specific days of the week. Add as many ranges as you like with the **+ Add range** button; remove individual ranges with the ✕ button. Day-of-week chips and range controls are fully gamepad-navigable (D-pad left/right between hour pickers and across the 7-day row). Spare Time shelves come pre-populated with their built-in windows; Time of Day shelves show the inner hour boundaries as informational context. Days default to all-checked — uncheck the ones you want to exclude (an empty selection means "never visible"). Visibility flips happen exactly at the boundary — no polling.
- **More dials per smart-shelf template.** Every smart shelf that previously hardcoded a Steam Deck compatibility filter (Quick Play, Deck Picks, Rediscover, On Deck, Spare Time, Long Session, Best Unplayed, Not Started, Interrupted) now exposes a **Deck Compatibility** dropdown in the editor — pick "Any / Unsupported and above / Playable and above / Verified only" per shelf. Spare Time also gets a **Max playtime** field (was hardcoded at 120 min). Playtime values are now editable as numeric inputs instead of sliders for finer control.
- **New "Smart filters" tab** in the smart-shelf editor groups the mode-specific tuning (params, visibility window, day filter, time-of-day boundaries) so the Source tab stays focused on the basics (title, sort, limit, refresh interval). The old "Filters" tab is now labeled "Additional filters" and the toggle that gated it was removed — adding filter rows is enough.
- **Manual-sort preview centering fixed.** When you reordered a card to the left in the highlight/sort preview row, the card occasionally scrolled off the left edge. It now stays centered both ways.

- **No more empty dropdowns.** Source pickers (collection / library tab / external) and the smart-shelf sort picker now always show a value: the matching one when there is one, or a localized "Select" placeholder when no options have loaded yet. The smart-shelf sort defaults to a sensible per-mode value (recent / playtime / random / alphabetical) instead of an opaque "use default".

## [1.6.3] - 2026-04-29

### Added

- **Refresh card on shelves with random sort.** Shelves you've set to **Random** order now get a Refresh tile at the end of the row — clicking it reshuffles only that shelf with a quick spin animation. Mirrors how smart shelves like Roleta and Hora do dia already work; the refresh tile only appears where the result can actually change between two clicks.
- **Hide game names (per shelf and global).** New toggle in each shelf's Display tab and in the QAM Visual section. When on, the game name disappears from cards — only the artwork (and optionally the playtime / status line) is shown. Useful for theme-heavy setups where the artwork already carries the title.
- **Hide install indicator (per shelf and global).** New toggle that hides the install / download / update / play icons in the status line while keeping playtime visible. Use it together with **Hide status line** for a cleaner card grid, or alone to keep playtime but drop the install state icon.

### Fixed

- **Game context menu now works on SteamOS 3.7.21 again.** The plugin now detects the OS version and falls back to the simpler menu detection used in older releases when running on SteamOS 3.7 or older — with the modern flow kept intact for 3.8 / 3.9. The fallback menu (Play / Properties / View Details) is the same on every version, so even if menu detection fails the MENU button always surfaces something usable.

## [1.6.2] - 2026-04-28

### Added

- **Three new shelf templates surface in the About → Shelves docs.** Steam Cloud, Deck Verified, and Top Reviewed now have proper descriptions in your language — the templates themselves landed earlier; this fills in the help text in all 16 supported languages.
- **Cleaner translations across the smart shelves docs.** The "Sort: alphabetical / Sort: last session / …" lines that appeared in English on every non-English locale are now translated, plus the smart-shelf parameter labels (Days back, Min/Max playtime, Refresh interval, etc.) and category names (Daily, Discovery, Deck Ready, Anything Goes).
- **Hide shelf title (per-shelf and global).** New toggle in the QAM Visual section and inside each shelf's Display tab — when on, the row's title block disappears and the cards row stays visible regardless of the collapse state. Useful for theme-heavy setups where the row title duplicates artwork already in the card.
- **About → Learn more.** New section in the About page with **GitHub** and **Report issue / request feature** buttons (D-pad navigates between them sideways), plus an inline **Other versions** link in the version footer pointing to the releases page.
- **Lighter, friendlier icons across the QAM and edit modals.** Filters, Display, Sort, Smart Shelves, Saved Filters, About, Behavior, Shelves, Visual Global section headers all picked up matching feather-style icons; Source / Visual / Overview / How to / Shelves docs intentionally stayed icon-free.

### Changed

- **Translations swept across all 16 locales.** Removed 20 unused keys (translation strings that no longer matched any UI surface) and translated 380 strings that had been left in English in non-English locales. Locale files are now sorted alphabetically for stable diffs.

### Fixed

- **"Recently Played" template now opens with the correct source in the edit modal.** A wrong tab id ("recent" — never exposed by Steam) made the source field fall back to the first available option whenever you opened the modal. The template now uses a filter source sorted by recent. Existing affected shelves are migrated automatically the first time you open the plugin after this update.
- **Mini-card preview no longer clips the green selection outline or focus glow.** The bottom edge of focused cards in the highlight picker / manual-sort row stayed cut by the surrounding container's overflow boundary; preview rows now scroll the focused card fully into view.
- **ArtHero hero label aligns with the focused card's left edge.** A 40px floor on the label's position offset it 16px to the right when the row sat close to the screen edge — gone now.

## [1.6.1] - 2026-04-27

### Added

- **Plugin API v2.** Other plugins can now extend Deck Shelves at runtime — registering custom shelf sources, smart-shelf templates, filter types, sort options, import formats, and pre-baked saved filters. Anything they register becomes available everywhere it would naturally appear (shelf editor dropdowns, smart-shelf picker, filter resolver). Read-only contracts are also exposed for plugins that want to consume Deck Shelves state in the future. Full guide and worked examples in `docs/plugin-api.md`.
- **CSS Loader compatibility (ArtHero family).** When the native recents are hidden and a CSS Loader theme is active, the first shelf is now wired into the theme's recents styling — themes that paint a hero or restyle the recents block now flow into the promoted shelf without breaking plugin styling. With ArtHero specifically, the focused game's name and status now appear above the row matching native ArtHero exactly (font sizes, status icon hidden when the game is installed and up to date, label tracks the focused tile horizontally as you scroll). The hero image follows only the focused card on the first/promoted shelf — focusing cards in shelves below no longer hijacks the hero — and updates instantly when ArtHero is toggled on/off without needing a Steam restart.
- **TiltedHome compatibility.** When a CSS Loader theme defines a tilt angle (TiltedHome / Renaissance), the entire shelf card tilts as a parallelogram — image, label, focus glow, "view more" card, and "refresh" card all participate. The focused card stands out with the native scale lift plus tilt; cards visually overlap like in native TiltedHome instead of needing artificial space between them. Zero overhead when no theme is active.
- **Refresh card on smart shelves.** Smart shelves whose result can actually change between clicks (Roleta, Hora do dia, Tempo livre, Jogados recentemente) now end with a **Refresh** card instead of "view more in library" — clicking it re-resolves just that shelf with a quick spin animation. Smart shelves whose result is deterministic (Daily Pick, Quick Play, Deck Picks, Best Unplayed, etc.) drop the trailing card entirely so you don't tap a button that wouldn't change anything.

### Changed

- **The "first shelf" promotion is more reliable.** When the native recents are hidden and the first shelf in your config resolves to zero games, the slot now skips over to the next shelf in your config order — without the empty shelf's title nominally claiming the slot. Same logic also keeps the same candidate even when a non-Steam shelf happens to load faster than a Steam one — your intended top shelf wins, regardless of which finished resolving first.
- **Edit modals scale with screen size.** Source, Filters, Visual, and Display tabs now scale their content area to the viewport (up to 720px tall on big screens, ~410px on Steam Deck) instead of being hard-clipped at 410px. Decky-style fields no longer get cut on the right edge of scrollable tabs (Source / Visual) on bigger screens — content lines up flush with non-scrollable tabs (Filters / Display).

## [1.6.0] - 2026-04-24

### Added

- **Save and reuse filters.** Build a filter combo inside a shelf's Filters tab, name it, and apply it to any other shelf later — saved filters live in their own collapsible section in the Quick Access Menu, where you can rename or delete them.
- **Edit smart shelves.** Smart shelves (Quick Play, Deck Picks, Daily Pick, etc.) can finally be customized. Override the built-in sort with any of the standard orders (alphabetical, playtime, release date, review score…), narrow the candidate pool with extra filters, and tweak the same visual options as regular shelves (highlight first, highlight all, hide badges, etc.).
- **Pick your order for manual-sort shelves.** When you set a shelf to manual order, a new dropdown lets you choose the base ordering for the games you haven't explicitly placed — so unplaced games can fall through in playtime, release date, or any other order you prefer, not just alphabetical.
- **Drag shelves by title on the home screen.** Hold a shelf title for about a third of a second with mouse or touch and drag it to a new position. D-pad navigation is untouched, smart shelves are excluded (their position is controlled by the "at bottom" toggle).
- **Drag shelves in the QAM panel too.** Hold-and-drag now works alongside the existing move-up / move-down buttons — use whichever is faster for you.
- **Templates grouped by category.** Both the normal and smart shelf pickers now organize templates into collapsible categories (By Status, By Time, By Compatibility, By Platform, Other) so finding the one you want is quicker.
- **Highlight specific games.** A shelf can feature any set of individual games, not just the first one or all of them. Toggle "Highlight specific games" in the Visual tab and check the ones you want — a live preview shows exactly how the shelf will render.
- **Cloud saves and controller support filters.** Two new filter types let you narrow shelves to games with Steam Cloud or partial/full controller support.

### Changed

- **Modal content no longer gets clipped on the sides.** Dropdowns, toggles, and preview rows inside the edit modals now use the same horizontal rhythm as Decky's native fields — content lines up end-to-end instead of getting cut.
- **Preview rows stay centered when you move cards.** Clicking a chevron on a mini-card in the manual-sort row smoothly re-centers the shifted card, and toggling a card to featured in the highlight preview re-centers it when its neighbors reflow.
- **Home shelves are faster.** Shelves now skip unnecessary re-renders when unrelated settings change, so the home stays snappy when you toggle something in the QAM. Background safety-net timers run less often (4× fewer wake-ups on the home nav patch), saving a small but real bit of battery during idle viewing.
- **Shelves no longer flicker with stale results.** Rapidly changing a shelf's settings — switching sort back and forth, editing a filter — no longer lets a slow previous resolve overwrite a newer one. Only the latest result is rendered.
- **Regular shelves and smart shelves share the same editing experience.** Same tabs, same visual controls, same preview behavior — you only see what's relevant for each shelf type.
- **Template picker + TabMaster import layouts.** Cleaner 2-column grids; Steam-native entries in the TabMaster import now show a Steam logo so they're easy to spot.
- **More sort options for every shelf type.** Sort by alphabetical, last session, playtime, release date, size on disk, Metacritic, Steam review score, recently added, or random — no matter if the shelf is from a collection, a library tab, or a filter.

### Fixed

- **Menu button responds again after a Steam Deck restart** (issue #25). The button now opens the game context menu reliably on every press, even on the first try after a cold boot. The simpler fallback menu (Play / Properties / View Details) appears when the full native menu isn't available in your SteamOS build; if you open a native Steam menu elsewhere, the real menu becomes available for subsequent presses automatically.
- **No more visual tilt when scrolling DOWN past the last shelf** when you have the home tabs hidden.
- **Manual base sort actually takes effect** on filter-based shelves — previously the base order silently fell back to alphabetical on those.
- **Missing translations.** All new text from this release is translated into every supported language (en-US, pt-BR, pt-PT, es-419, es-ES, de-DE, fr-FR, it-IT, ja-JP, ko-KR, nl-NL, pl-PL, ru-RU, tr-TR, uk-UA, zh-CN).
- **A collapsed shelf stays collapsed when it loses the native-recents slot.** If you had manually collapsed a shelf and then turned on "Hide recent games" (which promotes that shelf to be first on the home), the shelf would stay collapsed forever after — its remembered state was being overwritten. Now the shelf is forced open only while it holds the slot; your original collapsed/expanded choice is restored as soon as it moves down.
- **The "first shelf" slot now promotes the first shelf that actually shows games.** If your top shelf is a filter that sometimes resolves to zero games (e.g. "Games awaiting update"), the slot used to sit empty and the next populated shelf below stayed collapsed. The slot now re-targets automatically to whichever shelf is first on screen, re-expanding and locking it until another shelf takes its place.

## [1.5.3] - 2026-04-22

### Added

- **Dedicated Smart Shelves and Sort pages in About.** The in-plugin docs now have separate tabs for all 15 smart-shelf templates (grouped by category with sort/timing notes) and all 8 sort modes.
- **Menu button on overlay cards.** With "Use shelf as Recents" active, pressing the menu/options button on a focused card now opens the game context menu.
- **Overlay recovers on its own.** If the overlay fails to kick in on a cold boot or after sleep, longer startup timers, a 2-minute refresh, and a resume-from-suspend hook re-attempt injection automatically.

### Fixed

- **Hero art follows the current focused game** when games are substituted in the overlay — no more leftover background from the previously focused game.
- **Smoother focus transitions on overlay cards.** Stacked render callbacks were breaking the native cross-fade; they no longer stack.
- **Context menu recovers from render errors on SteamOS 3.9.** If rendering fails, the cached menu component is cleared so the next press re-extracts against the current bundle.
- **QAM collapsible sections show a proper focus highlight** when navigated with a gamepad.

## [1.5.2] - 2026-04-21

### Added

- **Sort for every shelf type.** The full sort dropdown (alphabetical, last session, playtime, release date, size on disk, Metacritic, Steam review score, recently added, random) is now available for collection, tab, and external shelves — not only filter shelves.
- **Random sort.** Shuffle a shelf's games on every resolve.
- **"Surprise Me" count is visible in the QAM slider label** — e.g. "Surprise Me (3)" — so you can read the configured count without opening the slider.
- **Pick any shelf as native recents replacement.** With "Use shelf as Recents" on, you can now choose a specific shelf in a dropdown instead of always getting the first visible one.
- **"Highlight first" respects your overlay toggle.** When a shelf powers native recents, the hero-sized first card honours `highlightFirst` / `globalHighlightFirst` instead of always being on.

### Fixed

- **Collections now load reliably in the shelf editor,** including on SteamOS builds where the usual store API is unavailable.
- **Non-Steam apps on native recents replacement** no longer blocked the overlay — only truly native-only shelves render, non-Steam apps pass through with the existing error trap as safety.
- **Hero art bottom fade restored.** The subtle 10% fade to page background over the last 5px is back — no more 30% overlay.
- **Hero art envelopes the shelf** by 60px above and below, matching the original native look.
- **Playtime shown on non-Steam shortcuts** on the focused card (was gated incorrectly).
- **Changing sort on a non-filter shelf now actually re-orders** the games and invalidates the cache so you don't see the old order flash first.
- **Non-Steam duplicates across launchers preserved.** A game with the same name from two different storefronts is kept as separate entries; only true duplicates are merged.

## [1.5.1] - 2026-04-19

### Fixed

- **"Highlight all" saved again.** Both the per-shelf and global toggles were silently getting dropped on save — they now persist correctly.
- **Filter tab navigable with the gamepad.** Filters inside the shelf editor were unreachable via D-pad; now every dropdown and button is in the navigation tree.

### Changed

- **Developer / publisher / app-id list filter descriptions translated** into all 15 non-English locales (previously left in English).

## [1.5.0] - 2026-04-19

### Added

- **Highlight all.** New toggle (per-shelf and global) renders every card in a shelf as a featured landscape card.
- **Publisher filter.** Filter games by publisher name, same pattern as the existing developer filter.
- **App ID list filter.** Match games by an explicit, comma-separated list of app IDs (equivalent to TabMaster's whitelist filter).
- **CSS Loader theme-friendly first shelf.** When "Hide recent games" is active and a CSS Loader theme is in use, the first shelf gets the same native classes as the recents area, so themes like ArtHero can style it consistently.

### Changed

- **QAM stays tidy when the plugin is disabled.** Smart Shelves and global-toggles sections are hidden when the main switch is off — only the main toggle and the shelf list remain.

### Fixed

- **DOWN navigation on the last shelf** no longer wraps back to the first when home tabs are hidden — focus stays put.
- **Focus bridge from native tabs** no longer jumps into the first shelf by accident when you're navigating within the tabs themselves.

## [1.4.0] - 2026-04-18

### Added

- **Smart shelves.** A new shelf type whose content is picked automatically by heuristics — appears on the home only when the heuristic returns results, disappears otherwise. Fifteen templates: Daily Pick, Deck Picks, On Deck, Recently Played, Long Sessions, Not Started, Best Unplayed, Quick Play, Interrupted, Non-Steam, Spare Time, Time of Day, Rediscover, Forgotten, and Roulette.
- **Surprise Me.** Picks 1–5 smart templates for you each day using a deterministic daily seed. A slider (0–5) sets the exact count; 0 lets the system cycle between 2, 3, or 4 per day.
- **Forgotten** (owned 3+ years, never launched) and **Spare Time** (installed + under 2 h, only during 6–9 h / 12–14 h / 19–22 h) templates added.
- **Icons on every template picker button** — quicker visual scanning.
- **About → Shelves now documents standard shelf templates** before the smart shelves section.
- **Two new standard shelf templates:** Non-Steam / Emulators and Long Sessions.
- Full translations for every smart-shelf and template string across all 16 locales.

### Changed

- **Shelf-to-shelf centering feels smooth** when navigating vertically — eliminated the stutter from competing scroll calls.
- **Card focus ring picks up the theme accent color** when the active theme defines one, with a safe transparent fallback.
- **Native focus animations play through** on shelf cards under ArtHero and similar CSS Loader themes.
- **Hero background matches native recents geometry** — aligns with ArtHero layout.

### Fixed

- **Collection loading no longer crashes the Decky error boundary** when Steam's collection store isn't fully initialised yet.
- **Home recovery after enabling replace-source.** No duplicate first shelf, no stacked heroes, no stuck-collapsed row.

## [1.3.1] - 2026-04-17

### Changed

- **Home renders faster.** Several allocations per card and re-computations per shelf eliminated with memoization.
- **README and docs** got the latest experimental toggles and filter types documented.

### Fixed

- **Recents-replacement self-heals.** After repeated silent failures the feature switches to the standard "Hide recent games" fallback instead of staying in a broken state.

## [1.3.0] - 2026-04-16

### Added

- **Use first shelf as recents (experimental).** With "Hide recent games" active, the first visible shelf's games are injected into the native recents slot. You reuse 100% of the native look and feel (hero zoom, focus ring, CSS Loader support). Auto-disables with a banner if the injection runs into errors.
- **Hide home tabs.** Hides the native What's New / Friends / Recommendations area independently of "Hide recent games".

### Changed

- **Automatic fallback to "Hide recents" visual mode** if the experimental replace-source feature runs into runtime errors.

## [1.2.5] - 2026-04-16

### Changed

- **Focus restoration after returning from a game.** Much more reliable — focus lands back on the exact card/shelf you activated, instead of snapping to the first shelf sometimes.
- **Card size is stable on cold boot.** No more brief card reflow when the home first renders — cached dimensions are used immediately.
- **Focus never gets "lost" from shelves** after multiple collapse/expand cycles.

### Fixed

- **Collapsing a distant shelf no longer steals focus** from the currently focused shelf.
- **"Installed" filter is now accurate for non-Steam shortcuts** — UnifiDeck apps are cross-referenced with the `[Unifideck] Installed` collection to avoid false positives.

## [1.2.4] - 2026-04-14

### Changed

- **Less background work.** Polling intervals are replaced by event-driven refreshes where possible — lighter on the battery.
- **Cleaner QAM layout.** Action buttons regrouped (Add / Import / Export on the left; TabMaster on the right) and button rows flush with the QAM edge.
- **Faster first render.** Card dimensions are cached per viewport/DPI so the first shelf paints with the right sizes immediately.
- **"Show background art" toggle is hidden** when "Hide recent games" is off (instead of being disabled) — no more dead UI state.
- **About page sections scroll** reliably on every subpage.

## [1.2.3] - 2026-04-11

### Added

- **Dev workflow scripts.** `pnpm run precommit` and a full `update` family for dependency management.
- **Recents hidden = gamepad skips the recents section.** Focusable elements in the hidden recents receive `tabindex=-1` so the D-pad jumps directly to shelves. Programmatic focus moves to the first shelf card with retries if needed.
- **New shelves appear at the top of the list.** Duplicated shelves appear right below the original, and creating a blank shelf opens the edit modal immediately.
- **Screenshot automation** covers the Create Shelf picker and the Import Shelves modal, and navigates robustly to the Decky plugin tab regardless of locale.

### Changed

- **Home validation logic rewritten.** Recents are always forced visible when the plugin is disabled, no shelves resolve, or all shelves are hidden — the toggle value is never force-changed behind your back.
- **QAM layout.** Clear "Shelves" and "Apply globally" section headers; shelf list entries ellipsize on a single line.
- **Hero fade follows your theme.** Uses the theme's page background color (via `--ds-page-bg`) automatically.

### Fixed

- **Second shelf title no longer hides behind the hero.**
- **Featured card no longer flashes/resizes after initial render.**

## [1.2.2] - 2026-04-09

### Fixed

- Background color inside the hero region.

## [1.2.1] - 2026-04-09

### Added

- **"Show background art"** — when recents are hidden, the first shelf shows hero background art on card focus, matching native behavior and CSS Loader theme tweaks.
- **Global "Match native card size" and "Highlight first game"** toggles with precedence over per-shelf settings.
- **Placeholder cards** for games without art — styled card with the game name instead of a broken image.
- **Mouse hover support** — card labels, brightness, and compat badges activate on hover without interfering with gamepad.

### Changed

- **Card size transitions smoothly** when a card becomes featured.
- **Hero background replicates the native DOM chain** for CSS Loader theme compatibility.
- **Documentation consolidated** into a `docs/` directory.

### Fixed

- **Vertical shelf centering** works on screens where the fallback scroll math was off.

## [1.2.0] - 2026-04-09

### Added

- **Dynamic card sizing** — shelf cards match the native SteamOS card size per viewport.
- **"Highlight first game"** renders the first card in a shelf as a landscape featured card.
- **"Hide recent games"** toggle hides the native recents section from the home.
- **Crash protection** — home mount errors automatically disable shelves with a retry button in the QAM.
- **Developer / Publisher filter** — preloads data in groups so long publisher lists aren't slow.

### Changed

- **Lighter on the battery.** Polling replaced with MutationObservers; reduced timer frequencies across the home, QAM, and focus restoration.
- **Landscape art fallback chain** — custom hero images take priority, then local `header.jpg`, then CDN variants.

### Fixed

- **Focus ring respects art height** on featured cards.
- **"Hide recents" persists across QAM reopens.**

## [1.1.3] - 2026-04-07

### Changed

- **Horizontal shelf navigation matches native recents pacing.** One D-pad press = one card, with a ~200ms pause when holding, so focus and scroll stay in sync.

### Fixed

- **Context menu extraction** always restores its React override via `try/finally` — no stale monkey-patches if extraction throws.

## [1.1.2] - 2026-04-07

### Added

- **Compatibility tier badges on cards** (Steam Deck Verified / Playable) with themed colors.
- **CSS Loader / DeckThemes compatibility**: shelf cards now receive the same native Steam card classes so most theme CSS rules apply to shelf cards exactly as they do to native recents cards.
- **Native focus animation color** follows the active theme's accent color.

### Fixed

- **Installed detection is now accurate.** Only explicit `installed: true` in `per_client_data` marks a game as installed — no more false positives for games available on remote clients.
- **Non-Steam shortcuts default to not installed** when no install evidence is present.
- **Play icon and status text** inherit the right theme color after theme changes, without a Steam reload.

## [1.1.1] - 2026-04-06

### Added

- **Class names read at plugin mount.** Shelf selectors survive Steam updates without hardcoded hashes.
- **Static classmap seed.** Selectors are available immediately at startup, before the class names are read.

### Changed

- **CI and workflow improvements.** Release workflow leaner, version bumps triggered from PR title tags (`[CLEANUP]` / `[ENHANCEMENT]`).
- **Translations:** "Folder" and "Browse" strings now translated in every locale.

### Fixed

- **Compatibility checks** in French, German, and Italian locales (previously untranslated status strings).
- **Vertical shelf navigation no longer double-scrolls** between shelves.

## [1.1.0] - 2026-04-04

### Added

- **Languages.** Expanded to 16 fully translated languages — added PT-PT, ES-419, RU, PL, NL, TR, UK, JA, KO, ZH-CN.
- **"Recently added" sort** — sorts by library acquisition date instead of last played.
- **Localized Favorites.** The Favorites shelf now works on every language (FR, DE, ES, IT, PT, etc.) regardless of Steam's locale.
- **About page is scrollable with the gamepad.**
- **Expanded filter documentation** in the About page with all 15 filter types and 8 sort options.
- **Shelf app ID cache in localStorage** — instant display after standby resume.
- **Startup readiness retry** — shelves wait for Steam's app data instead of showing empty.

### Changed

- **Shelf card border-radius inherits from the active theme** via a CSS custom property.
- **Horizontal shelf navigation centers the focused card** instead of pinning to the left edge.

### Fixed

- **Favorites shelf now displays on non-English systems.**
- **"Recently Added" template correctly sorts by acquisition date.**
- **Game covers match the visual style of native Steam cards** when CSS Loader themes are active.
- **Non-Steam shortcuts no longer incorrectly marked as installed** based on exe_path.

## [1.0.0] - 2026-04-02

### Added

- **Public plugin API** — other plugins can register shelf sources via `window.__DECK_SHELVES_API__`.
- **First-run banner** with ready-to-use templates (Favorites, Recently Played, Installed).
- **Shelf templates** — common shelves like most-played, recently added, awaiting update, and played in the last 7 days.
- **UnifiDeck integration** — non-Steam apps managed by UnifiDeck (from other storefronts) surface as sources and tabs in the editor.
- **Suspend / resume hooks** — timers pause when the Deck sleeps and the state is revalidated on resume.
- **Atomic settings writes** — `settings.json.bak` backup prevents corruption on power loss.

### Changed

- **Shelves refresh via a global event emitter** instead of per-shelf polling — lighter background work.
- **CI runs Python tests alongside TypeScript tests.**

### Fixed

- **TabMaster import shows proper loading/error states** in the QAM.

## [0.2.0] - 2026-04-02

### Added

- **Advanced filter groups** — filters can now be combined with AND/OR logic and nested, enabling queries like "installed AND (favorites OR played within 7 days)".
- **New filter types:** store tags, achievement count range, friends who own, update pending, and merge (combine multiple sources into one shelf).
- **New sort options:** release date, size on disk, Metacritic score, review score.
- **TabMaster integration** — "Import from TabMaster" appears in the QAM when TabMaster is installed; tabs become shelves.
- **UnifiDeck integration** — non-Steam apps appear automatically in filter and tab shelves.
- **Library tab selection shows real runtime tabs,** including custom tabs from other plugins, instead of a static list.

### Changed

- **Filter shelf editor redesigned** for the group-based filter UI.

### Fixed

- **Delete shelf button no longer leaks destructive styling** into Steam's shutdown menu.
- **Legacy UUID-tab shelves auto-migrate** to the correct filter-based source.

## [0.1.0] - 2026-03-25

### Added

- **Deck Shelves** is released — configurable shelves injected into the Steam Deck home screen.
- **Quick Access Menu panel** for managing shelves.
- **Three shelf types:** Collection, Library Tab, and Filter.
- **Reorder, rename, and hide** shelves without deleting them.
- **Empty-shelf preview warning** when a shelf resolves to nothing.
- **Six initial languages:** en-US, pt-BR, es-ES, fr-FR, de-DE, it-IT.
