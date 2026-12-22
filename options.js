import { localize, t } from './lib/i18n.js';
import { buildExport, sanitizeSettings } from './lib/settings.js';
import { FEEDBACK_URL, TAB_ACCESS } from './lib/config.js';

const $ = (id) => document.getElementById(id);
const CHECKBOXES = ['skipPinned', 'skipAudio', 'skipDiscarded', 'skipActive'];
const NUMBERS = ['delayMs', 'defaultIntervalSec'];
const MAX_FILE_BYTES = 1_000_000;

function showStatus(text, isError = false) {
  $('status').textContent = text;
  $('status').classList.toggle('error', isError);
}

async function loadSettings() {
  const settings = sanitizeSettings(await chrome.storage.sync.get(null));
  for (const id of CHECKBOXES) $(id).checked = settings[id];
  for (const id of NUMBERS) $(id).value = settings[id];
}

async function saveSettings() {
  const raw = {};
  for (const id of CHECKBOXES) raw[id] = $(id).checked;
  for (const id of NUMBERS) if ($(id).value !== '') raw[id] = Number($(id).value);
  await chrome.storage.sync.set(sanitizeSettings(raw));
  await loadSettings(); // show the value actually stored if it was out of range
  showStatus(t('saved'));
}

for (const id of [...CHECKBOXES, ...NUMBERS]) $(id).addEventListener('change', saveSettings);

// ---------------------------------------------------------------- backup

$('export').addEventListener('click', async () => {
  const settings = await chrome.storage.sync.get(null);
  const { timers = {} } = await chrome.storage.local.get('timers');
  const { data, omitted } = buildExport(settings, Object.values(timers), Date.now());

  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  link.download = 'hard-reload-all-tabs-backup.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  showStatus(omitted ? t('exportedPartial', omitted) : t('exported'));
});

$('import').addEventListener('click', () => $('file').click());

$('file').addEventListener('change', async () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (!file) return;
  if (file.size > MAX_FILE_BYTES) return showStatus(t('importInvalid'), true);
  if (!confirm(t('importConfirm'))) return;

  const response = await chrome.runtime.sendMessage({ type: 'importData', text: await file.text() });
  if (!response?.ok) return showStatus(t('importInvalid'), true);
  await loadSettings();
  showStatus(t(response.needsTabAccess ? 'importedNeedsAccess' : 'imported', response.timers));
});

// ---------------------------------------------------------------- permissions

async function showPermissions() {
  const granted = await chrome.permissions.contains(TAB_ACCESS);
  $('tabsState').textContent = `${t('permTabsName')}: ${t(granted ? 'granted' : 'notGranted')}`;
  $('tabsToggle').textContent = t(granted ? 'removeAccess' : 'permAllow');
  $('tabsToggle').dataset.granted = granted ? '1' : '';
}

$('tabsToggle').addEventListener('click', () => {
  const change = $('tabsToggle').dataset.granted
    ? chrome.permissions.remove(TAB_ACCESS)
    : chrome.permissions.request(TAB_ACCESS);
  change.then(showPermissions);
});

chrome.permissions.onAdded.addListener(showPermissions);
chrome.permissions.onRemoved.addListener(showPermissions);

localize();
document.title = t('optionsTitle');
$('feedback').href = FEEDBACK_URL;
loadSettings();
showPermissions();
