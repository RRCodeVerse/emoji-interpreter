const cache = new Map();
const MAX_ENTRIES = 80;

export function getCachedResponse(key) {
  const value = cache.get(key);
  if (!value || value.fallback) return null;
  return value;
}

export function setCachedResponse(key, value) {
  if (!value || value.fallback) return;
  if (cache.has(key)) cache.delete(key);
  cache.set(key, value);
  while (cache.size > MAX_ENTRIES) {
    cache.delete(cache.keys().next().value);
  }
}
