import { STORAGE_KEYS, storageService } from "./storageService.js";

const MAX_HISTORY_ITEMS = 50;

function normalizeHistoryItem(entry) {
  const createdAt = entry.createdAt || new Date().toISOString();

  return {
    id: entry.id || Date.now(),
    inputText: String(entry.inputText || ""),
    emojiOutput: Array.isArray(entry.emojiOutput) ? entry.emojiOutput : [],
    emotionResult: entry.emotionResult && typeof entry.emotionResult === "object" ? entry.emotionResult : {},
    confidence: Number(entry.confidence) || 0,
    createdAt,
  };
}

export function getHistory() {
  const history = storageService.get(STORAGE_KEYS.HISTORY);
  return Array.isArray(history) ? history : [];
}

export function addHistory(entry) {
  const nextItem = normalizeHistoryItem(entry);
  const currentHistory = getHistory();
  const nextHistory = [
    nextItem,
    ...currentHistory.filter((item) => item.id !== nextItem.id),
  ].slice(0, MAX_HISTORY_ITEMS);

  storageService.set(STORAGE_KEYS.HISTORY, nextHistory);
  return nextItem;
}

export function clearHistory() {
  return storageService.set(STORAGE_KEYS.HISTORY, []);
}

export function deleteHistoryItem(id) {
  const nextHistory = getHistory().filter((item) => String(item.id) !== String(id));
  storageService.set(STORAGE_KEYS.HISTORY, nextHistory);
  return nextHistory;
}
