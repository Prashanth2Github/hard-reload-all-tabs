---
title: Privacy Policy for Hard Reload All Tabs
---

# Privacy Policy for Hard Reload All Tabs

Last updated: 23 December 2026

Hard Reload All Tabs does not collect, sell or share any user data. It has no servers, analytics, advertising or tracking, and it makes no network requests of its own.

## What stays on your device

- **Timers.** Interval and options for each auto-reload. For a site rule, the site's host name. If you allow tab access, also the address of each tab that has its own timer, so the timer can find the tab after a restart. A backup you import can also add site names and addresses. Addresses of Incognito tabs are never stored. A site rule stores only the site's host name, even if you create it in an Incognito window.
- **Your last pattern, reload mode and which popup section is open**, so the popup can show them again.
- **Progress of the latest reload run:** internal tab ID numbers, counts and the run's settings, with no addresses or titles. It lets a long run continue if Chrome restarts the extension's background worker. It is held in Chrome's session storage, which is cleared when the browser closes or the extension reloads.

Apart from the run progress, this is kept in Chrome's local extension storage. Stopping a timer deletes its entry. Uninstalling the extension deletes everything.

## Settings and Chrome sync

Your settings (the skip options, delay and default interval) are saved with `chrome.storage.sync`. If Chrome sync is on, Google syncs them between your devices under your Google account. In Firefox, if sync is on for add-ons, Mozilla syncs them through your Mozilla account instead. They contain no addresses or browsing data.

## Optional access

- **Tab addresses** ("tabs" permission): requested when you first use a site feature, to find the tabs that match a site or pattern and to show tab titles in the timer list. Titles are not stored.

You can remove it at any time on the extension's settings page. The extension never asks for access to the content of web pages.

## Backup files

Export creates a file on your computer only when you ask for it. It can contain website addresses, so share it with care.

## Contact

Questions: <https://github.com/Prashanth2Github/hard-reload-all-tabs/issues>
