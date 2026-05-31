/** Detect Gemini quota / rate-limit errors from API messages. */
export function isRateLimitError(message = "") {
  const text = String(message).toLowerCase();
  return (
    text.includes("quota") ||
    text.includes("rate limit") ||
    text.includes("rate-limit") ||
    text.includes("resource_exhausted") ||
    text.includes("too many requests") ||
    text.includes("429")
  );
}

/** Parse "Please retry in 56.86s" from Gemini error text. */
export function parseRetryAfterMs(message = "") {
  const match = String(message).match(/retry in ([\d.]+)\s*s/i);
  if (match) return Math.ceil(Number(match[1]) * 1000);
  return 60_000;
}

let blockedUntil = 0;

export function isGeminiBlocked() {
  return Date.now() < blockedUntil;
}

export function blockGemini(retryAfterMs) {
  blockedUntil = Math.max(blockedUntil, Date.now() + retryAfterMs);
}

export function getGeminiBlockedMs() {
  return Math.max(0, blockedUntil - Date.now());
}

export function formatRetryHint(blockedMs) {
  if (!blockedMs) return "";
  const seconds = Math.ceil(blockedMs / 1000);
  if (seconds < 90) return `Retry AI in ~${seconds}s.`;
  const minutes = Math.ceil(seconds / 60);
  return `Retry AI in ~${minutes} min.`;
}

export function shouldSkipGeminiApi() {
  if (typeof process === "undefined") return false;
  const flag = String(process.env.GEMINI_USE_FALLBACK || "").toLowerCase();
  return flag === "1" || flag === "true" || flag === "yes";
}

/** Snapshot for API + UI (banner, countdown). */
export function getGeminiStatus() {
  const useFallbackOnly = shouldSkipGeminiApi();
  const blockedMs = getGeminiBlockedMs();
  const limited = useFallbackOnly || isGeminiBlocked();

  return {
    available: !limited,
    limited,
    useFallbackOnly,
    retryInSeconds: blockedMs ? Math.ceil(blockedMs / 1000) : 0,
    message: buildLimitMessage({ useFallbackOnly, blockedMs }),
  };
}

export function buildLimitMessage({ useFallbackOnly, blockedMs } = {}) {
  if (useFallbackOnly) {
    return "AI is disabled (GEMINI_USE_FALLBACK). The offline engine is active.";
  }
  if (blockedMs > 0) {
    return `Gemini free-tier limit reached. Offline engine active. ${formatRetryHint(blockedMs)}`;
  }
  return "";
}
