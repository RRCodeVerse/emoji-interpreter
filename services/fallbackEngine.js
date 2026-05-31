import { EMOJI_CATALOG, findCatalogEntry, getCatalogByEmotion } from "../data/emojiCatalog.js";
import { clampScore, normalizeText } from "../utils/helpers.js";

const emotionLexicon = {
  happiness: ["happy", "joy", "glad", "good", "great", "nice", "smile", "fun", "enjoy", "relieved", "delighted", "cheerful", "wonderful", "awesome", "lovely", "cute", "cutest"],
  sadness: ["sad", "cry", "hurt", "miss", "lonely", "disappointed", "grief", "heartbroken", "tired", "depressed", "miserable", "blue", "loss", "regret"],
  anger: ["angry", "mad", "hate", "annoyed", "frustrated", "unfair", "irritated", "furious", "rage", "outraged", "pissed"],
  excitement: ["excited", "amazing", "wow", "soon", "can't wait", "thrilled", "awesome", "launch", "hype", "pumped", "yay", "lets go"],
  fear: ["scared", "fear", "worried", "panic", "afraid", "nervous", "danger", "stress", "anxious", "dread", "terrified", "horror"],
  surprise: ["surprise", "unexpected", "shocked", "suddenly", "omg", "whoa", "gasp", "unbelievable", "plot twist"],
  love: ["love", "adore", "care", "miss you", "dear", "heart", "together", "romance", "crush", "sweetheart", "beloved"],
  hope: ["hope", "hopeful", "maybe", "tomorrow", "better", "future", "believe", "optimistic", "wish", "dream"],
  confusion: ["confused", "unsure", "don't know", "dont know", "uncertain", "what will happen", "why", "how", "puzzled", "lost"],
  pride: ["finally", "finished", "completed", "achieved", "success", "proud", "won", "passed", "accomplished", "nailed"],
  calm: ["calm", "safe", "home", "cozy", "rest", "breathe", "quiet", "peaceful", "relax", "chill", "serene"],
  neutral: ["work", "message", "today", "plan", "think", "need", "going", "project", "hello", "world", "just", "thing"],
};

const MAX_SEQUENCE = 8;

function hashString(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function textIncludesPhrase(text, phrase) {
  const normalizedPhrase = normalizeText(phrase);
  if (!normalizedPhrase) return false;
  if (normalizedPhrase.length <= 3) {
    return new RegExp(`\\b${escapeRegex(normalizedPhrase)}\\b`).test(text);
  }
  return text.includes(normalizedPhrase);
}

function scoreEmotion(text, phrases) {
  return phrases.reduce((score, phrase) => (textIncludesPhrase(text, phrase) ? score + 18 : score), 0);
}

function extractEmojiCharacters(userText) {
  return [...String(userText || "").matchAll(/\p{Extended_Pictographic}/gu)].map((match) => match[0]);
}

function isMostlyEmojiInput(userText) {
  const trimmed = String(userText || "").trim();
  if (!trimmed) return false;
  const emojiChars = extractEmojiCharacters(trimmed).join("");
  return emojiChars.length >= 2 && emojiChars.length / trimmed.length >= 0.45;
}


function scoreCatalogItem(text, item, analysis) {
  let score = 0;

  item.keywords.forEach((keyword) => {
    const normalizedKeyword = normalizeText(keyword);
    if (!normalizedKeyword) return;
    if (textIncludesPhrase(text, normalizedKeyword)) {
      score += normalizedKeyword.length >= 6 ? 28 : normalizedKeyword.length >= 4 ? 20 : 14;
    }
  });

  const nameTokens = normalizeText(item.name).split(/\s+/).filter((token) => token.length > 3);
  nameTokens.forEach((token) => {
    if (textIncludesPhrase(text, token)) score += 12;
  });

  item.emotions.forEach((emotion) => {
    const emotionScore = analysis.emotionBreakdown[emotion] || 0;
    if (emotionScore > 15) score += Math.round(emotionScore / 3);
  });

  return score;
}

function hasKeywordHit(text, item) {
  return item.keywords.some((keyword) => textIncludesPhrase(text, normalizeText(keyword)));
}

function rankCatalogMatches(userText, analysis) {
  const text = normalizeText(userText);
  return EMOJI_CATALOG.map((item) => ({
    item,
    score: scoreCatalogItem(text, item, analysis),
    keywordHit: hasKeywordHit(text, item),
  }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score || Number(b.keywordHit) - Number(a.keywordHit) || a.item.name.localeCompare(b.item.name));
}

function pickVaried(items, seed, count) {
  if (!items.length || count <= 0) return [];
  const pool = [...items];
  const picked = [];
  let cursor = seed;

  while (picked.length < count && pool.length) {
    cursor = (cursor * 1103515245 + 12345) & 0x7fffffff;
    const index = cursor % pool.length;
    picked.push(pool.splice(index, 1)[0]);
  }

  return picked;
}

function uniqueEmojis(values) {
  return [...new Set(values.filter(Boolean))];
}

function buildEmotionSequence(analysis, seed, catalogMatches = []) {
  const emotions = [analysis.primaryEmotion, ...analysis.secondaryEmotions].filter(Boolean);
  const picks = [];

  catalogMatches.slice(0, 2).forEach((entry) => {
    if (entry.item.emotions.includes(analysis.primaryEmotion)) {
      picks.push(entry.item.emoji);
    }
  });

  emotions.forEach((emotion, index) => {
    if (picks.length >= 2 && catalogMatches.length) return;
    const candidates = getCatalogByEmotion(emotion).filter(
      (item) => !picks.includes(item.emoji),
    );
    const limit = catalogMatches.length ? 1 : index === 0 ? 2 : 1;
    pickVaried(candidates, seed + index * 97, limit).forEach((item) => picks.push(item.emoji));
  });

  if (!picks.length) {
    pickVaried(getCatalogByEmotion("neutral"), seed, 2).forEach((item) => picks.push(item.emoji));
  }

  return uniqueEmojis(picks);
}

function expandWithRelated(matches, seed, limit = 2) {
  const top = matches[0]?.item;
  if (!top) return [];

  return uniqueEmojis(
    pickVaried(
      top.related.map((emoji) => findCatalogEntry(emoji)).filter(Boolean),
      seed + 41,
      limit,
    ).map((item) => item.emoji),
  );
}

function buildEmojiSequence(userText, analysis, catalogMatches) {
  const seed = hashString(normalizeText(userText));
  const keywordMatches = catalogMatches.filter((entry) => entry.keywordHit);
  const topicSource = keywordMatches.length ? keywordMatches : catalogMatches;
  const topicEmojis = topicSource.slice(0, 4).map((entry) => entry.item.emoji);
  const relatedEmojis = expandWithRelated(topicSource, seed);
  const strongTopic = topicSource[0]?.score >= 24;
  const emotionEmojis = strongTopic ? [] : buildEmotionSequence(analysis, seed, catalogMatches);

  let sequence = uniqueEmojis([...topicEmojis, ...relatedEmojis, ...emotionEmojis]);

  if (sequence.length < 2 && catalogMatches.length === 0) {
    const filler = pickVaried(
      getCatalogByEmotion(analysis.primaryEmotion).length
        ? getCatalogByEmotion(analysis.primaryEmotion)
        : EMOJI_CATALOG,
      seed + 17,
      3 - sequence.length,
    ).map((item) => item.emoji);
    sequence = uniqueEmojis([...sequence, ...filler]);
  }

  return sequence.slice(0, MAX_SEQUENCE);
}

function interpretEmojiInput(userText) {
  const symbols = extractEmojiCharacters(userText);
  const known = symbols.map((emoji) => findCatalogEntry(emoji)).filter(Boolean);
  const sequence = [...new Set(symbols)].slice(0, MAX_SEQUENCE);

  if (!sequence.length) {
    return fallbackInterpret(userText, { forceText: true });
  }

  const names = known.map((item) => item.name);
  const meanings = known.map((item) => item.meaning);
  const primaryEmotion =
    known[0]?.emotions?.[0] || fallbackAnalyze(userText).primaryEmotion;

  const explanation = known.length
    ? `This emoji story reads as ${names.join(" → ")}: ${meanings.join(" ")}`
    : "Emoji sequence captured. Add familiar symbols from the dictionary for richer offline meaning.";

  return {
    primaryEmotion,
    secondaryEmotions: known
      .flatMap((item) => item.emotions)
      .filter((emotion, index, list) => list.indexOf(emotion) === index)
      .slice(1, 4),
    emojiSequence: sequence,
    confidence: clampScore(58 + known.length * 8),
    explanation,
    fallback: true,
  };
}

export function fallbackAnalyze(userText) {
  const text = normalizeText(userText);
  const scores = {};
  Object.entries(emotionLexicon).forEach(([emotion, phrases]) => {
    scores[emotion] = clampScore((emotion === "neutral" ? 8 : 3) + scoreEmotion(text, phrases));
  });

  if (/[!]/.test(userText)) {
    scores.excitement = clampScore(scores.excitement + 14);
    scores.surprise = clampScore(scores.surprise + 6);
  }
  if (/[?]/.test(userText)) {
    scores.confusion = clampScore(scores.confusion + 14);
  }
  if (/\b(finally|finished|completed|achieved|done)\b/i.test(userText)) {
    scores.pride = clampScore(scores.pride + 22);
    scores.happiness = clampScore(scores.happiness + 10);
  }
  if (/\b(but|although|however|though)\b/i.test(userText)) {
    scores.hope = clampScore(scores.hope + 8);
    scores.neutral = clampScore(scores.neutral + 5);
  }
  if (/\b(love|heart|together|romance)\b/i.test(userText)) {
    scores.love = clampScore(scores.love + 16);
  }
  if (/\b(food|eat|dinner|lunch|breakfast|hungry|pizza|burger)\b/i.test(userText)) {
    scores.happiness = clampScore(scores.happiness + 10);
    scores.neutral = clampScore(scores.neutral + 6);
  }
  if (/\b(travel|trip|vacation|flight|fly|beach|holiday)\b/i.test(userText)) {
    scores.excitement = clampScore(scores.excitement + 14);
  }

  const sorted = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  const primaryEmotion = sorted[0]?.[0] || "neutral";
  const secondaryEmotions = sorted.slice(1, 4).filter(([, value]) => value > 8).map(([emotion]) => emotion);
  const confidence = clampScore((sorted[0]?.[1] || 35) + Math.min(22, text.length / 6));

  return {
    emotionBreakdown: scores,
    primaryEmotion,
    secondaryEmotions,
    confidence,
    summary: `${primaryEmotion} is the strongest detected tone, with ${secondaryEmotions.join(", ") || "neutral"} as supporting context.`,
    fallback: true,
  };
}

export function fallbackInterpret(userText, options = {}) {
  if (!options.forceText && isMostlyEmojiInput(userText)) {
    return interpretEmojiInput(userText);
  }

  const analysis = fallbackAnalyze(userText);
  const catalogMatches = rankCatalogMatches(userText, analysis);
  const keywordMatches = catalogMatches.filter((entry) => entry.keywordHit);
  const strongMatch = keywordMatches[0] || catalogMatches[0];
  const effectiveAnalysis =
    strongMatch && strongMatch.score >= 24
      ? {
          ...analysis,
          primaryEmotion: strongMatch.item.emotions[0] || analysis.primaryEmotion,
        }
      : analysis;
  const emojiSequence = buildEmojiSequence(userText, effectiveAnalysis, catalogMatches);

  const topTopics = catalogMatches.slice(0, 3).map((entry) => entry.item.name);
  const topicHint = topTopics.length
    ? ` Topics detected: ${topTopics.join(", ")}.`
    : "";

  return {
    primaryEmotion: analysis.primaryEmotion,
    secondaryEmotions: analysis.secondaryEmotions,
    emojiSequence,
    confidence: analysis.confidence,
    explanation: `${analysis.summary}${topicHint} Matched keywords and emotional tone from the built-in dictionary.`,
    fallback: true,
  };
}
