# Hard Reload All Tabs

A browser extension (Manifest V3) for Chrome, Edge and Firefox that reloads tabs three ways: all at once, one site at a time, or on a timer. Plain JavaScript, no libraries, no network requests. One source tree; the only build step is zipping it.

## Build and load

Needs Node 22 or newer. There is nothing to install.

```
node scripts/package.js --dev   # or: npm run dev. Writes manifest.json for Chrome and Edge
node scripts/package.js         # or: npm run package. Builds both zips into dist/
```

`manifest.json` is not in the repository: it is a copy of `manifest.chrome.json`. Run `--dev` once after cloning, and again after changing `manifest.chrome.json`.

### Chrome (120 or newer)

1. Run `node scripts/package.js --dev`.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this project folder.
4. Click the puzzle-piece icon in the toolbar and pin **Hard Reload All Tabs**.

After editing code, click the reload arrow on the extension's card. To see background errors, click the **service worker** link on the same card.

### Edge

The same as Chrome, at `edge://extensions`. Developer mode is in the left sidebar.

### Firefox (142 or newer)

1. Run `node scripts/package.js`.
2. Open `about:debugging#/runtime/this-firefox`.
3. Click **Load Temporary Add-on** and select `dist/hard-reload-all-tabs-firefox-<version>.zip`.
4. Click the puzzle-piece icon in the toolbar, then the gear next to **Hard Reload All Tabs**, and choose **Pin to Toolbar**. The countdown badge shows only on a pinned button.

A temporary add-on is removed when Firefox closes. After editing code, package again and load the zip again. To see background errors, click **Inspect** on the add-on's entry. Lint the package with `npx web-ext lint` on the unzipped folder.

## Shortcuts

| Keys | Action |
| --- | --- |
| Alt+Shift+R | Hard reload all tabs in this window |
| Alt+Shift+S (Firefox: Alt+Shift+W) | Reload all tabs from this site |
| Alt+Shift+A | Turn auto-reload on this tab on or off |

Change them at `chrome://extensions/shortcuts` (Edge: `edge://extensions/shortcuts`). If another extension already uses a combination, the browser leaves it unassigned and you can set one there. In Firefox, open `about:addons`, click the gear and choose **Manage Extension Shortcuts**. Firefox uses Alt+Shift+W for the site shortcut because Alt+Shift+S opens its History menu.

## Develop

Needs Node 22 or newer for the tests and scripts. There is nothing to install.

```
node --test                      # unit tests and store-review checks
node scripts/make-icons.js       # redraw icons/
node scripts/package.js          # dist/hard-reload-all-tabs-{chrome,firefox}-<version>.zip
node scripts/package.js --dev    # manifest.json for loading unpacked
```

| Path | Contents |
| --- | --- |
| `background.js` | Background code: all reloads, timers, menus, shortcuts. A service worker in Chrome and Edge, an event page in Firefox |
| `manifest.chrome.json`, `manifest.firefox.json` | One manifest per package |
| `firefox-compat.js` | The two places Firefox behaves differently; packaged for Firefox only |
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
- Incognito tabs are included only if you enable "Allow in Incognito" (Firefox: "Run in Private Windows"). Their addresses are never stored.
- Firefox for Android is not supported.
