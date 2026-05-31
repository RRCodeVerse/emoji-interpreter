import { clearHistory, deleteHistoryItem, getHistory } from "../utils/historyManager.js";

function formatTimestamp(value) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return "Unknown time";
  }
}

function copyEmojiOutput(item) {
  const output = Array.isArray(item.emojiOutput) ? item.emojiOutput.join(" ") : "";
  if (!output || !navigator.clipboard) return false;
  navigator.clipboard.writeText(output).catch(() => {});
  return true;
}

function createHistoryItem(item, handlers) {
  const row = document.createElement("article");
  row.className = "history-item";
  row.dataset.historyId = item.id;

  const contentButton = document.createElement("button");
  contentButton.className = "history-content";
  contentButton.type = "button";
  contentButton.addEventListener("click", () => handlers.onReload?.(item));

  const input = document.createElement("strong");
  input.textContent = item.inputText || "Untitled interpretation";

  const emojis = document.createElement("span");
  emojis.className = "history-emojis";
  emojis.textContent = Array.isArray(item.emojiOutput) ? item.emojiOutput.join(" ") : "";

  const timestamp = document.createElement("time");
  timestamp.dateTime = item.createdAt || "";
  timestamp.textContent = formatTimestamp(item.createdAt);

  contentButton.append(input, emojis, timestamp);

  const actions = document.createElement("div");
  actions.className = "history-actions";

  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.textContent = "Copy";
  copyButton.addEventListener("click", () => {
    copyEmojiOutput(item);
    handlers.onCopy?.(item);
  });

  const deleteButton = document.createElement("button");
  deleteButton.type = "button";
  deleteButton.textContent = "Delete";
  deleteButton.addEventListener("click", () => {
    deleteHistoryItem(item.id);
    row.classList.add("is-removing");
    window.setTimeout(() => handlers.render(), 180);
  });

  actions.append(copyButton, deleteButton);
  row.append(contentButton, actions);
  return row;
}

export function createHistoryPanel({
  root,
  onReload,
  onCopy,
} = {}) {
  if (!root) {
    throw new Error("createHistoryPanel requires a root element.");
  }

  const panel = document.createElement("section");
  panel.className = "history-panel";
  panel.setAttribute("aria-label", "Interpretation history");

  const header = document.createElement("div");
  header.className = "history-panel-header";

  const title = document.createElement("h2");
  title.textContent = "History";

  const clearButton = document.createElement("button");
  clearButton.type = "button";
  clearButton.textContent = "Clear all";

  const list = document.createElement("div");
  list.className = "history-list";

  const render = () => {
    const history = getHistory();
    list.innerHTML = "";

    if (!history.length) {
      const empty = document.createElement("p");
      empty.className = "history-empty";
      empty.textContent = "No history yet";
      list.append(empty);
      clearButton.disabled = true;
      return;
    }

    clearButton.disabled = false;
    history.forEach((item) => {
      list.append(createHistoryItem(item, { onReload, onCopy, render }));
    });
  };

  clearButton.addEventListener("click", () => {
    clearHistory();
    render();
  });

  header.append(title, clearButton);
  panel.append(header, list);
  root.replaceChildren(panel);
  render();

  return {
    render,
    destroy() {
      root.replaceChildren();
    },
  };
}
