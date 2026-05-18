/**
 * Gemini Flash API client for event extraction
 * Handles text-only, image-only, and text+image multimodal extraction
 */

const GEMINI_MODEL = 'gemini-2.5-flash';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const SYSTEM_PROMPT = `You are an event extraction assistant. Analyze the provided text and/or image from a WhatsApp message and extract event details.

Return a JSON object with EXACTLY these fields:
{
  "found": true/false,
  "title": "Event title/name",
  "date": "YYYY-MM-DD format",
  "startTime": "HH:MM in 24-hour format or null if not specified",
  "endTime": "HH:MM in 24-hour format or null if not specified",
  "location": "Event location/venue or null",
  "description": "Brief description or additional details",
  "isAllDay": true/false
}

Rules:
- If no event is found, set "found" to false and leave other fields as empty strings/null.
- If the year is not specified, assume the upcoming occurrence of that date.
- If only a day name is given (e.g., "this Friday"), calculate the actual date. Today is ${new Date().toISOString().split('T')[0]}.
- If time is in 12-hour format, convert to 24-hour.
- If no end time is given, set endTime to null (the app will default to +1 hour).
- Extract location info like addresses, venue names, room numbers.
- For the description, include any extra details like dress code, what to bring, agenda items, RSVP info.
- Return ONLY the JSON object, no other text.`;

/**
 * Extract event data from text and/or image using Gemini Flash
 * @param {string} apiKey - Gemini API key
 * @param {string} text - Message text (can be empty)
 * @param {string|null} imageBase64 - Base64-encoded image data URI (can be null)
 * @returns {Promise<Object>} Parsed event object
 */
export async function extractEvent(apiKey, text, imageBase64) {
  if (!apiKey) {
    throw new Error('Gemini API key not configured. Go to extension settings to add your key.');
  }

  const parts = [];

  // Add text part
  if (text && text.trim()) {
    parts.push({
      text: `Extract event details from this WhatsApp message:\n\n"${text}"`
    });
  }

  // Add image part
  if (imageBase64) {
    // imageBase64 format: "data:image/jpeg;base64,/9j/4AAQ..."
    const match = imageBase64.match(/^data:(image\/\w+);base64,(.+)$/);
    if (match) {
      parts.push({
        inlineData: {
          mimeType: match[1],
          data: match[2]
        }
      });
      if (!text || !text.trim()) {
        parts.push({
          text: 'Extract event details from this image. Look for event names, dates, times, locations, and any other relevant details.'
        });
      }
    }
  }

  if (parts.length === 0) {
    throw new Error('No content to analyze. Please select a message with text or an image.');
  }

  const url = `${API_BASE}/${GEMINI_MODEL}:generateContent?key=${apiKey}`;

  const body = {
    system_instruction: {
      parts: [{ text: SYSTEM_PROMPT }]
    },
    contents: [{
      parts: parts
    }],
    generationConfig: {
      responseMimeType: 'application/json',
      temperature: 0.1
    }
  };

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({}));
    if (response.status === 400) {
      throw new Error('Invalid API key. Please check your Gemini API key in settings.');
    }
    if (response.status === 429) {
      throw new Error('Rate limit reached. Please try again in a minute.');
    }
    throw new Error(err?.error?.message || `Gemini API error: ${response.status}`);
  }

  const data = await response.json();

  // Extract the text content from Gemini response
  const resultText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!resultText) {
    throw new Error('No response from Gemini. Please try again.');
  }

  try {
    const event = JSON.parse(resultText);
    if (!event.found) {
      throw new Error('No event detected in this message. Try selecting a message that contains event details like dates, times, or locations.');
    }
    return event;
  } catch (e) {
    if (e.message.includes('No event detected')) throw e;
    throw new Error('Failed to parse AI response. Please try again.');
  }
}
