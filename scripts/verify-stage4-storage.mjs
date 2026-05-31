/**
 * Verifies Stage 4 localStorage persistence (history, favorites, session).
 * Run: node scripts/verify-stage4-storage.mjs
 */

import { STORAGE_KEYS, storageService } from "../utils/storageService.js";
import { addHistory, getHistory, clearHistory } from "../utils/historyManager.js";
import { addFavorite, getFavorites, clearFavorites } from "../utils/favoritesManager.js";
import { getSession, saveSession, clearSession } from "../utils/sessionManager.js";

const store = new Map();

globalThis.window = {
  localStorage: {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  },
};

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

clearHistory();
clearFavorites();
clearSession();

addHistory({
  inputText: "hello persistence",
  emojiOutput: ["😊", "✨"],
  emotionResult: { primaryEmotion: "happiness", explanation: "test", fallback: false },
  confidence: 88,
});

addFavorite({
  inputText: "hello persistence",
  emojiOutput: ["😊", "✨"],
});

saveSession({
  lastMode: "dictionary",
  lastInput: "restored input",
  interpreterMode: "emoji",
});

assert(getHistory().length === 1, "history should contain one item");
assert(getHistory()[0].inputText === "hello persistence", "history input should persist");
assert(getFavorites().length === 1, "favorites should contain one item");
assert(getFavorites()[0].emojiOutput.join(" ") === "😊 ✨", "favorite emojis should persist");

const session = getSession();
assert(session.lastMode === "dictionary", "session lastMode should persist");
assert(session.lastInput === "restored input", "session lastInput should persist");
assert(session.interpreterMode === "emoji", "session interpreterMode should persist");

assert(store.has(STORAGE_KEYS.HISTORY), "history key should be in storage");
assert(store.has(STORAGE_KEYS.FAVORITES), "favorites key should be in storage");
assert(store.has(STORAGE_KEYS.SESSION), "session key should be in storage");

console.log("Stage 4 localStorage verification passed.");
