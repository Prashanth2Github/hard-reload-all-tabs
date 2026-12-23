// Guards against the mistakes that commonly fail Web Store review.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const read = (path) => readFileSync(root + path, 'utf8');
const manifest = JSON.parse(read('manifest.chrome.json'));
const messages = JSON.parse(read('_locales/en/messages.json'));

const pages = readdirSync(root).filter((f) => f.endsWith('.html'));
const scripts = [
  ...readdirSync(root).filter((f) => f.endsWith('.js')),
  ...readdirSync(root + 'lib').map((f) => `lib/${f}`)
];

test('only the minimal permissions are requested up front', () => {
  assert.deepEqual(manifest.permissions, ['storage', 'alarms', 'contextMenus']);
  assert.deepEqual(manifest.optional_permissions, ['tabs']);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.optional_host_permissions, undefined);
  assert.equal(manifest.content_scripts, undefined);
});

test('every shared module loads', async () => {
  // A syntax error here would stop the popup and the service worker.
  for (const file of readdirSync(root + 'lib')) await import(`../lib/${file}`);
});

test('manifest files exist and the description fits the store limit', () => {
  for (const path of [...Object.values(manifest.icons), manifest.background.service_worker, manifest.action.default_popup]) {
    assert.ok(existsSync(root + path), path);
  }
  assert.ok(messages.extDescription.message.length <= 132);
});

test('every message key that is used is defined', () => {
  const used = new Set();
  for (const file of pages) {
    for (const [, key] of read(file).matchAll(/data-i18n(?:-placeholder|-label)?="(\w+)"/g)) used.add(key);
  }
  for (const file of scripts) {
    for (const [, key] of read(file).matchAll(/\b(?:t|msg)\('(\w+)'/g)) used.add(key);
    for (const [, key] of read(file).matchAll(/(?<!\$\()'((?:error|paused|perm|unit)[A-Z]\w*)'/g)) used.add(key);
  }
  for (const [, key] of read('manifest.chrome.json').matchAll(/__MSG_(\w+)__/g)) used.add(key);
  assert.deepEqual([...used].filter((key) => !messages[key]), []);
});

test('no remote code, eval, inline handlers or HTML injection', () => {
  for (const file of scripts) {
    assert.doesNotMatch(read(file), /\beval\(|new Function|innerHTML|insertAdjacentHTML|\bfetch\(|XMLHttpRequest|WebSocket|sendBeacon/, file);
  }
  for (const file of pages) {
    assert.doesNotMatch(read(file), /\son\w+=|(?:src|href)="https?:|<script(?![^>]*\ssrc=)/, file);
  }
});
