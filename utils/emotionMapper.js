export const emotionAccent = {
  happiness: "#78c6a3",
  sadness: "#7aa6d9",
  anger: "#e26d6d",
  excitement: "#f4acb7",
  fear: "#9d8189",
  surprise: "#ffd166",
  love: "#ff6b8a",
  hope: "#f4acb7",
  confusion: "#b8a3c9",
  pride: "#f2b84b",
  calm: "#8fbfa8",
  neutral: "#d8e2dc",
};

export const emotionList = [
  "happiness",
  "sadness",
  "anger",
  "excitement",
  "fear",
  "surprise",
  "love",
  "hope",
  "confusion",
  "pride",
  "calm",
  "neutral",
];

export function normalizeEmotionName(value) {
  return String(value || "neutral").toLowerCase().trim() || "neutral";
}

export function emojiToTwemojiCode(emoji) {
  return Array.from(emoji)
    .filter((character) => character !== "\ufe0f")
    .map((character) => character.codePointAt(0).toString(16))
    .join("-");
}
