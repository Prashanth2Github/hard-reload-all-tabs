// Decides which tabs a reload run touches. Pure functions only.

import { matchesPattern } from './patterns.js';

export const SCOPES = ['window', 'all', 'group'];

/** The "site" of a URL: its host without a leading "www.". Null for non-web pages. */
export function siteFromUrl(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed.hostname.replace(/^www\./, '') || null;
  } catch {
    return null;
  }
}

/** True when the URL is on that host or one of its subdomains. */
export function isOnSite(url, site) {
  const host = siteFromUrl(url);
  return Boolean(host && site) && (host === site || host.endsWith(`.${site}`));
}

/**
 * Restrict tabs to a scope, site and/or pattern, without applying skip settings.
 * A tab group scope with no group (-1) matches nothing.
 */
export function tabsInScope(tabs, { scope = 'all', windowId, groupId, site, pattern } = {}) {
  return tabs.filter((tab) => {
    if (scope === 'window' && tab.windowId !== windowId) return false;
    if (scope === 'group' && (groupId === undefined || groupId === -1 || tab.groupId !== groupId)) {
      return false;
    }
    const url = tab.url || tab.pendingUrl;
    if (site !== undefined && !isOnSite(url, site)) return false;
    if (pattern !== undefined && !matchesPattern(url, pattern)) return false;
    return true;
  });
}

/** Why the user's settings exclude this tab, or null if they don't. */
export function skipReason(tab, settings, activeTabId) {
  if (settings.skipPinned && tab.pinned) return 'pinned';
  if (settings.skipAudio && tab.audible) return 'audio';
  if (settings.skipDiscarded && (tab.discarded || tab.frozen)) return 'discarded';
  if (settings.skipActive && tab.id === activeTabId) return 'active';
  return null;
}

/**
 * Full selection for one run.
 * @returns {{ids: number[], skipped: Object<string, number>, skippedTotal: number}}
 *          ids are unique, so no tab is reloaded twice in a run.
 */
export function selectTabs(tabs, criteria, settings, activeTabId) {
  const ids = new Set();
  const seen = new Set();
  const skipped = {};
  let skippedTotal = 0;

  for (const tab of tabsInScope(tabs, criteria)) {
    if (tab.id === undefined || tab.id === -1 || seen.has(tab.id)) continue;
    seen.add(tab.id);
    const reason = skipReason(tab, settings, activeTabId);
    if (reason) {
      skipped[reason] = (skipped[reason] || 0) + 1;
      skippedTotal++;
    } else {
      ids.add(tab.id);
    }
  }
  return { ids: [...ids], skipped, skippedTotal };
}
