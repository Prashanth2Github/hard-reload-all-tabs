// Shipped only in the Firefox package, where it runs before the shared code.
// Each difference is detected from how the browser behaves, not from its name.

// Removing a tab's own badge: the shared code leaves "text" out, but Firefox
// requires the property and takes null for the same meaning.
const setBadgeText = chrome.action.setBadgeText.bind(chrome.action);
chrome.action.setBadgeText = async (details) => {
  try {
    return await setBadgeText(details);
  } catch (error) {
    if ('text' in details) throw error;
    return setBadgeText({ ...details, text: null });
  }
};

// Popup only: Firefox cannot open a chrome:// address, but it has a call that
// opens its own shortcut settings.
const button = globalThis.document?.getElementById('shortcuts');
if (button && chrome.commands.openShortcutSettings) {
  button.textContent = 'about:addons';
  // Captured on the document, so the shared click handler does not also run.
  document.addEventListener(
    'click',
    (event) => {
      if (event.target !== button) return;
      event.stopPropagation();
      chrome.commands.openShortcutSettings();
    },
    true
  );
}
