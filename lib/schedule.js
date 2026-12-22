// Timer arithmetic and state transitions. Pure functions only: the clock and the
// random source are passed in, so everything here is testable.

/** chrome.alarms cannot fire more often than every 30 seconds in Manifest V3. */
export const MIN_INTERVAL_SEC = 30;
export const MAX_INTERVAL_SEC = 24 * 60 * 60;
export const MAX_JITTER_SEC = 300;
export const PRESETS_SEC = [30, 60, 300, 900, 1800, 3600];
/** How many alarm cycles a restored tab timer waits for its tab to reappear. */
export const MAX_REBIND_MISSES = 5;

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function clampInterval(seconds) {
  const n = Math.round(Number(seconds));
  if (!Number.isFinite(n)) return MIN_INTERVAL_SEC;
  return clamp(n, MIN_INTERVAL_SEC, MAX_INTERVAL_SEC);
}

export function clampJitter(seconds) {
  const n = Math.round(Number(seconds));
  return Number.isFinite(n) ? clamp(n, 0, MAX_JITTER_SEC) : 0;
}

/** Delay until the next reload: interval ± jitter, never under the alarm minimum. */
export function nextDelayMs(intervalSec, jitterSec = 0, random = Math.random) {
  const jitter = clampJitter(jitterSec);
  const offset = jitter ? (random() * 2 - 1) * jitter : 0;
  return Math.round(Math.max(MIN_INTERVAL_SEC, clampInterval(intervalSec) + offset) * 1000);
}

export function scheduleNext(timer, now, random = Math.random) {
  return {
    ...timer,
    paused: false,
    pauseReason: null,
    remainingMs: null,
    nextAt: now + nextDelayMs(timer.intervalSec, timer.jitterSec, random)
  };
}

export function pauseTimer(timer, now, reason = 'user') {
  const remainingMs = timer.paused ? timer.remainingMs : Math.max(0, (timer.nextAt ?? now) - now);
  return { ...timer, paused: true, pauseReason: reason, remainingMs, nextAt: null };
}

export function resumeTimer(timer, now) {
  // The alarm API would stretch anything shorter than 30 s, so show that honestly.
  const wait = Math.max(MIN_INTERVAL_SEC * 1000, timer.remainingMs ?? timer.intervalSec * 1000);
  return { ...timer, paused: false, pauseReason: null, remainingMs: null, misses: 0, nextAt: now + wait };
}

export function remainingMs(timer, now) {
  return timer.paused ? timer.remainingMs ?? 0 : Math.max(0, (timer.nextAt ?? now) - now);
}

/** "0:29", "4:05", "1:02:03" */
export function formatCountdown(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** At most four characters, to fit the toolbar badge. */
export function badgeText(ms) {
  const total = Math.ceil(Math.max(0, ms) / 1000);
  if (total < 60) return `${total}s`;
  if (total < 3600) return `${Math.ceil(total / 60)}m`;
  return `${Math.ceil(total / 3600)}h`;
}

/** Splits seconds into the largest whole unit, for labels such as "5 min". */
export function intervalParts(seconds) {
  if (seconds % 3600 === 0) return { value: seconds / 3600, unit: 'h' };
  if (seconds % 60 === 0) return { value: seconds / 60, unit: 'min' };
  return { value: seconds, unit: 's' };
}

/**
 * Finds the tab a timer belongs to after tab IDs have changed (Chrome restart).
 * Only an exact URL match counts; `claimed` holds tab IDs other timers own.
 */
export function findTabForTimer(timer, tabs, claimed = new Set()) {
  if (!timer.url) return null;
  const matches = tabs.filter(
    (tab) => !tab.incognito && !claimed.has(tab.id) && (tab.url || tab.pendingUrl) === timer.url
  );
  return matches.find((tab) => tab.id === timer.tabId) ?? matches[0] ?? null;
}
