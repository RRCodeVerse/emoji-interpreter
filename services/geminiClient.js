import { API_CONFIG, getApiKey } from "../config/apiConfig.js";
import { isRateLimitError } from "../utils/geminiQuota.js";
import { safeJsonParse } from "../utils/helpers.js";

function withTimeout(ms) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), ms);
  return { controller, timeout };
}

export function hasGeminiKey() {
  const apiKey = getApiKey();
  return Boolean(apiKey && apiKey !== "your_key_here");
}

async function requestGeminiModel(modelName, { systemInstruction, userText, schemaHint }) {
  const apiKey = getApiKey();
  const { controller, timeout } = withTimeout(API_CONFIG.TIMEOUT_MS);
  const endpoint = `${API_CONFIG.BASE_URL}/models/${modelName}:generateContent`;

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemInstruction }],
        },
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `USER INPUT:\n${userText}\n\nReturn ONLY JSON in this exact shape: ${schemaHint}`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.25,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      const errorPayload = await response.json().catch(() => null);
      const apiMessage = errorPayload?.error?.message || `Gemini request failed: ${response.status}`;
      throw new Error(apiMessage);
    }

    const payload = await response.json();
    const content = payload.candidates?.[0]?.content?.parts?.map((part) => part.text || "").join("") || "";
    return safeJsonParse(content);
  } finally {
    clearTimeout(timeout);
  }
}

export async function generateGeminiJson({ systemInstruction, userText, schemaHint }) {
  if (!hasGeminiKey()) {
    throw new Error("Gemini API key is missing or still set to your_key_here. Add GEMINI_API_KEY to .env and restart npm start.");
  }

  const models = [API_CONFIG.MODEL_NAME, API_CONFIG.FALLBACK_MODEL].filter(
    (model, index, list) => model && list.indexOf(model) === index,
  );

  let lastError = null;
  for (const modelName of models) {
    try {
      return await requestGeminiModel(modelName, { systemInstruction, userText, schemaHint });
    } catch (error) {
      lastError = error;
      const canTryFallback =
        modelName === API_CONFIG.MODEL_NAME &&
        models.length > 1 &&
        isRateLimitError(error.message || "");
      if (!canTryFallback) break;
    }
  }

  throw lastError || new Error("Gemini request failed.");
}
