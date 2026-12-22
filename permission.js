// Shown when a shortcut or menu item needs tab access that is not granted yet.

import { localize, t } from './lib/i18n.js';
import { TAB_ACCESS } from './lib/config.js';

const status = document.getElementById('status');
const closeSoon = () => setTimeout(() => window.close(), 1500);

localize();
document.title = t('permTabsTitle');

document.getElementById('allow').addEventListener('click', () => {
  chrome.permissions.request(TAB_ACCESS).then(async (granted) => {
    if (!granted) {
      status.textContent = t('permDenied');
      return;
    }
    // The background also reacts to the grant; only one of the two runs the action.
    const response = await chrome.runtime.sendMessage({ type: 'runPending' });
    if (response?.error) status.textContent = t(response.error);
    else status.textContent = response?.started ? t('runStarted', response.total) : t('permGranted');
    closeSoon();
  });
});

document.getElementById('cancel').addEventListener('click', async () => {
  await chrome.storage.session.remove('pending');
  window.close();
});
