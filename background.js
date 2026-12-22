// Service worker: the only place that reloads tabs or changes timers.
//
// Chrome stops this worker whenever it is idle, so nothing important is kept in
// memory. Timers live in chrome.storage.local and are driven by chrome.alarms.

import { selectTabs, isOnSite, siteFromUrl, skipReason } from './lib/filters.js';
import { parsePattern } from './lib/patterns.js';
import { createQueue, createSingleRun, reloadTabs, remainingTabs, runResult, sleep } from './lib/runner.js';
import {
  MAX_REBIND_MISSES,
  PRESETS_SEC,
  badgeText,
  findTabForTimer,
  intervalParts,
  pauseTimer,
  remainingMs,
  resumeTimer,
  scheduleNext
} from './lib/schedule.js';
import { parseImport, sanitizeSettings, sanitizeTimerOptions } from './lib/settings.js';
import { TAB_ACCESS } from './lib/config.js';

const ALARM_PREFIX = 'timer:';
const PENDING_TTL_MS = 2 * 60 * 1000;
const RUN_ALARM = 'run';

const msg = (key, ...subs) => chrome.i18n.getMessage(key, subs.map(String));
const queue = createQueue(); // serialises every change to the timer list
const startOnce = createSingleRun(); // covers the gap before a run is saved
const runQueue = createQueue(); // only one reload loop at a time
const hasTabAccess = () => chrome.permissions.contains(TAB_ACCESS);

/** Event handlers have no caller to report to, e.g. when a tab closes mid-action. */
const safely = (handler) => (...args) =>
  Promise.resolve()
    .then(() => handler(...args))
    .catch((error) => console.debug(error));

// ---------------------------------------------------------------- storage

async function getSettings() {
  return sanitizeSettings(await chrome.storage.sync.get(null));
}

async function getTimers() {
  return (await chrome.storage.local.get('timers')).timers ?? {};
}

/** Read, mutate and save the timer map without interleaving with other changes. */
function editTimers(mutate) {
  return queue(async () => {
    const timers = await getTimers();
    const result = await mutate(timers);
    await chrome.storage.local.set({ timers });
    return result;
  });
}

// Tab IDs are only valid within one browser session. storage.session is emptied
// on restart, so a timer stamped with an old ID must find its tab again by URL.
let sessionPromise;
function sessionId() {
  sessionPromise ??= (async () => {
    const stored = (await chrome.storage.session.get('sessionId')).sessionId;
    if (stored) return stored;
    const fresh = crypto.randomUUID();
    await chrome.storage.session.set({ sessionId: fresh });
    return fresh;
  })();
  return sessionPromise;
}

// ---------------------------------------------------------------- alarms

async function syncAlarm(timer) {
  const name = ALARM_PREFIX + timer.id;
  if (timer.paused) await chrome.alarms.clear(name);
  else await chrome.alarms.create(name, { when: timer.nextAt });
}

async function deleteTimer(timers, id) {
  delete timers[id];
  await chrome.alarms.clear(ALARM_PREFIX + id);
}

/** Recreates alarms that Chrome dropped (restart, update) and removes strays. */
function reconcileAlarms() {
  return queue(async () => {
    const timers = await getTimers();
    const alarms = new Map((await chrome.alarms.getAll()).map((a) => [a.name, a]));
    for (const timer of Object.values(timers)) {
      const name = ALARM_PREFIX + timer.id;
      if (!timer.paused && !alarms.has(name)) {
        // Keep the stored time equal to the real alarm, so the countdown is right.
        timer.nextAt = Math.max(timer.nextAt ?? 0, Date.now() + 30_000);
        await chrome.alarms.create(name, { when: timer.nextAt });
        await chrome.storage.local.set({ timers });
      }
      alarms.delete(name);
    }
    for (const name of alarms.keys()) {
      if (name.startsWith(ALARM_PREFIX)) await chrome.alarms.clear(name);
    }
  });
}

// ---------------------------------------------------------------- reloading

const reloadOne = (bypassCache) => (id) => chrome.tabs.reload(id, { bypassCache });

async function activeTabId() {
  const [tab] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return tab?.id;
}

// A manual run can outlast Chrome's 5 minute limit for one event or request, so
// it is saved to storage.session, answered at once, and continued on its own.
// Each step calls an extension API, which keeps the worker from going idle.

const getRun = async () => (await chrome.storage.session.get('run')).run;
const saveRun = (run) => chrome.storage.session.set({ run });

/**
 * Starts one manual run. The saved run also rejects a second start after a restart.
 * @param request {scope, windowId, groupId, site, pattern, bypassCache, tabId}
 */
function runReload(request) {
  return startOnce(async () => {
    const previous = await getRun();
    if (previous && !previous.done) {
      resumeRun();
      return { busy: true };
    }
    const settings = await getSettings();
    const tabs = await chrome.tabs.query({});
    const current = request.tabId ?? (await activeTabId());
    const { ids, skippedTotal } = selectTabs(tabs, request, settings, current);
    await saveRun({
      left: ids,
      total: ids.length,
      reloaded: 0,
      skipped: skippedTotal,
      bypassCache: request.bypassCache !== false,
      delayMs: settings.delayMs,
      tabId: current,
      done: false
    });
    resumeRun(); // deliberately not awaited
    return { started: true, total: ids.length };
  });
}

/** Works through the saved run. Safe to call at any time. */
async function continueRun() {
  const run = await getRun();
  if (!run || run.done) return chrome.alarms.clear(RUN_ALARM);
  // Wakes the worker again if Chrome stops it before the run ends.
  await chrome.alarms.create(RUN_ALARM, { periodInMinutes: 0.5 });

  run.left = remainingTabs(run);
  while (run.left.length) {
    // Without a delay, everything left is started together.
    const batch = run.left.slice(0, run.delayMs ? 1 : run.left.length);
    run.left = run.left.slice(batch.length);
    await saveRun(run); // taken off the list first, so never reloaded twice
    const { reloaded } = await reloadTabs(batch, { reload: reloadOne(run.bypassCache) });
    run.reloaded += reloaded;
    await saveRun(run);
    if (run.left.length) await sleep(run.delayMs);
  }

  const result = runResult(run);
  await saveRun({ ...run, done: true, result, finishedAt: Date.now() });
  await chrome.alarms.clear(RUN_ALARM);
  await flashBadge(result, run.tabId).catch(() => {}); // cosmetic only
}

const resumeRun = safely(() => runQueue(continueRun));

async function reloadSite(tab, bypassCache = true) {
  if (!(await hasTabAccess())) {
    return askForTabAccess({ type: 'reloadSite', tabId: tab.id, bypassCache });
  }
  const site = siteFromUrl((await chrome.tabs.get(tab.id)).url);
  if (!site) return { error: 'errorNoSite' };
  return runReload({ scope: 'all', site, bypassCache, tabId: tab.id });
}

async function reloadWindow(tab, scope) {
  return runReload({
    scope,
    windowId: tab.windowId,
    groupId: tab.groupId,
    tabId: tab.id,
    bypassCache: true
  });
}

// ------------------------------------------------- permission requests
// Shortcuts and menus cannot show our explanation inline, so they open a page
// that does, and the action runs once the user allows access.

async function askForTabAccess(action) {
  await chrome.storage.session.set({ pending: { ...action, at: Date.now() } });
  await chrome.tabs.create({ url: chrome.runtime.getURL('permission.html') });
  return { needsPermission: true };
}

let pendingRun;

/**
 * Runs the stored action exactly once. Both the page that asked for access and
 * permissions.onAdded call this, so concurrent callers share one result.
 */
function runPending() {
  pendingRun ??= performPending().finally(() => setTimeout(() => (pendingRun = null), 1000));
  return pendingRun;
}

async function performPending() {
  const action = await queue(async () => {
    if (!(await hasTabAccess())) return null;
    const { pending } = await chrome.storage.session.get('pending');
    await chrome.storage.session.remove('pending');
    return pending && Date.now() - pending.at < PENDING_TTL_MS ? pending : null;
  });
  if (!action) return { nothing: true };

  try {
    if (action.type === 'reloadSite') {
      return await reloadSite({ id: action.tabId }, action.bypassCache);
    }
    if (action.type === 'reloadPattern') {
      return await runReload({ scope: 'all', pattern: action.pattern, bypassCache: action.bypassCache });
    }
    if (action.type === 'startSiteTimer') {
      return await startTimer('site', action.tabId, action.options);
    }
  } catch {
    return { error: 'errorTabGone' };
  }
  return { nothing: true };
}

// ---------------------------------------------------------------- timers

async function startTimer(type, tabId, rawOptions) {
  const options = sanitizeTimerOptions(rawOptions);
  const tab = await chrome.tabs.get(tabId);
  const session = await sessionId();
  const tabAccess = await hasTabAccess();
  let target;

  if (type === 'site') {
    if (!tabAccess) return askForTabAccess({ type: 'startSiteTimer', tabId, options });
    const site = siteFromUrl(tab.url);
    if (!site) return { error: 'errorNoSite' };
    target = { id: `site:${site}`, type, site };
  } else {
    // URLs of incognito tabs are never written to disk.
    const url = tabAccess && !tab.incognito ? tab.url : null;
    target = { id: `tab:${crypto.randomUUID()}`, type: 'tab', tabId, url, sessionId: session, misses: 0 };
  }

  await editTimers(async (timers) => {
    if (target.type === 'tab') {
      for (const old of Object.values(timers)) {
        if (old.type === 'tab' && old.tabId === tabId && old.sessionId === session) {
          await deleteTimer(timers, old.id);
        }
      }
    }
    const timer = scheduleNext({ ...target, ...options }, Date.now());
    timers[timer.id] = timer;
    await syncAlarm(timer);
  });

  await updateBadges();
  return { ok: true };
}

async function changeTimer(id, action) {
  await editTimers(async (timers) => {
    const timer = timers[id];
    if (!timer) return;
    if (action === 'stop') return deleteTimer(timers, id);
    const change = action === 'pause' ? pauseTimer : resumeTimer;
    timers[id] = change(timer, Date.now());
    await syncAlarm(timers[id]);
  });
  await updateBadges();
}

async function findTabTimer(tabId) {
  const session = await sessionId();
  return Object.values(await getTimers()).find(
    (t) => t.type === 'tab' && t.tabId === tabId && t.sessionId === session
  );
}

async function toggleTimer(tab) {
  const existing = await findTabTimer(tab.id);
  if (existing) return changeTimer(existing.id, 'stop');
  const settings = await getSettings();
  return startTimer('tab', tab.id, {
    intervalSec: settings.defaultIntervalSec,
    skipAudio: settings.skipAudio
  });
}

/**
 * Reattaches tab timers whose IDs went stale. Call inside editTimers.
 * @param countMiss true when an alarm fired, so an absent tab is eventually given up on.
 */
async function rebind(timers, id, countMiss) {
  const session = await sessionId();
  const timer = timers[id];
  if (!timer || timer.type !== 'tab' || timer.sessionId === session) return timer;

  const tabs = (await hasTabAccess()) ? await chrome.tabs.query({}) : [];
  const claimed = new Set(
    Object.values(timers)
      .filter((t) => t.type === 'tab' && t.sessionId === session)
      .map((t) => t.tabId)
  );
  const found = findTabForTimer(timer, tabs, claimed);
  if (found) {
    timers[id] = { ...timer, tabId: found.id, sessionId: session, misses: 0 };
  } else if (countMiss) {
    const misses = (timer.misses ?? 0) + 1;
    timers[id] = { ...timer, misses };
    if (!timer.url || misses >= MAX_REBIND_MISSES) {
      timers[id] = pauseTimer(timers[id], Date.now(), 'lost');
      await syncAlarm(timers[id]);
    }
  }
  return timers[id];
}

const firing = new Set(); // a slow run must not overlap its own next one

async function onTimerAlarm(id) {
  if (firing.has(id)) {
    // The alarm is one-shot, so book the next one before stepping aside.
    await editTimers(async (timers) => {
      if (!timers[id] || timers[id].paused) return;
      timers[id] = scheduleNext(timers[id], Date.now());
      await syncAlarm(timers[id]);
    });
    return;
  }
  firing.add(id);
  try {
    await fireTimer(id);
  } finally {
    firing.delete(id);
  }
}

async function fireTimer(id) {
  // 1. Schedule the next run first, so a failure below never kills the timer.
  const timer = await editTimers(async (timers) => {
    if (!timers[id] || timers[id].paused) return null;
    timers[id] = scheduleNext(timers[id], Date.now());
    await syncAlarm(timers[id]);
    return rebind(timers, id, true);
  });
  if (!timer || timer.paused) return;

  // 2. Tab access may have been removed since a site timer was created.
  if (timer.type === 'site' && !(await hasTabAccess())) {
    await editTimers(async (timers) => {
      if (!timers[id]) return;
      timers[id] = pauseTimer(timers[id], Date.now(), 'permission');
      await syncAlarm(timers[id]);
    });
    return updateBadges();
  }

  const settings = await getSettings();
  const timerSettings = { ...settings, skipAudio: timer.skipAudio };

  if (timer.type === 'tab') {
    if (timer.sessionId !== (await sessionId())) return; // tab not back yet
    let tab;
    try {
      tab = await chrome.tabs.get(timer.tabId);
    } catch {
      await editTimers((timers) => deleteTimer(timers, id)); // closed while we slept
      return updateBadges();
    }
    // The user asked for this exact tab, so "pinned" and "active" do not apply.
    const explicit = { ...timerSettings, skipPinned: false, skipActive: false };
    if (!skipReason(tab, explicit)) {
      await reloadTabs([tab.id], { reload: reloadOne(timer.bypassCache) });
    }
  } else {
    const tabs = await chrome.tabs.query({});
    const { ids } = selectTabs(tabs, { scope: 'all', site: timer.site }, timerSettings, await activeTabId());
    await reloadTabs(ids, { reload: reloadOne(timer.bypassCache), delayMs: settings.delayMs });
  }
  await updateBadges();
}

// ---------------------------------------------------------------- badge
// The countdown is display only. A short setTimeout redraws it while a timed tab
// is visible; the reloads themselves are always driven by chrome.alarms.

let badgeTimeout;
let flashTimeout;

async function updateBadges() {
  clearTimeout(badgeTimeout);
  const timers = Object.values(await getTimers());
  const session = await sessionId();
  const activeTabs = await chrome.tabs.query({ active: true });
  const now = Date.now();
  let nextRedraw = Infinity;

  await Promise.all(
    activeTabs.map(async (tab) => {
      const mine = timers.filter((t) =>
        t.type === 'tab'
          ? t.tabId === tab.id && t.sessionId === session
          : isOnSite(tab.url, t.site)
      );
      const running = mine.filter((t) => !t.paused);
      let text = mine.length ? 'II' : '';
      if (running.length) {
        const ms = Math.min(...running.map((t) => remainingMs(t, now)));
        text = badgeText(ms);
        // Redraw each second near the end, otherwise every 20 s.
        nextRedraw = Math.min(nextRedraw, ms <= 61_000 ? 1000 : Math.min(20_000, ms - 60_000));
      }
      try {
        if (text) await chrome.action.setBadgeBackgroundColor({ tabId: tab.id, color: '#0b57d0' });
        // No text removes the tab's own value, letting a result count show through.
        await chrome.action.setBadgeText(text ? { tabId: tab.id, text } : { tabId: tab.id });
      } catch {
        // The tab closed while we were drawing.
      }
    })
  );
  clearTimeout(badgeTimeout);
  if (nextRedraw !== Infinity) badgeTimeout = setTimeout(safely(updateBadges), nextRedraw);
}

/**
 * Briefly shows the reload count, for runs started while the popup is closed.
 * It is set for all tabs: a per-tab badge is erased when that tab reloads.
 */
async function flashBadge(result, tabId) {
  clearTimeout(flashTimeout);
  await chrome.action.setBadgeBackgroundColor({ color: '#146c2e' });
  await chrome.action.setBadgeText({ text: String(result.reloaded) });
  await chrome.action.setTitle({ title: msg('resultSummary', result.reloaded, result.skipped) });
  if (tabId !== undefined) await chrome.action.setBadgeText({ tabId }).catch(() => {});
  flashTimeout = setTimeout(async () => {
    await chrome.action.setBadgeText({ text: '' });
    await chrome.action.setTitle({ title: msg('extName') });
    await updateBadges();
  }, 4000);
}

// ---------------------------------------------------------------- menus

function intervalTitle(seconds) {
  const { value, unit } = intervalParts(seconds);
  return msg(unit === 'h' ? 'unitHours' : unit === 'min' ? 'unitMinutes' : 'unitSeconds', value);
}

async function buildMenus() {
  await chrome.contextMenus.removeAll();
  const contexts = ['page', 'action']; // Chrome allows six top-level toolbar items
  const add = (id, title, extra = {}) => chrome.contextMenus.create({ id, title, contexts, ...extra });

  add('reload-window', msg('menuReloadWindow'));
  add('reload-all', msg('menuReloadAll'));
  add('reload-group', msg('menuReloadGroup'));
  add('reload-site', msg('menuReloadSite'));
  add('auto', msg('menuAutoReload'));
  for (const seconds of PRESETS_SEC) {
    add(`auto-${seconds}`, msg('menuEvery', intervalTitle(seconds)), { parentId: 'auto' });
  }
  add('auto-off', msg('menuStop'), { parentId: 'auto' });
}

async function onMenu(info, tab) {
  if (!tab || tab.id === undefined || tab.id === -1) return;
  const id = String(info.menuItemId);
  if (id === 'reload-window') return reloadWindow(tab, 'window');
  if (id === 'reload-all') return reloadWindow(tab, 'all');
  if (id === 'reload-group') return reloadWindow(tab, 'group');
  if (id === 'reload-site') return reloadSite(tab);
  if (id === 'auto-off') {
    const timer = await findTabTimer(tab.id);
    return timer && changeTimer(timer.id, 'stop');
  }
  if (id.startsWith('auto-')) {
    const settings = await getSettings();
    return startTimer('tab', tab.id, {
      intervalSec: Number(id.slice(5)),
      skipAudio: settings.skipAudio
    });
  }
}

// ---------------------------------------------------------------- import

async function importData(text) {
  const { settings, timers: imported } = parseImport(text);
  await chrome.storage.sync.set(settings);
  const tabAccess = await hasTabAccess();

  await editTimers(async (timers) => {
    for (const id of Object.keys(timers)) await deleteTimer(timers, id);
    for (const item of imported) {
      const id = item.type === 'site' ? `site:${item.site}` : `tab:${crypto.randomUUID()}`;
      let timer = scheduleNext(
        { ...item, id, ...(item.type === 'tab' && { tabId: null, sessionId: null, misses: 0 }) },
        Date.now()
      );
      if (!tabAccess) {
        timer = pauseTimer(timer, Date.now(), 'permission');
      } else if (item.paused) {
        timer = pauseTimer(timer, Date.now());
      }
      timers[id] = timer;
      await syncAlarm(timer);
    }
  });
  await updateBadges();
  return { ok: true, timers: imported.length, needsTabAccess: imported.length > 0 && !tabAccess };
}

// ---------------------------------------------------------------- messages

const handlers = {
  reload: (m) => runReload(m.request),
  reloadSite: async (m) => reloadSite(await chrome.tabs.get(m.tabId), m.bypassCache),
  reloadPattern: (m) =>
    parsePattern(m.pattern)
      ? runReload({ scope: 'all', pattern: m.pattern, bypassCache: m.bypassCache })
      : { error: 'errorBadPattern' },
  startTimer: (m) => startTimer(m.timerType, m.tabId, m.options),
  changeTimer: async (m) => {
    await changeTimer(m.id, m.action);
    return { ok: true };
  },
  getState: async () => {
    await editTimers(async (timers) => {
      for (const id of Object.keys(timers)) await rebind(timers, id, false);
    });
    await updateBadges();
    return {
      timers: Object.values(await getTimers()),
      sessionId: await sessionId()
    };
  },
  runPending: () => runPending(),
  importData: (m) => importData(m.text)
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  // Only our own pages may give orders.
  if (sender.id !== chrome.runtime.id || !sender.url?.startsWith(chrome.runtime.getURL(''))) return false;
  const handler = handlers[message?.type];
  if (!handler) return false;
  Promise.resolve(handler(message)).then(sendResponse, () => sendResponse({ error: 'errorGeneric' }));
  return true; // keep the channel open for the async reply
});

// ---------------------------------------------------------------- events
// All listeners are registered synchronously so Chrome can wake the worker.

chrome.runtime.onInstalled.addListener(
  safely(async () => {
    await buildMenus();
    await reconcileAlarms();
  })
);
chrome.runtime.onStartup.addListener(
  safely(async () => {
    await reconcileAlarms();
    await updateBadges();
  })
);

chrome.alarms.onAlarm.addListener(
  safely((alarm) => {
    if (alarm.name === RUN_ALARM) resumeRun();
    else if (alarm.name.startsWith(ALARM_PREFIX)) return onTimerAlarm(alarm.name.slice(ALARM_PREFIX.length));
  })
);

chrome.contextMenus.onClicked.addListener(safely(onMenu));

chrome.commands.onCommand.addListener(
  safely(async (command, tab) => {
    tab ??= (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0];
    if (!tab) return;
    if (command === 'reload-window') return reloadWindow(tab, 'window');
    if (command === 'reload-site') return reloadSite(tab);
    if (command === 'toggle-timer') return toggleTimer(tab);
  })
);

chrome.tabs.onRemoved.addListener(safely(async (tabId, removeInfo) => {
  const timer = await findTabTimer(tabId);
  if (!timer) return updateBadges();
  // A closing window may mean Chrome is quitting. Wait a moment: if it is, the
  // worker dies first, or no window is left, and the timer is kept so it can
  // find its tab again after the session is restored.
  if (removeInfo.isWindowClosing) {
    await sleep(2000);
    if ((await chrome.windows.getAll()).length === 0) return;
  }
  await editTimers((timers) => deleteTimer(timers, timer.id));
  await updateBadges();
}));

chrome.tabs.onReplaced.addListener(safely(async (addedTabId, removedTabId) => {
  const timer = await findTabTimer(removedTabId);
  if (!timer) return;
  await editTimers((timers) => {
    if (timers[timer.id]) timers[timer.id].tabId = addedTabId;
  });
  await updateBadges();
}));

chrome.tabs.onUpdated.addListener(safely(async (tabId, changeInfo, tab) => {
  if (!changeInfo.url && changeInfo.status !== 'complete') return;
  const timers = Object.values(await getTimers());
  if (!timers.length) return;

  const own = await findTabTimer(tabId);
  if (own && changeInfo.url && !tab.incognito && (await hasTabAccess())) {
    await editTimers((map) => {
      if (map[own.id]) map[own.id].url = changeInfo.url;
    });
  }
  if (changeInfo.status === 'complete') await updateBadges();
}));

chrome.tabs.onActivated.addListener(safely(updateBadges));

chrome.permissions.onAdded.addListener(safely(async () => {
  if (await hasTabAccess()) {
    // Remember URLs for existing tab timers so they can survive a restart.
    const session = await sessionId();
    await editTimers(async (timers) => {
      for (const timer of Object.values(timers)) {
        if (timer.type !== 'tab' || timer.url || timer.sessionId !== session) continue;
        try {
          const tab = await chrome.tabs.get(timer.tabId);
          if (!tab.incognito) timer.url = tab.url;
        } catch {
          // Closed in the meantime; onRemoved takes care of it.
        }
      }
    });
    await runPending();
  }
}));

chrome.permissions.onRemoved.addListener(safely(async () => {
  const tabAccess = await hasTabAccess();
  await editTimers(async (timers) => {
    for (const [id, timer] of Object.entries(timers)) {
      if (!tabAccess && timer.url) delete timer.url; // forget stored addresses
      if (!tabAccess && timer.type === 'site') {
        timers[id] = pauseTimer(timer, Date.now(), 'permission');
        await syncAlarm(timers[id]);
      }
    }
  });
  await updateBadges();
}));

// Runs each time the worker starts.
resumeRun(); // picks up an interrupted reload run
safely(async () => {
  await reconcileAlarms();
  await updateBadges();
})();
