import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createQueue, createSingleRun, reloadTabs, remainingTabs, runResult, sleep } from '../lib/runner.js';

test('failures are counted and the run continues; no tab twice', async () => {
  const seen = [];
  const reload = async (id) => {
    seen.push(id);
    if (id === 2) throw new Error('refused');
  };
  assert.deepEqual(await reloadTabs([1, 2, 3, 1], { reload }), { reloaded: 2, failed: 1 });
  assert.deepEqual(seen, [1, 2, 3]);
});

test('delay is applied between reloads only', async () => {
  const waits = [];
  await reloadTabs([1, 2, 3], { reload: async () => {}, delayMs: 200, wait: async (ms) => waits.push(ms) });
  assert.deepEqual(waits, [200, 200]);
});

test('a second run is ignored while one is in progress', async () => {
  const run = createSingleRun();
  const first = run(async () => {
    await sleep(10);
    return 'done';
  });
  assert.deepEqual(await run(async () => 'again'), { busy: true });
  assert.equal(await first, 'done');
  assert.equal(await run(async () => 'later'), 'later');
});

test('queued tasks do not overlap, even after a failure', async () => {
  const queue = createQueue();
  const log = [];
  const a = queue(async () => {
    await sleep(10);
    log.push('a');
    throw new Error('x');
  });
  const b = queue(async () => log.push('b'));
  await assert.rejects(a);
  await b;
  assert.deepEqual(log, ['a', 'b']);
});

test('a resumed run continues with the tabs not yet started', () => {
  // Five tabs; three were taken off the list, the third was in flight at the stop.
  const saved = { left: [4, 5, 4], total: 5, reloaded: 2, skipped: 1, done: false };
  assert.deepEqual(remainingTabs(saved), [4, 5]);
  assert.deepEqual(remainingTabs({ ...saved, done: true }), []);
  assert.deepEqual(remainingTabs(undefined), []);
  assert.deepEqual(runResult({ ...saved, left: [], reloaded: 4 }), { reloaded: 4, skipped: 2 });
});
