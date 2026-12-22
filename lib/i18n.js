// Localisation helpers for the extension pages.

import { intervalParts } from './schedule.js';

export function t(key, ...substitutions) {
  return chrome.i18n.getMessage(key, substitutions.map(String)) || key;
}

/** Fills every [data-i18n] element, plus placeholder and aria-label variants. */
export function localize(root = document) {
  document.documentElement.lang = chrome.i18n.getUILanguage();
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll('[data-i18n-placeholder]')) {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  }
  for (const el of root.querySelectorAll('[data-i18n-label]')) {
    el.setAttribute('aria-label', t(el.dataset.i18nLabel));
  }
}

export function intervalLabel(seconds) {
  const { value, unit } = intervalParts(seconds);
  return t(unit === 'h' ? 'unitHours' : unit === 'min' ? 'unitMinutes' : 'unitSeconds', value);
}

/** "18 reloaded, 2 skipped" */
export function resultText(result) {
  return t('resultSummary', result.reloaded, result.skipped);
}
