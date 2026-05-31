import { STORAGE_KEYS, storageService } from "./storageService.js";

function normalizeFavorite(entry) {
  return {
    id: entry.id || Date.now(),
    inputText: String(entry.inputText || ""),
    emojiOutput: Array.isArray(entry.emojiOutput) ? entry.emojiOutput : [],
    createdAt: entry.createdAt || new Date().toISOString(),
  };
}

export function getFavorites() {
  const favorites = storageService.get(STORAGE_KEYS.FAVORITES);
  return Array.isArray(favorites) ? favorites : [];
}

export function addFavorite(entry) {
  const nextFavorite = normalizeFavorite(entry);
  const currentFavorites = getFavorites();
  const nextFavorites = [
    nextFavorite,
    ...currentFavorites.filter((item) => item.id !== nextFavorite.id),
  ];

  storageService.set(STORAGE_KEYS.FAVORITES, nextFavorites);
  return nextFavorite;
}

export function removeFavorite(id) {
  const nextFavorites = getFavorites().filter((item) => String(item.id) !== String(id));
  storageService.set(STORAGE_KEYS.FAVORITES, nextFavorites);
  return nextFavorites;
}

export function clearFavorites() {
  return storageService.set(STORAGE_KEYS.FAVORITES, []);
}
