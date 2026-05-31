import "dotenv/config";
import express from "express";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { EMOJI_CATALOG } from "./data/emojiCatalog.js";
import { interpretWithAI } from "./services/aiInterpreter.js";
import { analyzeWithAI } from "./services/analyzerService.js";
import { validateUserInput } from "./utils/helpers.js";
import { getGeminiStatus, shouldSkipGeminiApi } from "./utils/geminiQuota.js";

const APP_VERSION = "1.1.0";

function withGeminiStatus(payload) {
  return { ...payload, geminiStatus: getGeminiStatus() };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 5174);

const app = express();

app.use(express.json({ limit: "32kb" }));

app.use((request, response, next) => {
  if (/\.(html?|css|js|mjs)$/i.test(request.path)) {
    response.setHeader("Cache-Control", "no-store, no-cache, must-revalidate");
    response.setHeader("Pragma", "no-cache");
  }
  next();
});

app.use(express.static(__dirname, {
  extensions: ["html"],
  index: "index.html",
  etag: false,
  lastModified: false,
}));

function readUserText(request, response) {
  const validation = validateUserInput(request.body?.userText);
  if (!validation.valid) {
    response.status(400).json({ error: validation.error });
    return null;
  }
  return validation.value;
}

app.get("/api/gemini-status", (_request, response) => {
  response.json(getGeminiStatus());
});

app.get("/api/version", (_request, response) => {
  response.json({
    appVersion: APP_VERSION,
    catalogSize: EMOJI_CATALOG.length,
    offlineEngine: "enhanced-v2",
  });
});

app.post("/api/interpret", async (request, response) => {
  const userText = readUserText(request, response);
  if (!userText) return;

  try {
    response.json(
      withGeminiStatus(
        await interpretWithAI(userText, { mode: request.body?.mode === "emoji" ? "emoji" : "text" }),
      ),
    );
  } catch (error) {
    response.status(500).json(
      withGeminiStatus({
        error: error.message || "Interpreter proxy failed.",
      }),
    );
  }
});

app.post("/api/analyze", async (request, response) => {
  const userText = readUserText(request, response);
  if (!userText) return;

  try {
    response.json(withGeminiStatus(await analyzeWithAI(userText)));
  } catch (error) {
    response.status(500).json(
      withGeminiStatus({
        error: error.message || "Analyzer proxy failed.",
      }),
    );
  }
});

app.get("*", (request, response) => {
  response.sendFile(path.join(__dirname, "index.html"));
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`Emoji Interpreter v${APP_VERSION} running at http://127.0.0.1:${PORT}`);
  console.log(`Offline dictionary: ${EMOJI_CATALOG.length} emojis loaded`);
  if (shouldSkipGeminiApi()) {
    console.log("Gemini API disabled (GEMINI_USE_FALLBACK). Offline engine only.");
  }
});
