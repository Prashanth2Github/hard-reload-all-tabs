// Settings defaults, validation, and the export/import file format. Pure functions only.

import { clampInterval, clampJitter } from './schedule.js';
import { siteFromUrl } from './filters.js';

export const DEFAULT_SETTINGS = Object.freeze({
  skipPinned: false,
  skipAudio: true,
  skipDiscarded: true,
  skipActive: false,
  delayMs: 0,
  defaultIntervalSec: 300
});

export const MAX_DELAY_MS = 2000;
export const MAX_IMPORT_TIMERS = 100;
export const EXPORT_APP = 'hard-reload-all-tabs';
export const EXPORT_VERSION = 1;

/** Returns a complete, in-range settings object from any input. */
export function sanitizeSettings(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const bool = (key) => (typeof source[key] === 'boolean' ? source[key] : DEFAULT_SETTINGS[key]);
  const delay = Number(source.delayMs);
  return {
    skipPinned: bool('skipPinned'),
    skipAudio: bool('skipAudio'),
    skipDiscarded: bool('skipDiscarded'),
    skipActive: bool('skipActive'),
    delayMs: Number.isFinite(delay) ? Math.min(MAX_DELAY_MS, Math.max(0, Math.round(delay))) : 0,
    defaultIntervalSec:
      source.defaultIntervalSec === undefined
        ? DEFAULT_SETTINGS.defaultIntervalSec
        : clampInterval(source.defaultIntervalSec)
  };
}

/** The user-chosen part of a timer, validated. Runtime fields are never taken from input. */
export function sanitizeTimerOptions(raw) {
  return {
    intervalSec: clampInterval(raw?.intervalSec),
    jitterSec: clampJitter(raw?.jitterSec),
    skipAudio: raw?.skipAudio !== false,
    bypassCache: raw?.bypassCache !== false
  };
}

export function buildExport(settings, timers, now) {
  const exported = [];
  let omitted = 0;
  for (const timer of timers) {
    // A tab timer can only be recreated elsewhere if we know its URL.
    if (timer.type === 'tab' && !timer.url) {
      omitted++;
      continue;
    }
    const target = timer.type === 'site' ? { site: timer.site } : { url: timer.url };
    exported.push({
      type: timer.type,
      ...target,
      ...sanitizeTimerOptions(timer),
      paused: Boolean(timer.paused)
    });
  }
  return {
    data: {
      app: EXPORT_APP,
      version: EXPORT_VERSION,
      exportedAt: new Date(now).toISOString(),
      settings: sanitizeSettings(settings),
      timers: exported
    },
    omitted
  };
}

/** Parses an export file. Throws Error('invalid') when it is not one of ours. */
export function parseImport(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('invalid');
  }
  if (!data || data.app !== EXPORT_APP || data.version !== EXPORT_VERSION) {
    throw new Error('invalid');
  }

  const timers = [];
  for (const raw of (Array.isArray(data.timers) ? data.timers : []).slice(0, MAX_IMPORT_TIMERS)) {
    const base = { ...sanitizeTimerOptions(raw), paused: raw?.paused === true };
    if (raw?.type === 'site' && typeof raw.site === 'string') {
      const site = siteFromUrl(`https://${raw.site}`);
      if (site) timers.push({ type: 'site', site, ...base });
    } else if (raw?.type === 'tab' && typeof raw.url === 'string' && raw.url.length <= 4096) {
      timers.push({ type: 'tab', url: raw.url, ...base });
    }
  }
  return { settings: sanitizeSettings(data.settings), timers };
}
