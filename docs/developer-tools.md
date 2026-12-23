# Developer Tools

For plugin authors and bug reports. Turn on developer mode in Settings →
Advanced tools, at the Advanced interface level; the **Developer** tab then
appears in Settings. Nothing in it changes your shelves.

<p align="center">
  <img src="../assets/screenshots/settings-developer.png" alt="Settings, the Developer tab" width="640">
</p>

## What it holds

- **On-home debug overlay**: frame rate and shelf drawing figures over the
  Home.
- **Performance**: a read-only view of how much work the Home is doing now and
  per minute.
- **Frame/Machine simulator**: draws the plugin as it looks on other devices,
  and can force the input mode so pointer-only features can be tried without a
  mouse or touch screen.
- **Source resolver**: evaluates one shelf live, read-only, from its sources
  to the games it ends with (see [Filters](filters.md#how-a-shelf-resolves)).
- **Diagnostic log**: the last 50 plugin events, errors, warnings and info,
  cleared when the plugin reloads. Turn on the verbose switch to see the
  developer-only lines too.
- **Preview the Rewind**: this year's Rewind from the history now, as if today
  were its release day. Nothing is kept.
- **Preview the alerts**: the Alerts tab, the bell and the alert dialog over
  sample alerts in every state, and sample toasts. Nothing is kept.

## More

- [Plugin API](plugin-api.md): what Deck Shelves offers other plugins
- [Device inspection](cdp.md): DevTools on the device
- [Development guide](development.md): building and checking the plugin
