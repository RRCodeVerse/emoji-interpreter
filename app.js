import { setAnalyzerError, setAnalyzerLoading } from "./components/analyzer.js";
import { createFavoritesPanel } from "./components/favoritesPanel.js";
import { filterDictionary } from "./components/emojiDictionary.js";
import { createHistoryPanel } from "./components/historyPanel.js";
import { setInterpreterError, setInterpreterLoading } from "./components/interpreter.js";
import { API_CONFIG } from "./config/apiConfig.js";
import { addFavorite } from "./utils/favoritesManager.js";
import { createMemoryCache, validateUserInput } from "./utils/helpers.js";
import { addHistory } from "./utils/historyManager.js";
import { getSession, saveSession } from "./utils/sessionManager.js";
import { EMOJI_CATALOG as emojiData } from "./data/emojiCatalog.js";
import { emojiToTwemojiCode, emotionAccent, emotionList } from "./utils/emotionMapper.js";

const TWEMOJI_BASE = "https://cdn.jsdelivr.net/gh/twitter/twemoji@14.0.2/assets/svg/";
const CLIENT_VERSION = "1.1.0";

const state = {
  view: "interpreter",
  mode: "text",
  category: "All",
  dictionarySearch: "",
  latestSuggestionPool: [],
  lastInterpretation: null,
};

const restoredSession = getSession();

const cache = createMemoryCache(50);
const pendingRequests = new Map();

const elements = {
  viewLinks: document.querySelectorAll("[data-view-link]"),
  views: {
    interpreter: document.querySelector("#interpreterView"),
    analyzer: document.querySelector("#analyzerView"),
    dictionary: document.querySelector("#dictionaryView"),
  },
  sidebarView: document.querySelector("#sidebarView"),
  modeButtons: document.querySelectorAll(".mode-button"),
  input: document.querySelector("#messageInput"),
  analyzerInput: document.querySelector("#analyzerInput"),
  inputLabel: document.querySelector("#inputLabel"),
  resultBlock: document.querySelector(".result-block"),
  thinkingIndicator: document.querySelector("#thinkingIndicator"),
  errorBox: document.querySelector("#errorBox"),
  resultTitle: document.querySelector("#resultTitle"),
  emojiSequence: document.querySelector("#emojiSequence"),
  structuredResult: document.querySelector("#structuredResult"),
  interpretationText: document.querySelector("#interpretationText"),
  emotionBars: document.querySelector("#emotionBars"),
  primaryTone: document.querySelector("#primaryTone"),
  analyzerPanel: document.querySelector("#analyzerView .interpreter-panel"),
  analyzerThinking: document.querySelector("#analyzerThinking"),
  analyzerError: document.querySelector("#analyzerError"),
  analyzerConfidence: document.querySelector("#analyzerConfidence"),
  analyzerSummary: document.querySelector("#analyzerSummary"),
  suggestionGrid: document.querySelector("#suggestionGrid"),
  categoryTabs: document.querySelector("#categoryTabs"),
  dictionaryGrid: document.querySelector("#dictionaryGrid"),
  dictionarySearch: document.querySelector("#dictionarySearch"),
  toast: document.querySelector("#toast"),
  historyPanelRoot: document.querySelector("#historyPanelRoot"),
  favoritesPanelRoot: document.querySelector("#favoritesPanelRoot"),
  geminiLimitBanner: document.querySelector("#geminiLimitBanner"),
  geminiLimitMessage: document.querySelector("#geminiLimitMessage"),
  geminiLimitCountdown: document.querySelector("#geminiLimitCountdown"),
  appVersion: document.querySelector("#appVersion"),
};

let geminiQuotaPollTimer = null;

function applyInterpreterMode(mode) {
  state.mode = mode === "emoji" ? "emoji" : "text";
  elements.modeButtons.forEach((button) => {
    button.classList.toggle("active", button.dataset.mode === state.mode);
  });
  elements.inputLabel.textContent = state.mode === "text" ? "Message" : "Emoji sequence";
  elements.input.placeholder =
    state.mode === "text"
      ? "I don't know what will happen tomorrow but I feel hopeful"
      : "🐶❤️🏠";
}

function restoreInterpretationFromHistory(item) {
  const emojis = Array.isArray(item.emojiOutput) ? item.emojiOutput : [];
  const emotion = item.emotionResult && typeof item.emotionResult === "object" ? item.emotionResult : {};

  elements.input.value = item.inputText || "";
  state.latestSuggestionPool = emojis;
  state.lastInterpretation = {
    inputText: item.inputText || "",
    emojiOutput: emojis,
  };
  elements.resultTitle.textContent = emotion.fallback ? "Fallback emoji sequence" : "AI emoji sequence";
  renderSequence(emojis);
  renderStructuredResult({
    primaryEmotion: emotion.primaryEmotion,
    secondaryEmotions: emotion.secondaryEmotions || [],
    confidence: item.confidence,
    fallback: Boolean(emotion.fallback),
  });
  renderSuggestions(emojis);
  elements.emojiSequence.dataset.copyValue = emojis.join(" ");
  elements.interpretationText.textContent = emotion.explanation || "";
  setInterpreterError(elements, "");
  saveSession({ lastMode: "interpreter", lastInput: elements.input.value });
}

const historyPanel = createHistoryPanel({
  root: elements.historyPanelRoot,
  onReload: (item) => {
    if (state.view !== "interpreter") switchView("interpreter");
    if (Array.isArray(item.emojiOutput) && item.emojiOutput.length) {
      restoreInterpretationFromHistory(item);
      return;
    }
    elements.input.value = item.inputText || "";
    saveSession({ lastMode: "interpreter", lastInput: elements.input.value });
    updateInterpreter();
  },
  onCopy: () => showToast("Copied"),
});

const favoritesPanel = createFavoritesPanel({
  root: elements.favoritesPanelRoot,
  onCopy: () => showToast("Copied"),
});

function titleCase(value) {
  return String(value || "neutral").charAt(0).toUpperCase() + String(value || "neutral").slice(1);
}

function emojiImageSrc(emoji) {
  return `${TWEMOJI_BASE}${emojiToTwemojiCode(emoji)}.svg`;
}

function renderEmojiImage(emoji, className = "emoji-img") {
  return `<img class="${className}" src="${emojiImageSrc(emoji)}" alt="${emoji}" loading="lazy" />`;
}

function findEmojiMeta(emoji) {
  return emojiData.find((item) => item.emoji === emoji) || {
    emoji,
    name: "AI selected emoji",
    usage: "Selected by the AI response.",
    emotions: ["neutral"],
    related: [],
  };
}

async function postJson(path, body) {
  const key = `${CLIENT_VERSION}:${path}:${JSON.stringify(body)}`;
  const cached = cache.get(key);
  if (cached) return cached;
  if (pendingRequests.has(key)) return pendingRequests.get(key);

  const request = fetch(`${API_CONFIG.LOCAL_API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  })
    .then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Request failed.");
      cache.set(key, data);
      return data;
    })
    .finally(() => pendingRequests.delete(key));

  pendingRequests.set(key, request);
  return request;
}

function renderSequence(emojis) {
  elements.emojiSequence.innerHTML = emojis
    .map((emoji) => {
      const meta = findEmojiMeta(emoji);
      const accent = emotionAccent[meta.emotions[0]] || emotionAccent.neutral;
      return `
        <span class="emoji-token emoji-token-hero" style="--accent: ${accent}" title="${meta.name}">
          ${renderEmojiImage(emoji)}
        </span>
      `;
    })
    .join("");
}

function renderStructuredResult(result) {
  elements.structuredResult.innerHTML = `
    <div><span>Primary</span><strong>${titleCase(result.primaryEmotion)}</strong></div>
    <div><span>Secondary</span><strong>${(result.secondaryEmotions || []).map(titleCase).join(", ") || "None"}</strong></div>
    <div><span>Confidence</span><strong>${Math.round(result.confidence || 0)}%</strong></div>
    <div><span>Mode</span><strong>${result.fallback ? "Fallback" : "AI"}</strong></div>
  `;
}

function renderSuggestions(emojis) {
  elements.suggestionGrid.innerHTML = emojis
    .map((emoji) => {
      const item = findEmojiMeta(emoji);
      const accent = emotionAccent[item.emotions[0]] || emotionAccent.neutral;
      return `
        <button class="emoji-card" type="button" data-copy="${emoji}" style="--accent: ${accent}" aria-label="Copy ${item.name}">
          <span class="emoji-card-top">
            <span class="emoji-stage">${renderEmojiImage(emoji)}</span>
            <span class="copy-badge">Copy</span>
          </span>
          <span>
            <strong>${item.name}</strong>
            <p>${item.usage}</p>
          </span>
        </button>
      `;
    })
    .join("");
}

function renderEmotionBars(scores = {}) {
  elements.emotionBars.innerHTML = emotionList
    .map((emotion) => {
      const value = Math.max(0, Math.min(100, Math.round(Number(scores[emotion]) || 0)));
      return `
        <div class="emotion-row" style="--emotion-color: ${emotionAccent[emotion]}">
          <span class="emotion-label">${titleCase(emotion)}</span>
          <span class="bar-track"><span class="bar-fill" style="--score: ${value}%"></span></span>
          <span class="emotion-value">${value}%</span>
        </div>
      `;
    })
    .join("");
}

async function updateInterpreter() {
  const validation = validateUserInput(elements.input.value.trim());
  if (!validation.valid) {
    setInterpreterError(elements, validation.error);
    return;
  }

  setInterpreterError(elements, "");
  setInterpreterLoading(elements, true);

  try {
    const result = await postJson("/api/interpret", {
      userText: validation.value,
      mode: state.mode,
    });
    const emojis = Array.isArray(result.emojiSequence) ? result.emojiSequence : [];
    state.latestSuggestionPool = emojis;
    elements.resultTitle.textContent = result.fallback ? "Fallback emoji sequence" : "AI emoji sequence";
    renderSequence(emojis);
    renderStructuredResult(result);
    renderSuggestions(emojis);
    elements.emojiSequence.dataset.copyValue = emojis.join(" ");
    elements.interpretationText.textContent = result.explanation || "";
    state.lastInterpretation = {
      inputText: validation.value,
      emojiOutput: emojis,
    };
    addHistory({
      inputText: validation.value,
      emojiOutput: emojis,
      emotionResult: {
        primaryEmotion: result.primaryEmotion,
        secondaryEmotions: result.secondaryEmotions || [],
        explanation: result.explanation || "",
        fallback: Boolean(result.fallback),
      },
      confidence: result.confidence,
    });
    historyPanel.render();
    setInterpreterError(elements, result.error || "");
    if (result.notice) showToast(result.notice);
    handleGeminiStatusFromResult(result);
  } catch (error) {
    setInterpreterError(elements, error.message || "Unable to process interpretation.");
  } finally {
    setInterpreterLoading(elements, false);
  }
}

async function updateAnalyzer() {
  const validation = validateUserInput(elements.analyzerInput.value.trim());
  if (!validation.valid) {
    setAnalyzerError(elements, validation.error);
    return;
  }

  setAnalyzerError(elements, "");
  setAnalyzerLoading(elements, true);

  try {
    const result = await postJson("/api/analyze", { userText: validation.value });
    renderEmotionBars(result.emotionBreakdown || {});
    const dominant = Object.entries(result.emotionBreakdown || {}).sort((a, b) => b[1] - a[1])[0]?.[0] || "neutral";
    elements.primaryTone.textContent = `${titleCase(dominant)} tone`;
    elements.analyzerConfidence.textContent = `${Math.round(result.confidence || 0)}%`;
    elements.analyzerSummary.textContent = result.summary || "No summary returned.";
    setAnalyzerError(elements, result.error || "");
    if (result.notice) showToast(result.notice);
    handleGeminiStatusFromResult(result);
  } catch (error) {
    setAnalyzerError(elements, error.message || "Unable to analyze emotion.");
  } finally {
    setAnalyzerLoading(elements, false);
  }
}

function renderCategories() {
  const categories = ["All", ...new Set(emojiData.map((item) => item.category))];
  elements.categoryTabs.innerHTML = categories
    .map((category) => `<button class="category-tab ${category === state.category ? "active" : ""}" type="button" data-category="${category}">${category}</button>`)
    .join("");
}

function renderDictionary() {
  const filtered = filterDictionary(emojiData, state.category, state.dictionarySearch);
  elements.dictionaryGrid.innerHTML = filtered
    .map((item) => {
      const accent = emotionAccent[item.emotions[0]] || emotionAccent.neutral;
      return `
        <button class="emoji-card dictionary-card" type="button" data-copy="${item.emoji}" style="--accent: ${accent}" aria-label="Copy ${item.name}">
          <span class="emoji-card-top">
            <span class="emoji-stage">${renderEmojiImage(item.emoji)}</span>
            <span class="copy-badge">Copy</span>
          </span>
          <span>
            <strong>${item.name}</strong>
            <p>${item.meaning}</p>
            <span class="related-row">${item.related.map((emoji) => `<span class="related-emoji">${renderEmojiImage(emoji)}</span>`).join("")}</span>
          </span>
        </button>
      `;
    })
    .join("");
}

function switchView(view) {
  const nextView = elements.views[view] ? view : "interpreter";
  state.view = nextView;
  Object.entries(elements.views).forEach(([name, element]) => {
    element.classList.toggle("active-view", name === nextView);
  });
  elements.viewLinks.forEach((link) => {
    link.classList.toggle("active", link.dataset.viewLink === nextView);
  });
  elements.sidebarView.textContent = titleCase(nextView);
  if (["interpreter", "analyzer", "dictionary"].includes(nextView)) {
    const patch = { lastMode: nextView };
    if (nextView === "analyzer") patch.lastInput = elements.analyzerInput.value;
    if (nextView === "interpreter") patch.lastInput = elements.input.value;
    saveSession(patch);
  }
  window.location.hash = nextView;
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("show");
  window.setTimeout(() => elements.toast.classList.remove("show"), 1500);
}

function updateGeminiLimitBanner(status) {
  if (!elements.geminiLimitBanner || !status) return;

  if (!status.limited) {
    elements.geminiLimitBanner.hidden = true;
    elements.geminiLimitCountdown.hidden = true;
    if (geminiQuotaPollTimer) {
      window.clearInterval(geminiQuotaPollTimer);
      geminiQuotaPollTimer = null;
    }
    return;
  }

  elements.geminiLimitBanner.hidden = false;
  elements.geminiLimitMessage.textContent =
    status.message || "Gemini limit reached. The offline engine is handling your requests.";

  if (status.retryInSeconds > 0 && !status.useFallbackOnly) {
    elements.geminiLimitCountdown.hidden = false;
    elements.geminiLimitCountdown.textContent = `AI retry in ${status.retryInSeconds}s`;
  } else {
    elements.geminiLimitCountdown.hidden = true;
  }
}

async function refreshGeminiLimitStatus() {
  try {
    const response = await fetch(`${API_CONFIG.LOCAL_API_BASE}/api/gemini-status`);
    if (!response.ok) return;
    const status = await response.json();
    updateGeminiLimitBanner(status);

    if (status.limited && status.retryInSeconds > 0 && !status.useFallbackOnly && !geminiQuotaPollTimer) {
      geminiQuotaPollTimer = window.setInterval(refreshGeminiLimitStatus, 1000);
    }
  } catch {
    // Status endpoint unavailable when opened as static files only.
  }
}

function handleGeminiStatusFromResult(result) {
  const status = result?.geminiStatus;
  if (status) {
    updateGeminiLimitBanner(status);
    if (status.limited && status.retryInSeconds > 0 && !status.useFallbackOnly && !geminiQuotaPollTimer) {
      geminiQuotaPollTimer = window.setInterval(refreshGeminiLimitStatus, 1000);
    }
    return;
  }
  if (result?.notice) refreshGeminiLimitStatus();
}

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    showToast("Copied");
  } catch {
    showToast("Copy unavailable");
  }
}

elements.viewLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    switchView(link.dataset.viewLink);
  });
});

elements.modeButtons.forEach((button) => {
  button.addEventListener("click", () => {
    applyInterpreterMode(button.dataset.mode);
    saveSession({
      interpreterMode: state.mode,
      lastMode: "interpreter",
      lastInput: elements.input.value,
    });
  });
});

document.querySelectorAll("[data-example]").forEach((button) => {
  button.addEventListener("click", () => {
    elements.input.value = button.dataset.example;
    saveSession({ lastMode: "interpreter", lastInput: elements.input.value });
    updateInterpreter();
  });
});

document.querySelector("#interpretButton").addEventListener("click", () => {
  updateInterpreter();
});

document.querySelector("#analyzeButton").addEventListener("click", () => {
  updateAnalyzer();
});

elements.input.addEventListener("input", () => {
  if (state.view === "interpreter") saveSession({ lastMode: "interpreter", lastInput: elements.input.value });
});
elements.input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    updateInterpreter();
  }
});
elements.analyzerInput.addEventListener("input", () => {
  if (state.view === "analyzer") saveSession({ lastMode: "analyzer", lastInput: elements.analyzerInput.value });
});
elements.analyzerInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    updateAnalyzer();
  }
});

document.querySelector("#copyResult").addEventListener("click", () => {
  copyText(elements.emojiSequence.dataset.copyValue || "");
});

document.querySelector("#saveFavorite").addEventListener("click", () => {
  const snapshot = state.lastInterpretation;
  if (!snapshot?.emojiOutput?.length) {
    showToast("Nothing to save yet");
    return;
  }

  addFavorite({
    inputText: snapshot.inputText,
    emojiOutput: snapshot.emojiOutput,
  });
  favoritesPanel.render();
  showToast("Saved to favorites");
});

document.querySelector("#shuffleSuggestions").addEventListener("click", () => {
  const rotated = [...state.latestSuggestionPool.slice(1), state.latestSuggestionPool[0]].filter(Boolean);
  state.latestSuggestionPool = rotated;
  renderSequence(rotated);
  elements.emojiSequence.dataset.copyValue = rotated.join(" ");
  renderSuggestions(rotated);
});

elements.suggestionGrid.addEventListener("click", (event) => {
  const card = event.target.closest("[data-copy]");
  if (card) copyText(card.dataset.copy);
});

elements.dictionaryGrid.addEventListener("click", (event) => {
  const card = event.target.closest("[data-copy]");
  if (card) copyText(card.dataset.copy);
});

elements.categoryTabs.addEventListener("click", (event) => {
  const tab = event.target.closest("[data-category]");
  if (!tab) return;
  state.category = tab.dataset.category;
  renderCategories();
  renderDictionary();
});

elements.dictionarySearch.addEventListener("input", (event) => {
  state.dictionarySearch = event.target.value;
  renderDictionary();
});

window.addEventListener("hashchange", () => switchView(window.location.hash.replace("#", "")));

renderCategories();
renderDictionary();
applyInterpreterMode(restoredSession.interpreterMode);
if (restoredSession.lastMode === "analyzer") {
  elements.analyzerInput.value = restoredSession.lastInput;
} else {
  elements.input.value = restoredSession.lastInput;
}
switchView(window.location.hash.replace("#", "") || restoredSession.lastMode || "interpreter");
refreshGeminiLimitStatus();
loadAppVersion();

async function loadAppVersion() {
  if (!elements.appVersion) return;
  try {
    const response = await fetch(`${API_CONFIG.LOCAL_API_BASE}/api/version`);
    if (!response.ok) throw new Error("version unavailable");
    const data = await response.json();
    elements.appVersion.textContent = `v${data.appVersion} · ${data.catalogSize} emojis`;
  } catch {
    elements.appVersion.textContent = "Open via npm start";
  }
}
