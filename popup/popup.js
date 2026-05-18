/**
 * Popup script - handles UI flow, Gemini extraction, and calendar URL opening
 */

// -- DOM refs --------------------------------------
const $ = (s) => document.querySelector(s);
const screens = {
  capture: $('#captureScreen'),
  review: $('#reviewScreen'),
  success: $('#successScreen')
};

const els = {
  settingsBtn: $('#settingsBtn'),
  emptyState: $('.empty-state'),
  capturedContent: $('#capturedContent'),
  capturedText: $('#capturedText'),
  capturedImageWrap: $('#capturedImageWrap'),
  capturedImage: $('#capturedImage'),
  extractBtn: $('#extractBtn'),
  loadingState: $('#loadingState'),
  errorState: $('#errorState'),
  errorMessage: $('#errorMessage'),
  retryBtn: $('#retryBtn'),
  // Review form
  eventTitle: $('#eventTitle'),
  eventDate: $('#eventDate'),
  allDay: $('#allDay'),
  timeFields: $('#timeFields'),
  eventStartTime: $('#eventStartTime'),
  eventEndTime: $('#eventEndTime'),
  eventLocation: $('#eventLocation'),
  eventDescription: $('#eventDescription'),
  addGoogleCal: $('#addGoogleCal'),
  addOutlookCal: $('#addOutlookCal'),
  backBtn: $('#backBtn'),
  // Success
  newExtractBtn: $('#newExtractBtn')
};

let pendingData = null; // { text, image }

// -- Screen management -----------------------------
function showScreen(name) {
  Object.values(screens).forEach(s => s.classList.remove('active'));
  screens[name].classList.add('active');
}

function showCapture(state) {
  // state: 'empty' | 'content' | 'loading' | 'error'
  els.emptyState.classList.toggle('hidden', state !== 'empty');
  els.capturedContent.classList.toggle('hidden', state !== 'content');
  els.loadingState.classList.toggle('hidden', state !== 'loading');
  els.errorState.classList.toggle('hidden', state !== 'error');
}

// -- Init: check for pending data ------------------
async function init() {
  // Try session storage first, then local
  let data = null;
  try {
    const session = await chrome.storage.session.get('pendingEvent');
    data = session.pendingEvent;
  } catch {
    const local = await chrome.storage.local.get('pendingEvent');
    data = local.pendingEvent;
  }

  if (data && data.text || data && data.image) {
    pendingData = data;
    displayCapturedContent(data);
  } else {
    showScreen('capture');
    showCapture('empty');
  }
}

function displayCapturedContent(data) {
  showScreen('capture');
  showCapture('content');

  if (data.text) {
    els.capturedText.textContent = data.text;
    els.capturedText.classList.remove('hidden');
  } else {
    els.capturedText.classList.add('hidden');
  }

  if (data.image) {
    els.capturedImage.src = data.image;
    els.capturedImageWrap.classList.remove('hidden');
  } else {
    els.capturedImageWrap.classList.add('hidden');
  }
}

// -- Gemini extraction -----------------------------
async function doExtract() {
  if (!pendingData) return;

  // Get API key
  const storage = await chrome.storage.local.get('geminiApiKey');
  const apiKey = storage.geminiApiKey;

  if (!apiKey) {
    showCapture('error');
    els.errorMessage.textContent = 'Gemini API key not set. Click ⚙️ to add your key.';
    return;
  }

  showCapture('loading');

  try {
    const event = await callGemini(apiKey, pendingData.text, pendingData.image);
    populateReviewForm(event);
    showScreen('review');
  } catch (err) {
    showCapture('error');
    els.errorMessage.textContent = err.message;
  }
}

// -- Gemini API call -------------------------------
async function callGemini(apiKey, text, imageBase64) {
  const MODEL = 'gemini-2.5-flash';
  const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
  const today = new Date().toISOString().split('T')[0];

  const SYSTEM_PROMPT = `You are an event extraction assistant. Analyze the provided text and/or image from a WhatsApp message and extract event details.

Return a JSON object with EXACTLY these fields:
{
  "found": true or false,
  "title": "Event title/name",
  "date": "YYYY-MM-DD format",
  "startTime": "HH:MM in 24-hour format or null",
  "endTime": "HH:MM in 24-hour format or null",
  "location": "Event location or null",
  "description": "Brief description or additional details",
  "isAllDay": true or false
}

Rules:
- If no event is found, set "found" to false.
- If year is not specified, assume upcoming occurrence. Today is ${today}.
- If only a day name is given (e.g. "this Friday"), calculate the actual date.
- Convert 12-hour time to 24-hour format.
- If no end time, set endTime to null.
- Return ONLY the JSON object.`;

  const parts = [];

  if (text && text.trim()) {
    parts.push({ text: `Extract event from this WhatsApp message:\n\n"${text}"` });
  }

  if (imageBase64) {
    const match = imageBase64.match(/^data:(image\/\w+);base64,(.+)$/);
    if (match) {
      parts.push({ inlineData: { mimeType: match[1], data: match[2] } });
      if (!text || !text.trim()) {
        parts.push({ text: 'Extract event details from this image.' });
      }
    }
  }

  if (parts.length === 0) {
    throw new Error('No content to analyze.');
  }

  const url = `${API_BASE}/${MODEL}:generateContent?key=${apiKey}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents: [{ parts }],
      generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
    })
  });

  if (!response.ok) {
    if (response.status === 400 || response.status === 403) throw new Error('Invalid API key. Check settings.');
    if (response.status === 429) throw new Error('Rate limit reached. Try again in a minute.');
    throw new Error(`API error: ${response.status}`);
  }

  const data = await response.json();
  const resultText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!resultText) throw new Error('No response from AI. Try again.');

  const event = JSON.parse(resultText);
  if (!event.found) throw new Error('No event detected in this message.');
  return event;
}

// -- Populate review form --------------------------
function populateReviewForm(event) {
  els.eventTitle.value = event.title || '';
  els.eventDate.value = event.date || '';
  els.eventStartTime.value = event.startTime || '';
  els.eventEndTime.value = event.endTime || '';
  els.eventLocation.value = event.location || '';
  els.eventDescription.value = event.description || '';
  els.allDay.checked = event.isAllDay || false;
  els.timeFields.classList.toggle('hidden', event.isAllDay);
}

// -- Calendar URL builders -------------------------
function getFormData() {
  return {
    title: els.eventTitle.value,
    date: els.eventDate.value,
    startTime: els.eventStartTime.value,
    endTime: els.eventEndTime.value,
    location: els.eventLocation.value,
    description: els.eventDescription.value,
    isAllDay: els.allDay.checked
  };
}

function buildGoogleUrl(ev) {
  const p = new URLSearchParams();
  p.set('action', 'TEMPLATE');
  p.set('text', ev.title || 'Event');

  if (ev.isAllDay || !ev.startTime) {
    const d = (ev.date || '').replace(/-/g, '');
    const next = getNextDay(ev.date).replace(/-/g, '');
    p.set('dates', `${d}/${next}`);
  } else {
    const s = (ev.date || '').replace(/-/g, '') + 'T' + (ev.startTime || '00:00').replace(/:/g, '') + '00';
    const endT = ev.endTime || addHour(ev.startTime);
    const e = (ev.date || '').replace(/-/g, '') + 'T' + endT.replace(/:/g, '') + '00';
    p.set('dates', `${s}/${e}`);
  }

  if (ev.location) p.set('location', ev.location);
  if (ev.description) p.set('details', ev.description);

  try { p.set('ctz', Intl.DateTimeFormat().resolvedOptions().timeZone); } catch {}

  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}

function buildOutlookUrl(ev) {
  const p = new URLSearchParams();
  p.set('rru', 'addevent');
  p.set('subject', ev.title || 'Event');

  if (ev.isAllDay || !ev.startTime) {
    p.set('allday', 'true');
    p.set('startdt', ev.date || '');
    p.set('enddt', ev.date || '');
  } else {
    p.set('startdt', `${ev.date}T${ev.startTime}:00`);
    const endT = ev.endTime || addHour(ev.startTime);
    p.set('enddt', `${ev.date}T${endT}:00`);
  }

  if (ev.location) p.set('location', ev.location);
  if (ev.description) p.set('body', ev.description);

  return `https://outlook.live.com/calendar/0/action/compose?${p.toString()}`;
}

function addHour(t) {
  const [h, m] = (t || '00:00').split(':').map(Number);
  return `${String((h + 1) % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getNextDay(d) {
  if (!d) return '';
  const dt = new Date(d);
  dt.setDate(dt.getDate() + 1);
  return dt.toISOString().split('T')[0];
}

// -- Event listeners -------------------------------
els.settingsBtn.addEventListener('click', () => {
  chrome.runtime.openOptionsPage();
});

els.extractBtn.addEventListener('click', doExtract);
els.retryBtn.addEventListener('click', doExtract);

els.allDay.addEventListener('change', () => {
  els.timeFields.classList.toggle('hidden', els.allDay.checked);
});

els.addGoogleCal.addEventListener('click', () => {
  const ev = getFormData();
  const url = buildGoogleUrl(ev);
  chrome.tabs.create({ url });
  showScreen('success');
});

els.addOutlookCal.addEventListener('click', () => {
  const ev = getFormData();
  const url = buildOutlookUrl(ev);
  chrome.tabs.create({ url });
  showScreen('success');
});

els.backBtn.addEventListener('click', () => {
  showScreen('capture');
  if (pendingData) {
    showCapture('content');
  } else {
    showCapture('empty');
  }
});

els.newExtractBtn.addEventListener('click', () => {
  pendingData = null;
  chrome.storage.session.remove('pendingEvent').catch(() => {
    chrome.storage.local.remove('pendingEvent');
  });
  showScreen('capture');
  showCapture('empty');
});

// -- Start -----------------------------------------
init();
