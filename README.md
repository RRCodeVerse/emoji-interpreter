# Emoji Interpreter

A polished frontend-only MVP for translating text into emoji suggestions, explaining emoji sequences, analyzing emotional tone, and browsing an emoji dictionary.

## Current Architecture

- Interpreter, Analyzer, and Dictionary are separate client-side views.
- The Analyzer view only reports emotion percentages, dominant tone, and confidence.
- The Interpreter view calls a local API proxy for AI-generated emoji interpretation.
- The Express backend proxy reads `.env`, calls Google Gemini, and falls back locally if the request fails.
- Visible emoji rendering uses Twemoji SVG assets for consistent cross-platform quality.

## Scope

Implemented phases:

- Phase 1: Product foundation
- Phase 2: Core interpreter MVP
- Phase 3: Emotion analytics
- Phase 4: Emoji dictionary

Recent upgrade:

- Replaced fixed sentence behavior with generalized emotion, intent, topic, and fallback scoring.
- Added hash-based view switching so only one page is visible at a time.
- Added `/services`, `/config`, `/components`, `/utils`, `.env`, and an Express backend proxy for AI integration.
- Added debounced API calls, recent-result caching, loading states, thinking animation, and error UI.

Not implemented in this MVP:

- Database
- Authentication
- Backend APIs
- Direct frontend API key exposure

## Run

1. Put your API key in `.env`:

```text
GEMINI_API_KEY=your_key_here
```

2. Start the local server:

```bash
npm start
```

3. Open:

```text
http://127.0.0.1:5174/index.html
```

The app still works without a valid key by using the fallback engine.

## Backend Proxy

Request flow:

```text
Frontend -> Express backend (/api/interpret or /api/analyze) -> Google Gemini API
```

The API key is read only on the backend from `.env`; it is not bundled into frontend JavaScript.
