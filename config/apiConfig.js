function env(name, fallback = "") {
  if (typeof process !== "undefined" && process.env) {
    return process.env[name] || fallback;
  }
  return fallback;
}

export const API_CONFIG = {
  BASE_URL: "https://generativelanguage.googleapis.com/v1beta",
  MODEL_NAME: env("GEMINI_MODEL", "gemini-2.5-flash"),
  FALLBACK_MODEL: env("GEMINI_FALLBACK_MODEL", "gemini-2.0-flash"),
  TIMEOUT_MS: 18000,
  LOCAL_API_BASE: "",
};

export function getApiKey() {
  return env("GEMINI_API_KEY", "");
}
