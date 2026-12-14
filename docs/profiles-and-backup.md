# Profiles and Backup

Profiles keep whole sets of settings to switch between. Snapshots and backup
files keep your settings safe, and a share code moves one shelf to someone
else.

<p align="center">
  <img src="../assets/screenshots/settings-profiles.png" alt="Settings, the Profiles tab" width="640">
</p>

## Profiles

Settings → Profiles saves every current setting under a name. Turn on **Link
shelves to profile** to save the shelves with it too; applying a profile then
also swaps the shelves on the Home. The **Default** profile, always first, is
the factory settings with your shelves.

Apply a profile from that tab or from the panel. Each profile can also be
duplicated, renamed, deleted, or saved to a file and read back on another
device.

### Triggers

A profile's trigger takes the same rules as a shelf's (see
[the shelf editor](shelf-editor.md#rules)): for example charging, an external
display or the time of day. With automatic switching on, the profile whose
trigger matches is applied, and your own profile comes back when it stops
matching. The panel and the Quick Settings section say which profile a trigger
holds.

## Snapshots

Deck Shelves saves a restore point at most once a day when your settings
change, and right before an import, a restore, a reset, a profile switch or a
Steam account change. You can create one at any time. The five newest
automatic ones are kept; the ones you create stay until you delete them.
Restoring one saves your current state first, so it can be undone.

Snapshots are in Settings → Advanced tools, and in Data & Backup. A line there
tells you when snapshots and backups together pass the size you set.

## Backup files

Settings → Data & Backup exports and imports files: only the shelves, only the
smart shelves, every setting, or the parts you pick. **Export all data**
writes one file with your settings, history and archived Rewinds, and reads it
back on any device.

## Sharing a shelf

A shelf's `⋯` menu has **Share**, which gives a short code, or two lines to
copy. **Import shared**, in the panel and in Data & Backup, takes the code or
the lines and adds the shelf. Parts that only make sense on your device, such
as a condition on your friends or a Bluetooth device, stay out, and the import
says which collections the shelf needs.

## Steam accounts

Each Steam account that signs in on the device keeps its own shelves, smart
shelves, saved filters and profiles; the look and behaviour stay with the
device. When an account signs in for the first time, Deck Shelves asks whether
to copy the shelves shown now or to start with none, and nothing of the other
account is lost. Turn off **Separate settings per Steam account** in Data &
Backup to share one set between accounts.
