// The Firefox compatibility file and the two packages built from one source tree.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { packageFiles } from '../scripts/package.js';

let loads = 0;
/** Runs firefox-compat.js against a fake browser and, optionally, a fake popup. */
async function load({ action, commands = {}, document }) {
  globalThis.chrome = { action, commands };
  globalThis.document = document;
  await import(`../firefox-compat.js?${++loads}`);
  return globalThis.chrome;
}

/** Behaves like Firefox: "text" must be present. */
function strictAction(calls) {
  return {
    setBadgeText(details) {
      if (!('text' in details)) throw new Error('Property "text" is required');
      calls.push(details);
      return Promise.resolve();
    }
  };
}

test('a badge removal without text is retried with null', async () => {
  const calls = [];
  const { action } = await load({ action: strictAction(calls) });
  await action.setBadgeText({ tabId: 7 });
  await action.setBadgeText({ tabId: 7, text: '30s' });
  assert.deepEqual(calls, [{ tabId: 7, text: null }, { tabId: 7, text: '30s' }]);
});

test('other badge errors still reach the caller', async () => {
  const { action } = await load({
    action: { setBadgeText: () => Promise.reject(new Error('Invalid tab ID')) }
  });
  await assert.rejects(action.setBadgeText({ tabId: 7, text: '1' }), /Invalid tab ID/);
  await assert.rejects(action.setBadgeText({ tabId: 7 }), /Invalid tab ID/);
});

function fakePopup() {
  const button = { textContent: 'chrome://extensions/shortcuts' };
  const listeners = [];
  return {
    button,
    listeners,
    getElementById: (id) => (id === 'shortcuts' ? button : null),
    addEventListener: (type, listener, capture) => listeners.push({ type, listener, capture })
  };
}

test('the shortcuts button uses openShortcutSettings where it exists', async () => {
  const document = fakePopup();
  let opened = 0;
  await load({ action: strictAction([]), commands: { openShortcutSettings: () => opened++ }, document });
  assert.equal(document.button.textContent, 'about:addons');

  const [{ type, listener, capture }] = document.listeners;
  assert.deepEqual([type, capture], ['click', true]);
  let stopped = 0;
  listener({ target: {}, stopPropagation: () => stopped++ });
  listener({ target: document.button, stopPropagation: () => stopped++ });
  assert.deepEqual([opened, stopped], [1, 1]);
});

test('without openShortcutSettings the popup is left alone', async () => {
  const document = fakePopup();
  await load({ action: strictAction([]), document });
  assert.equal(document.button.textContent, 'chrome://extensions/shortcuts');
  assert.equal(document.listeners.length, 0);
});

test('only the Firefox package carries the compatibility file', () => {
  const chromeFiles = packageFiles('chrome');
  const firefoxFiles = packageFiles('firefox');
  const names = (files) => files.map((f) => f.name);
  assert.deepEqual(names(firefoxFiles), [...names(chromeFiles), 'firefox-compat.js']);

  const read = (files, name) => files.find((f) => f.name === name).data.toString('utf8');
  assert.equal(read(chromeFiles, 'popup.html'), readFileSync(new URL('../popup.html', import.meta.url), 'utf8'));
  assert.match(read(firefoxFiles, 'popup.html'), /src="firefox-compat\.js"><\/script>\s+<script type="module" src="popup\.js">/);

  // Everything else is the same code in both.
  for (const name of names(chromeFiles).filter((n) => n !== 'manifest.json' && n !== 'popup.html')) {
    assert.equal(read(firefoxFiles, name), read(chromeFiles, name), name);
  }
});

test('the two manifests differ only where Firefox needs it', () => {
  const load = (name) => JSON.parse(readFileSync(new URL(`../${name}`, import.meta.url), 'utf8'));
  const { minimum_chrome_version, background: chromeBackground, ...chromeRest } = load('manifest.chrome.json');
  const { browser_specific_settings, background: firefoxBackground, ...firefoxRest } = load('manifest.firefox.json');
  // Alt+Shift+S opens Firefox's History menu, so that one default differs.
  assert.equal(firefoxRest.commands['reload-site'].suggested_key.default, 'Alt+Shift+W');
  firefoxRest.commands['reload-site'].suggested_key = chromeRest.commands['reload-site'].suggested_key;
  assert.deepEqual(firefoxRest, chromeRest);
  assert.deepEqual(firefoxBackground.scripts, ['firefox-compat.js', chromeBackground.service_worker]);
  assert.equal(firefoxBackground.type, chromeBackground.type);
  assert.deepEqual(browser_specific_settings.gecko.data_collection_permissions, { required: ['none'] });
});
