# Hard Reload All Tabs

A Chrome extension (Manifest V3) that reloads tabs three ways: all at once, one site at a time, or on a timer. Plain JavaScript, no build step, no libraries, no network requests.

## Load it unpacked

1. Open `chrome://extensions` in Chrome (version 120 or newer).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked**.
4. Select this project folder (the one that contains `manifest.json`).
5. Click the puzzle-piece icon in the toolbar and pin **Hard Reload All Tabs**.

After editing code, click the reload arrow on the extension's card. To see background errors, click the **service worker** link on the same card.

## Shortcuts

| Keys | Action |
| --- | --- |
| Alt+Shift+R | Hard reload all tabs in this window |
| Alt+Shift+S | Reload all tabs from this site |
| Alt+Shift+A | Turn auto-reload on this tab on or off |

Change them at `chrome://extensions/shortcuts`. If another extension already uses a combination, Chrome leaves it unassigned and you can set one there.

## Develop

Needs Node 22 or newer for the tests and scripts. There is nothing to install.

```
node --test                 # unit tests and store-review checks
node scripts/make-icons.js  # redraw icons/
node scripts/package.js     # build dist/hard-reload-all-tabs-<version>.zip
```

| Path | Contents |
| --- | --- |
| `background.js` | Service worker: all reloads, timers, menus, shortcuts |
| `lib/` | Pure logic (filters, patterns, scheduling, settings) plus small UI helpers |
| `popup.*`, `options.*`, `permission.*` | Extension pages |
| `scripts/`, `tests/` | Development only, never packaged |

## How it behaves

- **This site** means the current host (ignoring `www.`) and its subdomains. On `github.com` that includes `gist.github.com`; on `gist.github.com` it does not include `github.com`.
- **Patterns** look like `[scheme://]host[:port][/path]`, with `*` as a wildcard. `*.example.com/*` covers `example.com` and its subdomains.
- **Skip settings** apply to manual and site-timer reloads. A single-tab timer ignores "skip pinned" and "skip active", because you chose that tab.
- **Intervals** start at 30 seconds, the `chrome.alarms` minimum. Chrome may fire an alarm a little late, for example after the computer sleeps.
- **Badge countdown** is redrawn by a short `setTimeout` while a timed tab is visible, which keeps the service worker awake during that time. Reload scheduling uses only `chrome.alarms`.

## Known limits

- Without the optional tab access, a single-tab timer cannot find its tab after Chrome restarts or the extension updates. It is shown as "tab not found" instead of risking a reload of the wrong tab.
- Restored tabs stay unloaded until you open them. With "Skip discarded tabs" on, their timers wait until then.
- Chrome often allows reloading `chrome://` pages, so they can appear in the "reloaded" count.
- Incognito tabs are included only if you enable "Allow in Incognito". Their addresses are never stored.
