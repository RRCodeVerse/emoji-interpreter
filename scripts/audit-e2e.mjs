/**
 * End-to-end audit helpers (API + offline engine). Run: node scripts/audit-e2e.mjs
 */
import { fallbackInterpret, fallbackAnalyze } from "../services/fallbackEngine.js";

const BASE = "http://127.0.0.1:5174";

const OFFLINE_SENTENCES = [
  { category: "happiness", text: "I am so happy and excited about today!", expectEmotions: ["happiness", "excitement"] },
  { category: "sadness", text: "I feel sad and lonely after she left.", expectEmotions: ["sadness"] },
  { category: "anger", text: "I am furious and frustrated with this unfair situation.", expectEmotions: ["anger"] },
  { category: "love", text: "I love you and care about you so much.", expectEmotions: ["love"] },
  { category: "achievement", text: "I finally finished my project after weeks of stress.", expectEmotions: ["pride"] },
  { category: "travel", text: "We are planning a vacation flight to Italy next month.", expectEmotions: ["excitement"] },
  { category: "technology", text: "I need to finish coding my software project tonight.", expectEmotions: ["neutral"] },
  { category: "animals", text: "My puppy is so cute and loyal.", expectEmotions: ["happiness"] },
  { category: "weather", text: "The sunny weather outside feels warm and bright.", expectEmotions: [] },
  { category: "food", text: "I need coffee this morning at the cafe.", expectEmotions: ["neutral", "calm"] },
  { category: "hope", text: "I don't know tomorrow but I feel hopeful.", expectEmotions: ["hope", "confusion"] },
  { category: "fear", text: "I am worried and anxious about the exam.", expectEmotions: ["fear"] },
  { category: "neutral", text: "Send me a message about the plan for today.", expectEmotions: ["neutral"] },
  { category: "emoji-story", text: "🐶❤️🏠", expectEmotions: [] },
  { category: "mixed", text: "I passed the exam but I am still stressed.", expectEmotions: ["pride"] },
  { category: "celebration", text: "Happy birthday! Let's celebrate with party!", expectEmotions: ["happiness", "excitement"] },
  { category: "nature", text: "Walking in nature makes me calm and fresh.", expectEmotions: ["calm"] },
  { category: "home", text: "I feel safe and cozy at home with family.", expectEmotions: ["calm", "happiness"] },
  { category: "confusion", text: "I am confused and unsure what to do.", expectEmotions: ["confusion"] },
  { category: "surprise", text: "OMG that was so unexpected and shocking!", expectEmotions: ["surprise"] },
];

async function fetchJson(path, options) {
  const response = await fetch(`${BASE}${path}`, options);
  const data = await response.json();
  return { ok: response.ok, status: response.status, data };
}

function auditOffline() {
  const results = [];
  for (const sample of OFFLINE_SENTENCES) {
    const out = fallbackInterpret(sample.text);
    const emotionOk =
      !sample.expectEmotions.length ||
      sample.expectEmotions.includes(out.primaryEmotion) ||
      sample.expectEmotions.some((e) => out.secondaryEmotions?.includes(e));
    const hasEmojis = out.emojiSequence?.length > 0;
    results.push({
      category: sample.category,
      text: sample.text.slice(0, 50),
      primary: out.primaryEmotion,
      emojis: out.emojiSequence?.join(" "),
      emotionOk,
      hasEmojis,
      pass: emotionOk && hasEmojis,
    });
  }
  return results;
}

async function main() {
  console.log("=== STARTUP / API ===");
  try {
    const index = await fetch(`${BASE}/index.html`);
    console.log("GET /index.html:", index.status, index.ok ? "OK" : "FAIL");

    const status = await fetchJson("/api/gemini-status");
    console.log("GET /api/gemini-status:", status.status, JSON.stringify(status.data));

    const interpret = await fetchJson("/api/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userText: "I love my dog and feel happy at home", mode: "text" }),
    });
    console.log("POST /api/interpret:", interpret.status, {
      fallback: interpret.data.fallback,
      emojis: interpret.data.emojiSequence,
      gemini: interpret.data.geminiStatus,
    });

    const interpret2 = await fetchJson("/api/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userText: "I love my dog and feel happy at home", mode: "text" }),
    });
    console.log("POST /api/interpret (duplicate):", interpret2.status, "same fallback:", interpret2.data.fallback === interpret.data.fallback);

    const analyzeRes = await fetchJson("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userText: "I am angry and frustrated" }),
    });
    console.log("POST /api/analyze:", analyzeRes.status, {
      fallback: analyzeRes.data.fallback,
      keys: Object.keys(analyzeRes.data.emotionBreakdown || {}).length,
      summary: analyzeRes.data.summary?.slice(0, 60),
    });

    const bad = await fetchJson("/api/interpret", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userText: "" }),
    });
    console.log("POST /api/interpret (empty):", bad.status, bad.data.error || bad.data);
  } catch (error) {
    console.log("API ERROR (is server running on 5174?):", error.message);
  }

  console.log("\n=== OFFLINE ENGINE (20 samples) ===");
  const offline = auditOffline();
  const passed = offline.filter((r) => r.pass).length;
  console.log(`Passed emotion/heuristic check: ${passed}/${offline.length}`);
  offline.filter((r) => !r.pass).forEach((r) => {
    console.log(`FAIL [${r.category}]: "${r.text}" -> ${r.primary} ${r.emojis}`);
  });
  offline.forEach((r) => console.log(`  [${r.category}] ${r.primary} | ${r.emojis}`));
}

main();
