# Chrome Web Store publishing kit

## Links for the dashboard

- Privacy policy URL: https://prashanth2github.github.io/hard-reload-all-tabs/privacy.html
- Support URL: https://github.com/Prashanth2Github/hard-reload-all-tabs/issues

## Name ideas

1. Hard Reload All Tabs (current; says exactly what it does)
2. Reload Trio: All Tabs, One Site, Timer
3. TabRefresh: Hard Reload and Auto Reload
4. Refresh Deck
5. Reload Control

Search the store for your choice before you commit. To rename, change `extName` in `_locales/en/messages.json` (also `optionsTitle`), the `<title>` tags and the docs.

## Short description (the store takes it from the manifest; 132 characters maximum)

> Hard reload every tab, just one site’s tabs, or auto-reload on a timer. Private: no data collected.

## Full description

Reload tabs your way, in one small tool.

1. RELOAD EVERY TAB AT ONCE
• Hard reload (skip the cache, like Ctrl+Shift+R) or normal reload
• This window, all windows, or the current tab group
• One click, or Alt+Shift+R

2. RELOAD JUST ONE SITE
• Reload every tab from the site you are on, subdomains included
• Or type a pattern such as *.example.com/* and see how many tabs match before you reload

3. AUTO-RELOAD ON A TIMER
• For one tab or a whole site: 30 seconds to 24 hours
• Countdown on the toolbar icon; pause, resume or stop any timer
• Skips tabs playing audio, and can vary the timing by a few seconds
• Timers are kept when Chrome restarts (single-tab timers need tab access for this)

MADE TO BE CAREFUL
• Skip pinned, audio, sleeping or active tabs
• Add a delay between reloads if you keep lots of tabs open
• Back up and restore settings and timers

PRIVATE
No data collection, no analytics, no ads, no remote code. Access to tab addresses is optional and asked for only when a feature needs it. It never asks for access to what is on your pages.

Free.

## Single purpose statement

Reloading browser tabs: all at once, for a chosen site or URL pattern, or automatically on a timer.

## Permission justifications

| Permission | Text for the review form |
| --- | --- |
| storage | Saves the user's settings and auto-reload timers. |
| alarms | Runs auto-reload timers while the service worker is asleep. |
| contextMenus | Adds reload and auto-reload actions to the page and toolbar icon menus. |
| tabs (optional) | Reads the addresses of open tabs to reload only the tabs of a chosen site or URL pattern, show the match count and tab titles in the timer list, and find a timed tab again after a browser restart. Requested on first use of a site feature. |

**Remote code:** No, I am not using remote code.

## Data usage answers

- Do not tick any data type. The extension sends nothing off the device.
- Tick all three certifications: no selling or transfer of user data, no use unrelated to the single purpose, no use for creditworthiness or lending.
- Privacy policy URL: https://prashanth2github.github.io/hard-reload-all-tabs/privacy.html (it explains what is stored locally).

## Category and language

Category: **Developer Tools** (web developers are the main audience for hard reload). Language: English.

## Screenshots (1280x800)

1. Popup open over several tabs, headline "Hard reload every tab in one click".
2. "This site" section showing the site button and a pattern with its match count: "Reload just one site".
3. Timer list with running countdowns and the badge visible: "Auto-reload on your schedule".
4. Right-click menu with the auto-reload intervals open: "Right-click to start".
5. Settings page, dark mode: "You decide what gets skipped".

Use neutral demo sites. Do not show personal tabs, email or account names.

## Small promo tile (440x280)

Blue background (#0b57d0), the icon large on the left, and on the right three short lines: "All tabs. One site. On a timer." No screenshots or small text.

## Publishing guide

1. **Developer account.** Sign in at https://chrome.google.com/webstore/devconsole, accept the agreement and pay the one-time US$5 registration fee. Turn on 2-Step Verification, verify your contact email and answer the trader/non-trader question.
2. **Prepare.** The privacy policy is served from `docs/privacy.md` by GitHub Pages. When you change `PRIVACY.md`, make the same change there and push.
3. **Package.** `node --test`, then `node scripts/package.js`. Chrome and Edge use `dist/hard-reload-all-tabs-chrome-<version>.zip`.
4. **Upload.** In the dashboard choose **New item** and upload the Chrome zip from `dist/`.
5. **Store listing tab.** Paste the full description, choose category and language, upload the 128 px icon, screenshots and promo tile, and add the support URL above.
6. **Privacy practices tab.** Paste the single purpose and justifications, answer remote code "No", fill in data usage and the privacy policy URL.
7. **Distribution tab.** Free, public, all regions.
8. **Submit for review.** It often takes a few days. If rejected, the email names the policy; fix that point and resubmit.

### Shipping an update

1. Raise `version` in both `manifest.chrome.json` and `manifest.firefox.json` (for example 1.0.1) and add a CHANGELOG entry.
2. Test, then package.
3. In the dashboard open the item, go to **Package**, choose **Upload new package**, then **Submit for review**.
4. Users update automatically. Adding a new *required* permission disables the extension for users until they accept it, so add new permissions as optional.

## Microsoft Edge Add-ons

- Register at Partner Center (https://partner.microsoft.com/dashboard/microsoftedge). There is no registration fee.
- Upload the **Chrome** zip. No changes are needed for Edge.
- Reuse the description, single purpose, permission reasons, data-usage answers, privacy policy URL and support URL above. Say "Edge" where the text says "Chrome".
- Test the zip in Edge first, including the shortcuts and the shortcuts link in the popup.

## Firefox Add-ons (addons.mozilla.org)

- Sign in at https://addons.mozilla.org/developers/ and submit the **Firefox** zip, listed on the site, for desktop Firefox only.
- Add-on ID: `hard-reload-all-tabs@prashanth2github.github.io` (from `manifest.firefox.json`). It cannot change after the first submission.
- Data collection: the manifest declares `none`.
- Source code: the package is not minified or bundled. The packaging script renames the manifest and adds one script tag to `popup.html`. If the form or a reviewer asks for sources, give the repository link and `node scripts/package.js`.
- Summary (250 characters maximum): the short description above.
- Description: the full description above with these changes: "Ctrl+Shift+R" stays, "when Chrome restarts" becomes "when Firefox restarts".
- Category: **Tabs**. License: MIT.
- Screenshots: take them in Firefox.

Notes for the reviewer:

> No account needed. "Reload this site" and URL patterns ask for the optional "tabs" permission on first use. No host permissions, no content scripts, no network requests. firefox-compat.js adapts two calls that behave differently in Firefox.
