export function clampScore(value) {
  return Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
}

export function normalizeText(input) {
  return String(input || "")
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=_`~()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function validateUserInput(input) {
  const text = String(input || "").trim();
  if (!text) {
    return { valid: false, error: "Enter text or emojis first." };
  }
  if (text.length > 1200) {
    return { valid: false, error: "Please keep input under 1,200 characters." };
  }
  return { valid: true, value: text };
}

export function debounce(fn, delay = 650) {
  let timer;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), delay);
  };
}

export function safeJsonParse(value, fallback = null) {
  try {
    if (typeof value === "object" && value !== null) return value;
    return JSON.parse(value);
  } catch {
    const match = String(value || "").match(/\{[\s\S]*\}/);
    if (!match) return fallback;
    try {
      return JSON.parse(match[0]);
    } catch {
      return fallback;
    }
  }
}

export function createMemoryCache(limit = 40) {
  const cache = new Map();
  return {
    get(key) {
      return cache.get(key);
    },
    set(key, value) {
      if (cache.has(key)) cache.delete(key);
      cache.set(key, value);
      while (cache.size > limit) {
        cache.delete(cache.keys().next().value);
      }
    },
  };
}
