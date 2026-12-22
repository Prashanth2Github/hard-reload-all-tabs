import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOnSite, selectTabs, siteFromUrl, tabsInScope } from '../lib/filters.js';
import { DEFAULT_SETTINGS } from '../lib/settings.js';

const tab = (id, extra = {}) => ({ id, windowId: 1, groupId: -1, url: `https://site${id}.test/`, ...extra });
const NONE = { skipPinned: false, skipAudio: false, skipDiscarded: false, skipActive: false };

test('siteFromUrl ignores www and rejects non-web pages', () => {
  assert.equal(siteFromUrl('https://www.GitHub.com/x'), 'github.com');
  assert.equal(siteFromUrl('chrome://settings'), null);
  assert.equal(siteFromUrl(undefined), null);
});

test('isOnSite includes subdomains but not look-alikes', () => {
  assert.ok(isOnSite('https://gist.github.com/', 'github.com'));
  assert.ok(!isOnSite('https://notgithub.com/', 'github.com'));
  assert.ok(!isOnSite('https://github.com/', 'gist.github.com'));
});

test('sites: ports and schemes are one site, IP addresses stand alone, no file pages', () => {
  assert.equal(siteFromUrl('http://localhost:3000/'), siteFromUrl('https://localhost:5173/'));
  assert.ok(isOnSite('http://192.168.0.1:8080/x', '192.168.0.1'));
  assert.ok(!isOnSite('http://192.168.0.10/', '192.168.0.1'));
  assert.equal(siteFromUrl('file:///C:/a.html'), null);
});

test('scopes: window, all, group', () => {
  const tabs = [tab(1), tab(2, { groupId: 5 }), tab(3, { windowId: 2 }), tab(4, { windowId: 2, groupId: 5 })];
  const ids = (criteria) => tabsInScope(tabs, criteria).map((t) => t.id);
  assert.deepEqual(ids({ scope: 'window', windowId: 1 }), [1, 2]);
  assert.deepEqual(ids({ scope: 'all' }), [1, 2, 3, 4]);
  assert.deepEqual(ids({ scope: 'group', groupId: 5 }), [2, 4]);
  assert.deepEqual(ids({ scope: 'group', groupId: -1 }), []);
  assert.deepEqual(ids({ scope: 'group' }), []);
});

test('site selection with mixed domains', () => {
  const tabs = [
    tab(1, { url: 'https://github.com/a' }),
    tab(2, { url: 'https://example.com/' }),
    tab(3, { url: 'https://gist.github.com/', windowId: 2 }),
    tab(4, { url: undefined, pendingUrl: 'https://github.com/b' })
  ];
  assert.deepEqual(selectTabs(tabs, { site: 'github.com' }, NONE).ids, [1, 3, 4]);
});

test('default settings skip audio and discarded, keep pinned and active', () => {
  const tabs = [tab(1, { pinned: true }), tab(2, { audible: true }), tab(3, { discarded: true }), tab(4)];
  const result = selectTabs(tabs, {}, DEFAULT_SETTINGS, 4);
  assert.deepEqual(result.ids, [1, 4]);
  assert.deepEqual(result.skipped, { audio: 1, discarded: 1 });
  assert.equal(result.skippedTotal, 2);
});

test('skip pinned and skip active', () => {
  const tabs = [tab(1, { pinned: true }), tab(2), tab(3)];
  const result = selectTabs(tabs, {}, { ...NONE, skipPinned: true, skipActive: true }, 2);
  assert.deepEqual(result.ids, [3]);
  assert.equal(result.skippedTotal, 2);
});

test('a tab listed twice is selected once', () => {
  assert.deepEqual(selectTabs([tab(1), tab(1), tab(-1)], {}, NONE).ids, [1]);
});
