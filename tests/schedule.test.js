import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as s from '../lib/schedule.js';

const timer = { id: 't', intervalSec: 60, jitterSec: 0 };

test('intervals are clamped to what chrome.alarms allows', () => {
  assert.equal(s.clampInterval(5), 30);
  assert.equal(s.clampInterval('90'), 90);
  assert.equal(s.clampInterval('abc'), 30);
  assert.equal(s.clampInterval(1e9), 86400);
  assert.ok(s.PRESETS_SEC.every((v) => v >= s.MIN_INTERVAL_SEC));
});

test('jitter spreads both ways but never goes under 30 s', () => {
  assert.equal(s.nextDelayMs(60, 10, () => 0), 50_000);
  assert.equal(s.nextDelayMs(60, 10, () => 0.5), 60_000);
  assert.equal(s.nextDelayMs(60, 10, () => 1), 70_000);
  assert.equal(s.nextDelayMs(30, 10, () => 0), 30_000);
});

test('pause keeps the remaining time and resume honours it', () => {
  const running = s.scheduleNext({ ...timer, intervalSec: 300 }, 1000);
  assert.equal(running.nextAt, 301_000);
  const paused = s.pauseTimer(running, 101_000);
  assert.equal(paused.remainingMs, 200_000);
  assert.equal(paused.nextAt, null);
  assert.equal(s.pauseTimer(paused, 999_000).remainingMs, 200_000);
  assert.equal(s.resumeTimer(paused, 500_000).nextAt, 700_000);
});

test('resume with little time left waits the 30 s minimum', () => {
  const paused = { ...timer, paused: true, remainingMs: 4000 };
  assert.equal(s.resumeTimer(paused, 0).nextAt, 30_000);
});

test('countdown and badge formats', () => {
  assert.equal(s.formatCountdown(29_000), '0:29');
  assert.equal(s.formatCountdown(245_000), '4:05');
  assert.equal(s.formatCountdown(3_723_000), '1:02:03');
  assert.equal(s.badgeText(29_000), '29s');
  assert.equal(s.badgeText(299_000), '5m');
  assert.equal(s.badgeText(7_200_000), '2h');
  for (const ms of [0, 59_999, 3_599_000, 86_400_000]) assert.ok(s.badgeText(ms).length <= 4);
});

test('interval labels use the largest whole unit', () => {
  assert.deepEqual(s.intervalParts(30), { value: 30, unit: 's' });
  assert.deepEqual(s.intervalParts(900), { value: 15, unit: 'min' });
  assert.deepEqual(s.intervalParts(3600), { value: 1, unit: 'h' });
});

test('a restored timer only reattaches to an exact, unclaimed, regular tab', () => {
  const lost = { tabId: 7, url: 'https://a.test/x' };
  const tabs = [
    { id: 7, url: 'https://other.test/' }, // the old ID now belongs to another page
    { id: 8, url: 'https://a.test/x', incognito: true },
    { id: 9, url: 'https://a.test/x' },
    { id: 10, url: 'https://a.test/x' }
  ];
  assert.equal(s.findTabForTimer(lost, tabs).id, 9);
  assert.equal(s.findTabForTimer(lost, tabs, new Set([9])).id, 10);
  assert.equal(s.findTabForTimer(lost, tabs, new Set([9, 10])), null);
  assert.equal(s.findTabForTimer({ tabId: 7 }, tabs), null);
});
