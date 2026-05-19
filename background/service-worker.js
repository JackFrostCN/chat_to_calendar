/**
 * Service Worker - background script
 * Handles context menu, message routing, and data storage
 */

function openFallbackWindow() {
  chrome.windows.create({
    url: 'popup/popup.html',
    type: 'popup',
    width: 420,
    height: 600
  });
}

function updateContextMenu(enabled) {
  if (enabled !== false) {
    chrome.contextMenus.create({
      id: 'wa2cal-extract',
      title: 'Extract Event to Calendar',
      contexts: ['page', 'selection', 'image'],
      documentUrlPatterns: ['https://web.whatsapp.com/*']
    }, () => chrome.runtime.lastError); // Ignore error if already exists
  } else {
    chrome.contextMenus.remove('wa2cal-extract', () => chrome.runtime.lastError);
  }
}

// Initialize context menu
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get('enableContextMenu', (data) => {
    updateContextMenu(data.enableContextMenu);
  });
});

// Also initialize on startup in case preference changed while inactive
chrome.runtime.onStartup.addListener(() => {
  chrome.storage.local.get('enableContextMenu', (data) => {
    updateContextMenu(data.enableContextMenu);
  });
});

// Handle context menu click
chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'wa2cal-extract') {
    chrome.tabs.sendMessage(tab.id, { type: 'EXTRACT_SELECTED' });
  }
});

// Handle messages from content script
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg.type === 'EXTRACT_EVENT') {
    // Store the extracted data for the popup to read
    chrome.storage.session.set({
      pendingEvent: {
        text: msg.data.text,
        image: msg.data.image,
        timestamp: msg.data.timestamp
      }
    }).catch(() => {
      // Fallback to local storage if session not available
      chrome.storage.local.set({
        pendingEvent: {
          text: msg.data.text,
          image: msg.data.image,
          timestamp: msg.data.timestamp
        }
      });
    });

    // Try to open the popup automatically
    if (chrome.action && chrome.action.openPopup) {
      chrome.action.openPopup().catch((err) => {
        console.warn("Could not open popup directly, falling back to window:", err);
        openFallbackWindow();
      });
    } else {
      openFallbackWindow();
    }

    sendResponse({ success: true });
  } else if (msg.type === 'UPDATE_CONTEXT_MENU') {
    updateContextMenu(msg.enabled);
    sendResponse({ success: true });
  }
  return true;
});
