/**
 * Options page script - API key management
 */

const apiKeyInput = document.getElementById('apiKeyInput');
const toggleKey = document.getElementById('toggleKey');
const saveKeyBtn = document.getElementById('saveKeyBtn');
const keyStatus = document.getElementById('keyStatus');

const toggleFloatingBtn = document.getElementById('toggleFloatingBtn');
const toggleContextMenu = document.getElementById('toggleContextMenu');

const eyeOpen = `<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>`;
const eyeClosed = `<svg viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24M1 1l22 22"/></svg>`;

// Load saved key and preferences
chrome.storage.local.get(['geminiApiKey', 'enableFloatingBtn', 'enableContextMenu'], (data) => {
  if (data.geminiApiKey) {
    apiKeyInput.value = data.geminiApiKey;
    keyStatus.textContent = 'API key is saved';
    keyStatus.className = 'status success';
  }
  
  // Defaults to true if not set
  toggleFloatingBtn.checked = data.enableFloatingBtn !== false;
  toggleContextMenu.checked = data.enableContextMenu !== false;
});

// Handle preference toggles
toggleFloatingBtn.addEventListener('change', (e) => {
  chrome.storage.local.set({ enableFloatingBtn: e.target.checked });
});

toggleContextMenu.addEventListener('change', (e) => {
  chrome.storage.local.set({ enableContextMenu: e.target.checked });
  // Notify background script to update context menus
  chrome.runtime.sendMessage({ type: 'UPDATE_CONTEXT_MENU', enabled: e.target.checked });
});

// Toggle visibility
toggleKey.addEventListener('click', () => {
  const isPassword = apiKeyInput.type === 'password';
  apiKeyInput.type = isPassword ? 'text' : 'password';
  toggleKey.innerHTML = isPassword ? eyeClosed : eyeOpen;
});

// Save key
saveKeyBtn.addEventListener('click', async () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    keyStatus.textContent = '❌ Please enter an API key';
    keyStatus.className = 'status error';
    return;
  }

  // Quick validation - try a simple API call
  keyStatus.textContent = '⏳ Validating...';
  keyStatus.className = 'status';

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: 'Say OK' }] }]
        })
      }
    );

    if (!res.ok) {
      throw new Error('Invalid key');
    }

    chrome.storage.local.set({ geminiApiKey: key }, () => {
      keyStatus.textContent = 'API key saved and verified!';
      keyStatus.className = 'status success';
    });
  } catch {
    // Save anyway but warn
    chrome.storage.local.set({ geminiApiKey: key }, () => {
      keyStatus.textContent = 'Key saved but could not verify. Check if it works.';
      keyStatus.className = 'status error';
    });
  }
});
