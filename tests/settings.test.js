import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SETTINGS, buildExport, parseImport, sanitizeSettings } from '../lib/settings.js';

test('settings fall back to defaults and stay in range', () => {
  assert.deepEqual(sanitizeSettings(undefined), { ...DEFAULT_SETTINGS });
  const s = sanitizeSettings({ delayMs: 99999, defaultIntervalSec: 1, skipPinned: 'yes', junk: 1 });
  assert.equal(s.delayMs, 2000);
  assert.equal(s.defaultIntervalSec, 30);
  assert.equal(s.skipPinned, false);
  assert.ok(!('junk' in s));
  assert.equal(sanitizeSettings({ delayMs: -5 }).delayMs, 0);
});

test('export then import round-trips and drops runtime fields', () => {
  const timers = [
    { id: 'site:a.test', type: 'site', site: 'a.test', intervalSec: 60, paused: true, nextAt: 5 },
    { id: 'tab:1', type: 'tab', tabId: 4, url: 'https://b.test/', intervalSec: 300 },
    { id: 'tab:2', type: 'tab', tabId: 5, url: null, intervalSec: 300 }
  ];
  const { data, omitted } = buildExport({ skipPinned: true }, timers, 0);
  assert.equal(omitted, 1);
  const parsed = parseImport(JSON.stringify(data));
  assert.equal(parsed.settings.skipPinned, true);
  assert.equal(parsed.timers.length, 2);
  assert.equal(parsed.timers[0].paused, true);
  assert.ok(!('nextAt' in parsed.timers[0]) && !('tabId' in parsed.timers[1]));
});

test('an old backup with a removed option imports without it', () => {
  const parsed = parseImport(JSON.stringify({
    app: 'hard-reload-all-tabs',
    version: 1,
    settings: { checkUnsaved: true },
    timers: [{ type: 'site', site: 'ok.test', intervalSec: 60, checkUnsaved: true }]
  }));
  assert.equal(parsed.timers.length, 1);
  assert.ok(!('checkUnsaved' in parsed.timers[0]));
  assert.ok(!('checkUnsaved' in parsed.settings));
});

test('import rejects foreign files and cleans bad entries', () => {
  for (const bad of ['', '{', '{}', 'null', '{"app":"other","version":1}']) {
    assert.throws(() => parseImport(bad), /invalid/, bad);
  }
  const parsed = parseImport(JSON.stringify({
    app: 'hard-reload-all-tabs',
    version: 1,
    timers: [null, { type: 'x' }, { type: 'site', site: '' }, { type: 'site', site: 'ok.test', intervalSec: 1 }]
  }));
  assert.equal(parsed.timers.length, 1);
  assert.equal(parsed.timers[0].intervalSec, 30);
});
