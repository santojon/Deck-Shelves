# Troubleshooting

Most problems show up as a notice on top of the panel, with what to do next.
This page covers those notices and the tools in Settings → Advanced tools,
which the Advanced interface level shows.

<p align="center">
  <img src="../assets/screenshots/settings-advanced.png" alt="Settings, the Advanced tools tab" width="640">
</p>

## My shelves are not on the Home

- Check **Enabled** at the top of the panel.
- A shelf may be hidden, or its rules may keep it off for now: the shelf
  editor's Auto tab shows its rules.
- A smart shelf shows only while games match it.

## "Home shelves disabled"

A shelf failed to load, so Deck Shelves took its shelves off the Home. You can
still create and edit them. **Retry** puts them back; **Export shelves and
clear data** saves your shelves to a file first; **Report issue** opens a
report.

## "Safe mode is on"

The Home did not finish loading on the last few starts, so Deck Shelves keeps
its shelves off the Home. The client's own Home still works. **Leave safe
mode** puts your shelves back at once.

If it keeps coming back, three actions help without losing your settings:
**Export everything first**, **Clear start records** and **Clear every
cache**. They are in the notice itself, and in the Recovery card that ends
System information, in Settings → Advanced tools.

The Recovery section of Settings → Data & Backup does one thing: **Restore a
snapshot** goes back to a restore point.

## "Another copy of Deck Shelves is active"

Two installs of the plugin are on, and the other one acts: changes made in
this one are not saved. Remove one of them from the loader.

## The recents replacement failed

The experimental option that puts a shelf in place of the recent games row hit
an error and was turned off; the client's row is hidden instead. **Retry**
tries again, **Disable toggle** turns the option off.

## Advanced tools

- **System information**: the hardware, the software and the plugins installed
  on this device, read-only, including the other plugins Deck Shelves knows how to
  work with. It ends with the Recovery card (see
  ["Safe mode is on"](#safe-mode-is-on)).
- **Factory reset**: deletes the shelves, the smart shelves or every setting,
  after you confirm.
- **Snapshots**: restore points to go back to (see
  [Profiles and backup](profiles-and-backup.md#snapshots)).
- **Cache management**: what each cache takes, and clearing them. They rebuild
  on next use.

## Reporting a problem

**Report a problem** opens a report in your browser with the plugin's version,
your device and, if you allow it, its hardware. Nothing is sent until you
review and submit it. The diagnostic log, in
[Developer tools](developer-tools.md), has the last plugin events.
