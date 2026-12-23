# Manual test checklist

Load the extension unpacked (see README; run `npm run dev` first). The lists below are for Chrome and Edge; Firefox has its own section at the end. Keep the service worker console open and check it shows no errors. A quick way to see a hard reload: DevTools > Network on a tab, and look for the `Cache-Control: no-cache` request header.

## Reload all
- [ ] 1 tab: "Reload this window" reloads it and reports "1 reloaded, 0 skipped".
- [ ] 20 tabs: all reload once. Set delay to 500 ms and confirm they reload one after another.
- [ ] While that runs, press the button again (and Alt+Shift+R): no second run.
- [ ] With 20 tabs and a 1000 ms delay, the popup shows "Reloading N of 20…". Close and reopen it: progress continues and the reload buttons stay disabled.
- [ ] With 160 tabs and a 2000 ms delay, close the popup and wait about 6 minutes: every tab reloads once and the count appears on the icon.
- [ ] With the popup closed, Alt+Shift+R shows the reload count on the toolbar icon for a few seconds, and hovering shows "N reloaded, M skipped".
- [ ] 3 windows: "This window" touches only one; "All windows" touches all three.
- [ ] Tab group: only the group reloads. Outside a group the button is disabled with a note.
- [ ] Hard and Normal modes both work; the choice is remembered.

## Skips and difficult tabs
- [ ] Pinned tab: reloads by default, skipped with "Skip pinned".
- [ ] Tab playing audio: skipped by default, reloads when the setting is off.
- [ ] Discarded tab (`chrome://discards` > Urgent Discard): skipped by default.
- [ ] "Skip the active tab" leaves the current tab alone.
- [ ] `chrome://extensions`, Chrome Web Store, a PDF, and a crashed tab (`chrome://crash`): the run finishes and the counts add up.

## Site and pattern
- [ ] First use shows the explanation, then Chrome's prompt. "Not now" and Deny change nothing.
- [ ] After allowing, the action you asked for runs, once.
- [ ] Mixed domains (github.com, gist.github.com, example.com): only the site and its subdomains reload.
- [ ] `http` and `https` tabs, and different ports of `localhost`, count as one site. An IP address site matches only that address. On a `file://` or `chrome://` tab, "This site" is disabled.
- [ ] Pattern `*.example.com/*`: the preview count updates as you type and matches the reload count.
- [ ] Alt+Shift+S and the menu item without access open the permission page, and the action runs after Allow.

## Timers
- [ ] 30 s tab timer: badge counts down, tab reloads about every 30 s with the popup closed.
- [ ] 5 min timer: still fires after the service worker has gone idle.
- [ ] Custom interval under 30 s is refused with an explanation.
- [ ] Site timer reloads all tabs of that site.
- [ ] Pause, Resume, Stop. Closing a timed tab removes its entry.
- [ ] Right-click page and toolbar icon: start and stop a timer. Alt+Shift+A toggles.
- [ ] Audio tab with a timer is skipped while playing. Jitter of 10 s varies the countdown.

## Restart, permissions, shortcuts, backup
- [ ] Set "Continue where you left off", start a tab timer (with tab access) and a site timer, quit Chrome fully, reopen: both remain. Open the restored tab and confirm it reloads.
- [ ] With two or more windows and timers in each, quit Chrome from the menu (Exit) and reopen: all timers are still listed.
- [ ] Same without tab access: the tab timer shows "Paused: tab not found"; no other tab reloads.
- [ ] Remove tab access in Settings: site timers pause as "access removed"; site buttons ask again.
- [ ] Change a shortcut at `chrome://extensions/shortcuts`; the new one works.
- [ ] Export, stop all timers, import: settings and timers return. A random JSON file is refused.

## Accordion popup
- [ ] The permission explanation replaces the sections; "Not now" brings them back with focus on the button you used.
- [ ] First open: only "Reload all" is expanded and nothing scrolls.
- [ ] Opening a section closes the other two. Pressing the open section's header closes it.
- [ ] Open "This site" or "Auto-reload", close the popup, reopen: the same section is open.
- [ ] No section makes the popup scroll, also "Auto-reload" with 5 or more timers (the timer list scrolls inside).
- [ ] In "Auto-reload", opening "Timer options" hides the timer list until you close it or start a timer.
- [ ] Tab to a section header, press Enter and Space: it toggles. A screen reader says "expanded" or "collapsed".

## Look and access
- [ ] Light and dark mode. Tab through the popup: focus is always visible, Space/Enter work.
- [ ] Screen reader reads labels and the result message.
- [ ] Icons are clear in the toolbar and on `chrome://extensions`.

## Firefox

Load the Firefox zip as a temporary add-on (see README), pin the button, and keep **Inspect** open to watch for errors. Run the lists above too, reading "Chrome" as "Firefox" and Alt+Shift+S as Alt+Shift+W.

- [ ] With a real keyboard: Alt+Shift+R, Alt+Shift+W and Alt+Shift+A work, with a web page focused and with the address bar focused.
- [ ] "Reload this site": explanation, Firefox's prompt, Allow, only that site reloads. Repeat and deny: nothing changes.
- [ ] 1 min tab timer: the badge counts down, the tab reloads, and Stop clears the badge.
- [ ] Start a 5 min timer, switch to another tab and wait: it still reloads.
- [ ] The popup link reads "about:addons" and opens Manage Extension Shortcuts.
- [ ] Right-click a web page: the menu items are there and work.
- [ ] Every popup section fits without scrolling. Also open the popup from the extensions (puzzle-piece) menu, unpinned.
- [ ] Sleeping (unloaded) tab: skipped by default (`about:unloads` unloads one).
- [ ] Tab playing audio is skipped. A PDF, `about:addons` and `about:config` open: the run finishes and the counts add up.
- [ ] Private window, with "Run in Private Windows" on: its tabs reload.
- [ ] Restart (needs a signed build, because temporary add-ons are removed on exit): timers return after reopening, as in the restart list above.
- [ ] Settings dark mode, and a screen reader on the popup.
