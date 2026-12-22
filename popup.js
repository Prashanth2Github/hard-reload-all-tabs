import { intervalLabel, localize, resultText, t } from './lib/i18n.js';
import { siteFromUrl, tabsInScope } from './lib/filters.js';
import { parsePattern } from './lib/patterns.js';
import { PRESETS_SEC, clampInterval, formatCountdown, remainingMs } from './lib/schedule.js';
import { sanitizeSettings } from './lib/settings.js';
import { FEEDBACK_URL, TAB_ACCESS } from './lib/config.js';

const $ = (id) => document.getElementById(id);
const send = (message) => chrome.runtime.sendMessage(message);

let currentTab;
let allTabs = [];
let tabAccess = false;
let state = { timers: [], sessionId: null, running: false };
let settings;

const bypassCache = () => document.querySelector('input[name="mode"]:checked').value === 'hard';

// ---------------------------------------------------------------- status

function showStatus(text, isError = false) {
  $('status').textContent = text;
  $('status').classList.toggle('error', isError);
}

function showResponse(response) {
  if (!response || response.needsPermission || response.nothing) return;
  if (response.started) chrome.storage.session.get('run').then(({ run }) => showRun(run));
  else if (response.busy) showStatus(t('busy'));
  else if (response.error) showStatus(t(response.error), true);
}

function setBusy(busy) {
  for (const button of document.querySelectorAll('[data-scope], #siteButton, #patternButton')) {
    button.toggleAttribute('data-busy', busy);
  }
  updateButtons();
}

/** Progress or result of the current run, as saved by the background. */
function showRun(run) {
  if (!run) return;
  setBusy(!run.done);
  if (run.done) showStatus(resultText(run.result));
  else showStatus(t('runProgress', run.total - run.left.length, run.total));
}

chrome.storage.session.onChanged.addListener((changes) => {
  if (changes.run) showRun(changes.run.newValue);
});

/** Asks for a reload run; progress then arrives through storage. */
async function reload(message) {
  showStatus(t('working'));
  showResponse(await send(message));
}

// ---------------------------------------------------------------- permissions

let permissionRequest = null;

/** Explains why access is needed before Chrome shows its own prompt. */
function explainPermission(onGranted) {
  permissionRequest = { onGranted, opener: document.activeElement };
  showPermissionPanel(true);
  $('permAllow').focus();
}

/** The panel takes the place of the sections, so the popup stays short. */
function showPermissionPanel(show) {
  $('permission').hidden = !show;
  document.querySelector('main').hidden = show;
  if (!show) permissionRequest.opener?.focus();
}

$('permAllow').addEventListener('click', () => {
  const { onGranted } = permissionRequest;
  // Chrome only accepts the request while the click is being handled, so
  // nothing may be awaited before it. The popup can close behind the prompt;
  // the stored action lets the background finish the job in that case.
  if (permissionRequest.action) {
    chrome.storage.session.set({ pending: { ...permissionRequest.action, at: Date.now() } });
  }
  chrome.permissions.request(TAB_ACCESS).then(async (granted) => {
    showPermissionPanel(false);
    if (granted) await onGranted();
    else {
      chrome.storage.session.remove('pending');
      showStatus(t('permDenied'), true);
    }
  });
});

$('permCancel').addEventListener('click', () => {
  showPermissionPanel(false);
});

/** Runs a site feature, asking for the "tabs" permission the first time. */
function withTabAccess(action, run) {
  if (tabAccess) return run();
  explainPermission(async () => {
    await loadTabs();
    const response = await send({ type: 'runPending' });
    showResponse(response);
    if (response?.ok) document.querySelector('details').open = false; // show the new timer
    await refresh();
  });
  permissionRequest.action = action;
}

// ---------------------------------------------------------------- sections

const toggles = [...document.querySelectorAll('button.toggle')];

/** Opens one section and closes the others. An empty id closes all. */
function openSection(id) {
  for (const button of toggles) {
    const body = button.getAttribute('aria-controls');
    button.setAttribute('aria-expanded', String(body === id));
    $(body).hidden = body !== id;
  }
}

for (const button of toggles) {
  button.addEventListener('click', () => {
    const expanded = button.getAttribute('aria-expanded') === 'true';
    const id = expanded ? '' : button.getAttribute('aria-controls');
    openSection(id);
    chrome.storage.local.set({ openSection: id });
  });
}

// ---------------------------------------------------------------- tabs

async function loadTabs() {
  tabAccess = await chrome.permissions.contains(TAB_ACCESS);
  allTabs = await chrome.tabs.query({});
  [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const site = tabAccess ? siteFromUrl(currentTab?.url) : null;

  if (site) {
    const count = tabsInScope(allTabs, { site }).length;
    $('siteButton').textContent = t('siteButtonNamed', site);
    $('siteHint').textContent = t('siteMatches', count);
  } else {
    $('siteHint').textContent = tabAccess ? t('errorNoSite') : t('siteNeedsAccess');
  }
  $('siteButton').dataset.unavailable = tabAccess && !site ? '1' : '';
  $('timerSite').dataset.unavailable = tabAccess && !site ? '1' : '';
  updatePreview();
  updateButtons();
}

function updateButtons() {
  const noGroup = !currentTab || currentTab.groupId === undefined || currentTab.groupId === -1;
  $('groupHint').hidden = !noGroup;
  for (const button of document.querySelectorAll('button[data-scope], #siteButton, #timerSite, #patternButton')) {
    let disabled = button.hasAttribute('data-busy') || button.dataset.unavailable === '1';
    if (button.id === 'groupButton') disabled ||= noGroup;
    if (button.id === 'patternButton') disabled ||= !parsePattern($('pattern').value);
    button.disabled = disabled;
  }
}

function updatePreview() {
  const pattern = $('pattern').value.trim();
  let text = '';
  if (pattern) {
    if (!parsePattern(pattern)) text = t('errorBadPattern');
    else if (!tabAccess) text = t('previewNeedsAccess');
    else text = t('patternMatches', tabsInScope(allTabs, { pattern }).length);
  }
  $('patternPreview').textContent = text;
}

// ---------------------------------------------------------------- timers

function selectedInterval() {
  const value = $('interval').value;
  if (value !== 'custom') return Number(value);
  return Math.round(Number($('customValue').value) * Number($('customUnit').value));
}

function timerOptions() {
  return {
    intervalSec: selectedInterval(),
    jitterSec: Number($('optJitter').value) || 0,
    skipAudio: $('optAudio').checked,
    bypassCache: bypassCache()
  };
}

/** Refuses intervals the alarm system cannot honour, instead of silently changing them. */
function intervalIsValid() {
  const seconds = selectedInterval();
  if (seconds === clampInterval(seconds)) return true;
  showStatus(t('errorInterval'), true);
  $('customValue').focus();
  return false;
}

function buildIntervalList() {
  const values = [...PRESETS_SEC];
  if (!values.includes(settings.defaultIntervalSec)) values.push(settings.defaultIntervalSec);
  values.sort((a, b) => a - b);
  for (const seconds of values) $('interval').add(new Option(intervalLabel(seconds), seconds));
  $('interval').add(new Option(t('optionCustom'), 'custom'));
  $('interval').value = String(settings.defaultIntervalSec);
}

function timerName(timer) {
  if (timer.type === 'site') return { text: t('timerSiteName', timer.site), tab: null };
  if (timer.sessionId === state.sessionId) {
    const tab = allTabs.find((x) => x.id === timer.tabId);
    if (tab) {
      const here = tab.id === currentTab?.id;
      return { text: here ? t('timerCurrentTab') : tab.title || t('timerOtherTab'), tab: here ? null : tab };
    }
  }
  return { text: timer.url || t('timerOtherTab'), tab: null };
}

function timerStatus(timer) {
  if (!timer.paused) return formatCountdown(remainingMs(timer, Date.now()));
  const reasons = {
    lost: 'pausedLost',
    permission: 'pausedPermission'
  };
  return t(reasons[timer.pauseReason] ?? 'paused');
}

function actionButton(label, name, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = t(label);
  button.setAttribute('aria-label', `${t(label)}: ${name}`);
  button.dataset.action = label;
  button.addEventListener('click', onClick);
  return button;
}

function renderTimers() {
  const list = $('timers');
  // Keep keyboard focus on the same control across redraws.
  const focused = list.contains(document.activeElement) ? document.activeElement : null;
  const focusKey = focused && [focused.closest('li').dataset.id, focused.dataset.action];
  list.replaceChildren();

  for (const timer of state.timers) {
    const { text, tab } = timerName(timer);
    const item = document.createElement('li');
    item.dataset.id = timer.id;

    const name = document.createElement(tab ? 'button' : 'span');
    name.className = 'timer-name';
    name.textContent = text;
    name.title = text;
    if (tab) {
      name.type = 'button';
      name.dataset.action = 'focus';
      name.addEventListener('click', async () => {
        await chrome.windows.update(tab.windowId, { focused: true });
        await chrome.tabs.update(tab.id, { active: true });
      });
    }

    const time = document.createElement('span');
    time.className = 'timer-time';
    time.textContent = timerStatus(timer);

    const meta = document.createElement('span');
    meta.className = 'timer-meta';
    meta.textContent = t('menuEvery', intervalLabel(timer.intervalSec));

    const actions = document.createElement('span');
    actions.className = 'timer-actions';
    const change = (action) => async () => {
      await send({ type: 'changeTimer', id: timer.id, action });
      await refresh();
    };
    if (!timer.paused) {
      actions.append(actionButton('pause', text, change('pause')));
    } else if (!(timer.pauseReason === 'lost' && !timer.url)) {
      actions.append(
        actionButton('resume', text, () => {
          const needsTabs = timer.type === 'site' || timer.url;
          if (timer.pauseReason === 'permission' && needsTabs) explainPermission(change('resume'));
          else change('resume')();
        })
      );
    }
    actions.append(actionButton('stop', text, change('stop')));

    item.append(name, time, meta, actions);
    list.append(item);
  }

  $('noTimers').hidden = state.timers.length > 0;
  if (focusKey) {
    list.querySelector(`li[data-id="${CSS.escape(focusKey[0])}"] [data-action="${focusKey[1]}"]`)?.focus();
  }
}

async function refresh() {
  state = await send({ type: 'getState' });
  renderTimers();
}

/** Redraws only the countdowns; refetches once a timer comes due. */
let lastRefetch = 0;
function tick() {
  const now = Date.now();
  let due = false;
  for (const timer of state.timers) {
    const cell = $('timers').querySelector(`li[data-id="${CSS.escape(timer.id)}"] .timer-time`);
    if (cell) cell.textContent = timerStatus(timer);
    if (!timer.paused && timer.nextAt <= now) due = true;
  }
  if (due && now - lastRefetch > 2000) {
    lastRefetch = now;
    refresh();
  }
}

async function startTimer(timerType) {
  if (!intervalIsValid()) return;
  const options = timerOptions();
  const message = { type: 'startTimer', timerType, tabId: currentTab.id, options };
  const run = async () => {
    const response = await send(message);
    showResponse(response); // an error must not be replaced by the success text
    if (response?.ok) {
      showStatus(t('timerStarted', intervalLabel(options.intervalSec)));
      document.querySelector('details').open = false; // make room for the list
    }
    await refresh();
  };
  if (timerType === 'site') {
    withTabAccess({ type: 'startSiteTimer', tabId: currentTab.id, options }, run);
  } else {
    await run();
  }
}

// ---------------------------------------------------------------- wiring

for (const button of document.querySelectorAll('button[data-scope]')) {
  button.addEventListener('click', () =>
    reload({
      type: 'reload',
      request: {
        scope: button.dataset.scope,
        windowId: currentTab.windowId,
        groupId: currentTab.groupId,
        tabId: currentTab.id,
        bypassCache: bypassCache()
      }
    })
  );
}

$('siteButton').addEventListener('click', () => {
  const action = { type: 'reloadSite', tabId: currentTab.id, bypassCache: bypassCache() };
  withTabAccess(action, () => reload({ ...action }));
});

$('patternForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const pattern = $('pattern').value.trim();
  if (!parsePattern(pattern)) return;
  chrome.storage.local.set({ pattern });
  const action = { type: 'reloadPattern', pattern, bypassCache: bypassCache() };
  withTabAccess(action, () => reload({ ...action }));
});

$('pattern').addEventListener('input', () => {
  updatePreview();
  updateButtons();
  chrome.storage.local.set({ pattern: $('pattern').value });
});

for (const radio of document.querySelectorAll('input[name="mode"]')) {
  radio.addEventListener('change', () => chrome.storage.local.set({ mode: radio.value }));
}

$('interval').addEventListener('change', () => {
  $('custom').hidden = $('interval').value !== 'custom';
});

$('timerTab').addEventListener('click', () => startTimer('tab'));
$('timerSite').addEventListener('click', () => startTimer('site'));
$('openOptions').addEventListener('click', () => chrome.runtime.openOptionsPage());
$('shortcuts').addEventListener('click', () => chrome.tabs.create({ url: 'chrome://extensions/shortcuts' }));

// ---------------------------------------------------------------- start

localize();
document.title = t('extName');
$('feedback').href = FEEDBACK_URL;

settings = sanitizeSettings(await chrome.storage.sync.get(null));
buildIntervalList();
$('optAudio').checked = settings.skipAudio;

const saved = await chrome.storage.local.get(['mode', 'pattern', 'openSection']);
if (typeof saved.openSection === 'string') openSection(saved.openSection);
if (saved.mode === 'normal') document.querySelector('input[value="normal"]').checked = true;
$('pattern').value = saved.pattern ?? '';

await loadTabs();
await refresh();
const { run } = await chrome.storage.session.get('run');
// A run in progress, or one that finished in the last minute.
if (run && (!run.done || Date.now() - run.finishedAt < 60_000)) showRun(run);
setInterval(tick, 500); // countdown display only
