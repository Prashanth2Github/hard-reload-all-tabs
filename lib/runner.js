// Reload loop and small concurrency helpers. The browser call and the sleep are
// injected, so this runs unchanged under Node.

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Reloads each tab once. A tab that refuses is counted and the run continues.
 * With no delay all reloads are started together, which is the fast path.
 */
export async function reloadTabs(ids, { reload, delayMs = 0, wait = sleep }) {
  const unique = [...new Set(ids)];
  let failed = 0;
  const one = async (id) => {
    try {
      await reload(id);
    } catch {
      failed++;
    }
  };

  if (delayMs > 0) {
    for (let i = 0; i < unique.length; i++) {
      if (i > 0) await wait(delayMs);
      await one(unique[i]);
    }
  } else {
    await Promise.all(unique.map(one));
  }
  return { reloaded: unique.length - failed, failed };
}

/** Tabs a saved run still has to reload, e.g. after the service worker restarted. */
export function remainingTabs(run) {
  if (!run || run.done || !Array.isArray(run.left)) return [];
  return [...new Set(run.left)];
}

/**
 * Totals of a finished run. A tab not confirmed as reloaded counts as skipped,
 * including one that was in flight when the worker stopped.
 */
export function runResult(run) {
  return { reloaded: run.reloaded, skipped: run.skipped + run.total - run.reloaded };
}

/** Runs async tasks one after another, so storage read-modify-writes never overlap. */
export function createQueue() {
  let tail = Promise.resolve();
  return (task) => {
    const result = tail.then(task);
    tail = result.catch(() => {});
    return result;
  };
}

/** Wraps a task so that calls made while it is running are ignored. */
export function createSingleRun() {
  let running = false;
  const run = async (task) => {
    if (running) return { busy: true };
    running = true;
    try {
      return await task();
    } finally {
      running = false;
    }
  };
  run.isRunning = () => running;
  return run;
}
