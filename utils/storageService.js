export const STORAGE_KEYS = {
  HISTORY: "emoji_history",
  FAVORITES: "emoji_favorites",
  SESSION: "emoji_session",
};

function isStorageAvailable() {
  try {
    return typeof window !== "undefined" && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

export const storageService = {
  get(key) {
    if (!isStorageAvailable()) return null;

    try {
      const rawValue = window.localStorage.getItem(key);
      if (rawValue === null) return null;
      return JSON.parse(rawValue);
    } catch {
      return null;
    }
  },

  set(key, value) {
    if (!isStorageAvailable()) return false;

    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },

  remove(key) {
    if (!isStorageAvailable()) return false;

    try {
      window.localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  },

  clearAll() {
    if (!isStorageAvailable()) return false;

    try {
      Object.values(STORAGE_KEYS).forEach((key) => {
        window.localStorage.removeItem(key);
      });
      return true;
    } catch {
      return false;
    }
  },
};
