// Un clic: foto de lo que se ve en la pestaña y a caer. Otro clic: se detiene.
const t = (key) => chrome.i18n.getMessage(key);

chrome.action.onClicked.addListener(async (tab) => {
  const target = { tabId: tab.id };
  try {
    const [{ result: running }] = await chrome.scripting.executeScript({
      target, func: () => { globalThis.__spaghetti?.stop(); return !!globalThis.__spaghetti; },
    });
    if (running) return;
    const photo = await chrome.tabs.captureVisibleTab(tab.windowId, { format: 'png' });
    await chrome.scripting.executeScript({ target, files: ['spaghetti.js'] });
    await chrome.scripting.executeScript({
      target, func: (photo, hint) => globalThis.__spaghettiStart(photo, hint), args: [photo, t('hint')],
    });
    chrome.action.setBadgeText({ ...target, text: '' });
    chrome.action.setTitle({ ...target, title: t('title') });
  } catch {
    // chrome://, la tienda de Chrome y otras páginas protegidas.
    chrome.action.setBadgeBackgroundColor({ ...target, color: '#b3261e' });
    chrome.action.setBadgeText({ ...target, text: '!' });
    chrome.action.setTitle({ ...target, title: t('blocked') });
  }
});
