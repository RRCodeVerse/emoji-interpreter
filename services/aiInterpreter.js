import {
  blockGemini,
  buildLimitMessage,
  getGeminiBlockedMs,
  isGeminiBlocked,
  isRateLimitError,
  parseRetryAfterMs,
  shouldSkipGeminiApi,
} from "../utils/geminiQuota.js";
import { validateUserInput } from "../utils/helpers.js";
import { fallbackInterpret } from "./fallbackEngine.js";
import { generateGeminiJson } from "./geminiClient.js";
import { getCachedResponse, setCachedResponse } from "./responseCache.js";

const SYSTEM_INSTRUCTION =
  "You are an AI emotion and emoji interpreter. Analyze text deeply and return structured JSON only.";

function normalizeInterpreterResponse(parsed, userText) {
  if (!parsed || typeof parsed !== "object") return fallbackInterpret(userText);
  const emojiSequence = Array.isArray(parsed.emojiSequence)
    ? parsed.emojiSequence.filter(Boolean).map(String).slice(0, 8)
    : [];

  return {
    primaryEmotion: String(parsed.primaryEmotion || "neutral").toLowerCase(),
    secondaryEmotions: Array.isArray(parsed.secondaryEmotions)
      ? parsed.secondaryEmotions.map((emotion) => String(emotion).toLowerCase()).slice(0, 6)
      : [],
    emojiSequence: emojiSequence.length ? emojiSequence : fallbackInterpret(userText).emojiSequence,
    confidence: Math.max(0, Math.min(100, Number(parsed.confidence) || 50)),
    explanation: String(parsed.explanation || "AI generated a contextual emoji interpretation."),
    fallback: false,
  };
}

function interpretFallback(userText, notice) {
  return {
    ...fallbackInterpret(userText),
    fallback: true,
    ...(notice ? { notice } : {}),
  };
}

function canCallGemini() {
  return !shouldSkipGeminiApi() && !isGeminiBlocked();
}

export async function interpretWithAI(userText, options = {}) {
  const validation = validateUserInput(userText);
  if (!validation.valid) return { ...fallbackInterpret(userText), error: validation.error };

  const cacheKey = `interpret:${options.mode || "text"}:${validation.value}`;
  if (canCallGemini()) {
    const cached = getCachedResponse(cacheKey);
    if (cached) return cached;
  }

  if (shouldSkipGeminiApi()) {
    return interpretFallback(validation.value, "Gemini API skipped (GEMINI_USE_FALLBACK is enabled).");
  }

  if (isGeminiBlocked()) {
    return interpretFallback(
      validation.value,
      buildLimitMessage({ blockedMs: getGeminiBlockedMs() }),
    );
  }

  try {
    const parsed = await generateGeminiJson({
      systemInstruction: SYSTEM_INSTRUCTION,
      userText: validation.value,
      schemaHint: '{"primaryEmotion":"","secondaryEmotions":[],"emojiSequence":[],"confidence":0,"explanation":""}',
    });
    const result = normalizeInterpreterResponse(parsed, validation.value);
    setCachedResponse(cacheKey, result);
    return result;
  } catch (error) {
    const message = error.message || "AI request failed.";
    if (isRateLimitError(message)) {
      blockGemini(parseRetryAfterMs(message));
      return interpretFallback(
        validation.value,
        buildLimitMessage({ blockedMs: getGeminiBlockedMs() }),
      );
    }
    return interpretFallback(validation.value, "AI unavailable. Using offline interpreter.");
  }
}
