const MENU_SEND_SELECTION = 'campusquiz-send-selection';

chrome.runtime.onInstalled.addListener(() => {
  // Hacer que clicar el icono abra directamente el Side Panel
  if (chrome.sidePanel?.setPanelBehavior) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  }

  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: MENU_SEND_SELECTION,
      title: 'CampusQuiz: usar selección en Prompt IA',
      contexts: ['selection'],
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== MENU_SEND_SELECTION) return;
  const text = String(info.selectionText || '').trim();
  if (!text) return;

  await chrome.storage.local.set({ pendingSelection: text, pendingSelectionAt: Date.now() });

  if (tab?.windowId && chrome.sidePanel?.open) {
    chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => {});
  }
});
