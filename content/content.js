/**
 * Content script for WhatsApp Web
 * Injects floating calendar button on messages, extracts text & images
 */
(function () {
  'use strict';
  if (window.__wa2calInjected) return;
  window.__wa2calInjected = true;

  let currentHoveredMsg = null;
  let isFloatingBtnEnabled = true;

  chrome.storage.local.get('enableFloatingBtn', (data) => {
    isFloatingBtnEnabled = data.enableFloatingBtn !== false;
  });

  chrome.storage.onChanged.addListener((changes, namespace) => {
    if (namespace === 'local' && changes.enableFloatingBtn !== undefined) {
      isFloatingBtnEnabled = changes.enableFloatingBtn.newValue !== false;
      if (!isFloatingBtnEnabled && currentHoveredMsg) {
        currentHoveredMsg.classList.remove('wa2cal-msg-hover');
        const btn = currentHoveredMsg.querySelector('.wa2cal-btn');
        if (btn) btn.remove();
      }
    }
  });

  function createFloatingButton() {
    const btn = document.createElement('button');
    btn.className = 'wa2cal-btn';
    btn.innerHTML = '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><line x1="12" y1="14" x2="12" y2="18"/><line x1="10" y1="16" x2="14" y2="16"/></svg>';
    btn.title = 'Extract event and add to calendar';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      e.preventDefault();
      handleExtract(currentHoveredMsg);
    });
    return btn;
  }

  function getMessageBubble(el) {
    let node = el;
    let depth = 0;
    while (node && depth < 20) {
      if (node.dataset && (
        node.dataset.testid === 'msg-container' ||
        node.classList?.contains('message-in') ||
        node.classList?.contains('message-out') ||
        node.getAttribute('role') === 'row'
      )) return node;
      if (node.classList && node.className.includes && node.className.includes('message')) return node;
      node = node.parentElement;
      depth++;
    }
    return null;
  }

  function extractTextFromMessage(msgEl) {
    if (!msgEl) return '';
    const selectors = [
      '[data-testid="balloon-text-msg"]',
      '[data-testid="msg-text"]',
      '.selectable-text',
      '.copyable-text',
      'span.selectable-text',
      'span[dir]'
    ];
    for (const sel of selectors) {
      const el = msgEl.querySelector(sel);
      if (el && el.textContent.trim()) return el.textContent.trim();
    }
    const spans = msgEl.querySelectorAll('span[dir="ltr"], span[dir="rtl"], span[dir="auto"]');
    const texts = [];
    spans.forEach(s => { const t = s.textContent.trim(); if (t && t.length > 2) texts.push(t); });
    return texts.join('\n');
  }

  async function extractImagesFromMessage(msgEl) {
    if (!msgEl) return [];
    const images = [];
    const imgEls = msgEl.querySelectorAll('img[src]');
    for (const img of imgEls) {
      if (img.width < 60 || img.height < 60) continue;
      try {
        const src = img.src;
        if (src.startsWith('blob:')) {
          const b64 = await blobToBase64(src);
          if (b64) images.push(b64);
        } else if (src.startsWith('data:image')) {
          images.push(src);
        } else if (src.startsWith('http')) {
          const b64 = await fetchAsBase64(src);
          if (b64) images.push(b64);
        }
      } catch (err) { console.warn('[WA2Cal] Image error:', err); }
    }
    return images;
  }

  async function blobToBase64(blobUrl) {
    try {
      const res = await fetch(blobUrl);
      const blob = await res.blob();
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onloadend = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
    } catch { return null; }
  }

  async function fetchAsBase64(url) {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      return new Promise((resolve, reject) => {
        const r = new FileReader();
        r.onloadend = () => resolve(r.result);
        r.onerror = reject;
        r.readAsDataURL(blob);
      });
    } catch { return null; }
  }

  async function handleExtract(msgEl) {
    if (!msgEl) return;
    msgEl.classList.add('wa2cal-selected');
    showToast('📅 Extracting event...', 'loading');
    try {
      const text = extractTextFromMessage(msgEl);
      const images = await extractImagesFromMessage(msgEl);
      if (!text && images.length === 0) {
        showToast('❌ No text or images found', 'error');
        msgEl.classList.remove('wa2cal-selected');
        return;
      }
      chrome.runtime.sendMessage({
        type: 'EXTRACT_EVENT',
        data: { text, image: images[0] || null, timestamp: Date.now() }
      });
      showToast('✅ Captured! Click extension icon to continue.', 'success');
    } catch (err) {
      showToast('❌ Failed to extract', 'error');
    }
    setTimeout(() => msgEl.classList.remove('wa2cal-selected'), 2000);
  }

  function showToast(message, type) {
    const old = document.querySelector('.wa2cal-toast');
    if (old) old.remove();
    const toast = document.createElement('div');
    toast.className = 'wa2cal-toast';
    toast.textContent = message;
    document.body.appendChild(toast);
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 400); }, type === 'loading' ? 5000 : 3000);
  }

  function handleMouseOver(e) {
    if (!isFloatingBtnEnabled) return;
    const msgBubble = getMessageBubble(e.target);
    if (!msgBubble || msgBubble === currentHoveredMsg) return;
    if (currentHoveredMsg) {
      currentHoveredMsg.classList.remove('wa2cal-msg-hover');
      const oldBtn = currentHoveredMsg.querySelector('.wa2cal-btn');
      if (oldBtn) oldBtn.remove();
    }
    currentHoveredMsg = msgBubble;
    const style = window.getComputedStyle(msgBubble);
    if (style.position === 'static') msgBubble.style.position = 'relative';
    const btn = createFloatingButton();
    msgBubble.appendChild(btn);
    msgBubble.classList.add('wa2cal-msg-hover');
  }

  function init() {
    const check = () => {
      const main = document.querySelector('#main') || document.querySelector('[data-testid="conversation-panel-wrapper"]');
      if (main) { setupListeners(); return; }
      setTimeout(check, 1000);
    };
    check();
  }

  function setupListeners() {
    const app = document.getElementById('app') || document.body;
    app.addEventListener('mouseover', handleMouseOver, { passive: true });

    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
      if (msg.type === 'EXTRACT_SELECTED') {
        const selection = window.getSelection()?.toString()?.trim();
        const msgBubble = currentHoveredMsg;
        (async () => {
          let text = selection || '';
          let image = null;
          if (msgBubble) {
            if (!text) text = extractTextFromMessage(msgBubble);
            const imgs = await extractImagesFromMessage(msgBubble);
            image = imgs[0] || null;
          }
          if (!text && !image) { showToast('❌ Hover over a message first', 'error'); sendResponse({ success: false }); return; }
          chrome.runtime.sendMessage({ type: 'EXTRACT_EVENT', data: { text, image, timestamp: Date.now() } });
          showToast('✅ Captured! Click extension icon.', 'success');
          sendResponse({ success: true });
        })();
        return true;
      }
    });
  }

  init();
})();
