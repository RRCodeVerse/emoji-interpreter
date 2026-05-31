import { getFavorites, removeFavorite } from "../utils/favoritesManager.js";

function copyEmojiOutput(item) {
  const output = Array.isArray(item.emojiOutput) ? item.emojiOutput.join(" ") : "";
  if (!output || !navigator.clipboard) return false;
  navigator.clipboard.writeText(output).catch(() => {});
  return true;
}

function createFavoriteCard(item, handlers) {
  const card = document.createElement("article");
  card.className = "favorite-card";
  card.dataset.favoriteId = item.id;

  const label = document.createElement("strong");
  label.textContent = item.inputText || "Saved emoji sequence";

  const emojis = document.createElement("div");
  emojis.className = "favorite-emojis";
  emojis.textContent = Array.isArray(item.emojiOutput) ? item.emojiOutput.join(" ") : "";

  const actions = document.createElement("div");
  actions.className = "favorite-actions";

  const copyButton = document.createElement("button");
  copyButton.type = "button";
  copyButton.textContent = "Copy";
  copyButton.addEventListener("click", () => {
    copyEmojiOutput(item);
    handlers.onCopy?.(item);
  });

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.textContent = "Remove";
  removeButton.addEventListener("click", () => {
    removeFavorite(item.id);
    card.classList.add("is-removing");
    window.setTimeout(() => handlers.render(), 180);
  });

  actions.append(copyButton, removeButton);
  card.append(label, emojis, actions);
  return card;
}

export function createFavoritesPanel({
  root,
  onCopy,
} = {}) {
  if (!root) {
    throw new Error("createFavoritesPanel requires a root element.");
  }

  const panel = document.createElement("section");
  panel.className = "favorites-panel";
  panel.setAttribute("aria-label", "Saved emoji favorites");

  const header = document.createElement("div");
  header.className = "favorites-panel-header";

  const title = document.createElement("h2");
  title.textContent = "Favorites";

  const grid = document.createElement("div");
  grid.className = "favorites-grid";

  const render = () => {
    const favorites = getFavorites();
    grid.innerHTML = "";

    if (!favorites.length) {
      const empty = document.createElement("p");
      empty.className = "favorites-empty";
      empty.textContent = "No favorites saved yet";
      grid.append(empty);
      return;
    }

    favorites.forEach((item) => {
      grid.append(createFavoriteCard(item, { onCopy, render }));
    });
  };

  header.append(title);
  panel.append(header, grid);
  root.replaceChildren(panel);
  render();

  return {
    render,
    destroy() {
      root.replaceChildren();
    },
  };
}
