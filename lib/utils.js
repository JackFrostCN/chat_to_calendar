/**
 * Utility functions for the WhatsApp Event to Calendar extension
 */

/**
 * Convert a blob URL to a base64 data URI
 * Must be called from the content script context (same origin as blob)
 */
export async function blobUrlToBase64(blobUrl) {
  try {
    const response = await fetch(blobUrl);
    const blob = await response.blob();
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch (err) {
    console.error('[WA2Cal] Failed to convert blob URL:', err);
    return null;
  }
}

/**
 * Format a date string for calendar URLs
 * Input: "2026-05-20", "14:00" → Output: "20260520T140000"
 */
export function formatDateTimeForCal(dateStr, timeStr) {
  if (!dateStr) return '';
  const clean = dateStr.replace(/-/g, '');
  if (timeStr) {
    const cleanTime = timeStr.replace(/:/g, '') + '00';
    return `${clean}T${cleanTime}`;
  }
  return clean;
}

/**
 * Format date for Microsoft Outlook URL
 * Input: "2026-05-20", "14:00" → Output: "2026-05-20T14:00:00"
 */
export function formatDateTimeForOutlook(dateStr, timeStr) {
  if (!dateStr) return '';
  if (timeStr) {
    return `${dateStr}T${timeStr}:00`;
  }
  return `${dateStr}T00:00:00`;
}

/**
 * Get the user's timezone string (e.g., "Asia/Kolkata")
 */
export function getUserTimezone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/**
 * Simple debounce utility
 */
export function debounce(fn, delay) {
  let timer;
  return function (...args) {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), delay);
  };
}

/**
 * Sanitize text for URL parameters
 */
export function encodeForUrl(text) {
  return encodeURIComponent(text || '');
}

/**
 * Generate a unique ID
 */
export function uid() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}
