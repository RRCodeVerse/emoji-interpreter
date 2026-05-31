import { STORAGE_KEYS, storageService } from "./storageService.js";

const VIEW_MODES = ["interpreter", "analyzer", "dictionary"];

const DEFAULT_SESSION = {
  lastMode: "interpreter",
  lastInput: "",
  interpreterMode: "text",
  preferredEmotionStyle: "detailed",
};

function normalizeSession(data = {}) {
  const lastMode = VIEW_MODES.includes(data.lastMode) ? data.lastMode : DEFAULT_SESSION.lastMode;
  const interpreterMode = ["text", "emoji"].includes(data.interpreterMode)
    ? data.interpreterMode
    : DEFAULT_SESSION.interpreterMode;
  const preferredEmotionStyle = ["minimal", "detailed"].includes(data.preferredEmotionStyle)
    ? data.preferredEmotionStyle
    : DEFAULT_SESSION.preferredEmotionStyle;

  return {
    lastMode,
    lastInput: String(data.lastInput || ""),
    interpreterMode,
    preferredEmotionStyle,
  };
}

export function saveSession(data) {
  const currentSession = getSession();
  const nextSession = normalizeSession({
    ...currentSession,
    ...data,
  });

  storageService.set(STORAGE_KEYS.SESSION, nextSession);
  return nextSession;
}

export function getSession() {
  const session = storageService.get(STORAGE_KEYS.SESSION);
  return normalizeSession(session && typeof session === "object" ? session : DEFAULT_SESSION);
}

export function clearSession() {
  return storageService.remove(STORAGE_KEYS.SESSION);
}
