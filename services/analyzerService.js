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
import { fallbackAnalyze } from "./fallbackEngine.js";
import { generateGeminiJson } from "./geminiClient.js";
import { getCachedResponse, setCachedResponse } from "./responseCache.js";

const SYSTEM_INSTRUCTION =
  "You are an AI emotion analyzer. Analyze text deeply and return structured JSON only. Do not generate emojis.";

function normalizeAnalyzerResponse(parsed, userText) {
  if (!parsed || typeof parsed !== "object") return fallbackAnalyze(userText);
  return {
    emotionBreakdown:
      parsed.emotionBreakdown && typeof parsed.emotionBreakdown === "object"
        ? parsed.emotionBreakdown
        : fallbackAnalyze(userText).emotionBreakdown,
    confidence: Math.max(0, Math.min(100, Number(parsed.confidence) || 50)),
    summary: String(parsed.summary || "AI generated an emotional tone analysis."),
    fallback: false,
  };
}

function analyzeFallback(userText, notice) {
  return {
    ...fallbackAnalyze(userText),
    fallback: true,
    ...(notice ? { notice } : {}),
  };
}

function canCallGemini() {
  return !shouldSkipGeminiApi() && !isGeminiBlocked();
}

export async function analyzeWithAI(userText) {
  const validation = validateUserInput(userText);
  if (!validation.valid) return { ...fallbackAnalyze(userText), error: validation.error };

  const cacheKey = `analyze:${validation.value}`;
  if (canCallGemini()) {
    const cached = getCachedResponse(cacheKey);
    if (cached) return cached;
  }

  if (shouldSkipGeminiApi()) {
    return analyzeFallback(validation.value, "Gemini API skipped (GEMINI_USE_FALLBACK is enabled).");
  }

  if (isGeminiBlocked()) {
    return analyzeFallback(
      validation.value,
      buildLimitMessage({ blockedMs: getGeminiBlockedMs() }),
    );
  }

  try {
    const parsed = await generateGeminiJson({
      systemInstruction: SYSTEM_INSTRUCTION,
      userText: validation.value,
      schemaHint: '{"emotionBreakdown":{},"confidence":0,"summary":""}',
    });
    const result = normalizeAnalyzerResponse(parsed, validation.value);
    setCachedResponse(cacheKey, result);
    return result;
  } catch (error) {
    const message = error.message || "AI request failed.";
    if (isRateLimitError(message)) {
      blockGemini(parseRetryAfterMs(message));
      return analyzeFallback(
        validation.value,
        buildLimitMessage({ blockedMs: getGeminiBlockedMs() }),
      );
    }
    return analyzeFallback(validation.value, "AI unavailable. Using offline analyzer.");
  }
}
