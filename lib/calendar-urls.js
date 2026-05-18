/**
 * Calendar URL builders - no API keys needed!
 * Opens pre-filled event creation pages in Google Calendar or Outlook.
 */

/**
 * Build a Google Calendar event creation URL
 * @param {Object} event - Parsed event data
 * @param {string} event.title
 * @param {string} event.date - YYYY-MM-DD
 * @param {string} event.startTime - HH:MM (24h)
 * @param {string} event.endTime - HH:MM (24h)
 * @param {string} event.location
 * @param {string} event.description
 * @param {boolean} event.isAllDay
 * @returns {string} Google Calendar URL
 */
export function buildGoogleCalendarUrl(event) {
  const base = 'https://calendar.google.com/calendar/render';
  const params = new URLSearchParams();
  params.set('action', 'TEMPLATE');
  params.set('text', event.title || 'Event');

  if (event.isAllDay || !event.startTime) {
    // All-day event: dates format = YYYYMMDD/YYYYMMDD
    const dateClean = (event.date || '').replace(/-/g, '');
    // End date for all-day is next day
    const endDate = getNextDay(event.date);
    const endClean = endDate.replace(/-/g, '');
    params.set('dates', `${dateClean}/${endClean}`);
  } else {
    const start = formatGoogleDateTime(event.date, event.startTime);
    const endTime = event.endTime || addOneHour(event.startTime);
    const end = formatGoogleDateTime(event.date, endTime);
    params.set('dates', `${start}/${end}`);
  }

  if (event.location) {
    params.set('location', event.location);
  }
  if (event.description) {
    params.set('details', event.description);
  }

  // Pass timezone
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  params.set('ctz', tz);

  return `${base}?${params.toString()}`;
}

/**
 * Build a Microsoft Outlook (web) event creation URL
 * Supports both outlook.live.com (personal) and outlook.office.com (work)
 */
export function buildOutlookCalendarUrl(event, isWork = false) {
  const domain = isWork
    ? 'https://outlook.office.com'
    : 'https://outlook.live.com';
  const base = `${domain}/calendar/0/action/compose`;
  const params = new URLSearchParams();

  params.set('subject', event.title || 'Event');
  params.set('rru', 'addevent');

  if (event.isAllDay || !event.startTime) {
    params.set('allday', 'true');
    params.set('startdt', event.date || '');
    params.set('enddt', event.date || '');
  } else {
    const startDt = `${event.date}T${event.startTime}:00`;
    const endTime = event.endTime || addOneHour(event.startTime);
    const endDt = `${event.date}T${endTime}:00`;
    params.set('startdt', startDt);
    params.set('enddt', endDt);
  }

  if (event.location) {
    params.set('location', event.location);
  }
  if (event.description) {
    params.set('body', event.description);
  }

  return `${base}?${params.toString()}`;
}

// -- Helpers ------------------------------------------

function formatGoogleDateTime(dateStr, timeStr) {
  // "2026-05-20", "14:00" → "20260520T140000"
  const d = (dateStr || '').replace(/-/g, '');
  const t = (timeStr || '00:00').replace(/:/g, '') + '00';
  return `${d}T${t}`;
}

function addOneHour(timeStr) {
  const [h, m] = (timeStr || '00:00').split(':').map(Number);
  const newH = (h + 1) % 24;
  return `${String(newH).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function getNextDay(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  d.setDate(d.getDate() + 1);
  return d.toISOString().split('T')[0];
}
