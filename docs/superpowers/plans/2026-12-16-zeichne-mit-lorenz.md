# Zeichne mit Lorenz Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Local browser app: child types a motif, Gemini creates a step-by-step crayon drawing guide with animated pen strokes and read-aloud text; guides saved and re-openable.

**Architecture:** Dependency-free Node server (`server.js`) serves `public/index.html`, proxies Gemini, stores guides as JSON in `guides/`. Pure helpers (validation, ids, prompt) in `guide.js`, unit-tested with `node --test`. UI is one HTML file with inline CSS/JS.

**Tech Stack:** Node ≥ 20 (`node:http`, `node:fs/promises`, global `fetch`, `--env-file`, `node:test`), Gemini REST `generateContent`, SVG + CSS stroke animation, Web Speech API.

**Spec:** `docs/superpowers/specs/2026-12-16-zeichne-mit-lorenz-design.md`

## Global Constraints

- No npm dependencies, no `package.json` needed.
- Start: `node --env-file=.env server.js` → `http://localhost:3000`.
- `.env`: `GEMINI_API_KEY`, `GEMINI_MODEL` (default `gemini-4-hydrogen`).
- All UI text German, Du-Form, child-friendly.
- Canvas `viewBox="0 0 400 400"`; 4–8 steps; 1–5 paths per step except last step (colouring tip, may have 0 paths).
- LLM-provided strings never go into `innerHTML`; use `textContent` / `setAttribute('d', …)`.

## Review Focus

1. Gemini returns malformed JSON / wrong shape → server answers 502 `{error}`, nothing saved, UI shows "Das hat nicht geklappt, probier es nochmal" and input is usable again. (Task 1 test + Task 2 handling)
2. Path traversal via `GET /api/guides/../../.env` → 404. (Task 1 `isValidId` test)
3. Empty or very long motif (> 60 chars) → 400, no Gemini call. (Task 1 `cleanTopic` test)
4. No German voice installed → speak with default voice, never throw. (Task 3)
5. User clicks "Weiter" mid-animation/speech → previous speech cancelled, next step starts cleanly. (Task 3)

---

### Task 1: Guide helpers + project setup

**Files:**
- Create: `guide.js`, `guide.test.js`, `.env.example`, `.gitignore` (only `.env`)

**Interfaces:**
- Produces (ESM exports from `guide.js`):
  - `cleanTopic(input: unknown) -> string | null` — trim, collapse whitespace; null if empty or > 60 chars.
  - `validateGuide(obj: unknown) -> {title: string, steps: {text: string, paths: string[]}[]}` — throws `Error` on invalid; drops extra fields.
  - `makeId(title: string, now: Date) -> string` — `YYYYMMDD-HHMMSS-<slug>`, slug lowercase, ä→ae ö→oe ü→ue ß→ss, non `[a-z0-9]` → `-`, max 30 chars.
  - `isValidId(id: string) -> boolean` — `/^[a-z0-9-]{1,60}$/`.
  - `buildPrompt(topic: string) -> string` and `GUIDE_SCHEMA` (Gemini `responseSchema` object: `title` string, `steps` array of `{text: string, paths: string[]}`).

- [ ] **Step 1: `git init`, write `.gitignore` (`.env`), `.env.example` (`GEMINI_API_KEY=` / `GEMINI_MODEL=gemini-4-hydrogen`).**

- [ ] **Step 2: Write failing tests in `guide.test.js`**

```js
import test from 'node:test'; import assert from 'node:assert/strict';
import { cleanTopic, validateGuide, makeId, isValidId } from './guide.js';
const step = (n = 1) => ({ text: 'Male einen Kreis.', paths: Array(n).fill('M 10 10 L 20 20') });
test('cleanTopic', () => {
  assert.equal(cleanTopic('  roter   Fuchs '), 'roter Fuchs');
  assert.equal(cleanTopic(''), null); assert.equal(cleanTopic('x'.repeat(61)), null); assert.equal(cleanTopic(42), null);
});
test('validateGuide accepts good guide, last step may have 0 paths', () => {
  const g = validateGuide({ title: 'Haus', extra: 1, steps: [step(), step(), step(), { text: 'Ausmalen!', paths: [] }] });
  assert.deepEqual(Object.keys(g), ['title', 'steps']);
});
test('validateGuide rejects bad shapes', () => {
  assert.throws(() => validateGuide(null));
  assert.throws(() => validateGuide({ title: 'X', steps: [step(), step(), step()] }));        // < 4 steps
  assert.throws(() => validateGuide({ title: 'X', steps: Array(9).fill(step()) }));          // > 8
  assert.throws(() => validateGuide({ title: 'X', steps: [step(0), step(), step(), step()] })); // non-last step without paths
  assert.throws(() => validateGuide({ title: 'X', steps: [step(6), step(), step(), step()] })); // > 5 paths
  assert.throws(() => validateGuide({ title: 'X', steps: [{ text: 'a', paths: ['<script>'] }, step(), step(), step()] })); // path must match /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/
});
test('makeId / isValidId', () => {
  const id = makeId('Süßer Fuchs!', new Date(2026, 11, 16, 9, 5, 7));
  assert.equal(id, '20261216-090507-suesser-fuchs');
  assert.ok(isValidId(id)); assert.ok(!isValidId('../.env')); assert.ok(!isValidId(''));
});
```

- [ ] **Step 3: Run `node --test` → FAIL (module not found).**

- [ ] **Step 4: Implement `guide.js`.** `buildPrompt` tells Gemini: German, Du-Form, short sentences for a 10-year-old with crayons; 4–8 steps building the drawing from simple shapes (circles, ovals, lines, triangles); each step only the NEW lines as SVG path `d` strings in 400×400 canvas, keep ≥ 20px margin, stroke only, no fill; last step = colouring tip naming crayon colours, `paths: []`; unsuitable topic (violence, scary, adult) → pick a cute harmless animal instead and say so kindly in step 1.

- [ ] **Step 5: Run `node --test` → all PASS.**

- [ ] **Step 6: Commit** `feat: guide validation and prompt helpers`

### Task 2: Server

**Files:**
- Create: `server.js`

**Interfaces:**
- Consumes: everything from `guide.js`.
- Produces HTTP API (JSON):
  - `GET /` → `public/index.html`.
  - `POST /api/guides` body `{topic}` → 201 `{id, title, steps, created}`; 400 `{error}` bad topic; 502 `{error}` Gemini/validation failure; 500 `{error}` missing key.
  - `GET /api/guides` → `[{id, title, created, steps}]` newest first (steps included so start page can draw thumbnails).
  - `GET /api/guides/:id` → guide or 404 (also 404 if `!isValidId`).
- Saved file `guides/<id>.json` = `{id, title, steps, created: ISOString}`. Create `guides/` on startup (`mkdir recursive`).

- [ ] **Step 1: Implement `server.js`.** Gemini call: `POST https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, header `x-goog-api-key`, body `{contents:[{parts:[{text: buildPrompt(topic)}]}], generationConfig:{responseMimeType:'application/json', responseSchema: GUIDE_SCHEMA}}`; parse `candidates[0].content.parts[0].text` → `JSON.parse` → `validateGuide`. Timeout 90 s via `AbortSignal.timeout`. Log real errors to console, return generic German `{error}`. Body limit 1 KB.

- [ ] **Step 2: Verify without key**

Run: `node server.js &` then
`curl -s localhost:3000/api/guides` → `[]`;
`curl -s -X POST -d '{"topic":""}' localhost:3000/api/guides` → 400;
`curl -s -X POST -d '{"topic":"Haus"}' localhost:3000/api/guides` → 500 `{"error":…}` (no key);
`curl -s -o /dev/null -w '%{http_code}' localhost:3000/api/guides/..%2F.env` → 404. Stop server.

- [ ] **Step 3: Commit** `feat: local server with Gemini proxy and storage`

### Task 3: UI + sample guide

**Files:**
- Create: `public/index.html`, `guides/20261216-000000-haus.json` (hand-written 5-step house sample, so UI works without key)

**Interfaces:**
- Consumes: HTTP API from Task 2.

- [ ] **Step 1: Write sample guide** (square body, triangle roof, door, two windows, colouring tip with `paths: []`).

- [ ] **Step 2: Implement `public/index.html`.** Two views toggled by `hidden`:
  - Start: title „✏️ Zeichne mit Lorenz“, input (maxlength 60, placeholder „Was möchtest du malen?“), button „Los!“ (Enter submits), grid „Deine Bilder“ of cards (thumbnail SVG with all paths + title). While loading: button disabled, text „Ich überlege, wie man <topic> malt…“; on error show `error` text, re-enable.
  - Guide: title, „Schritt n von N“, 400×400 SVG (responsive, max ~70vmin), step text (large), buttons „◀ Zurück“, „🔊 Nochmal“, „Weiter ▶“ (last step: „Fertig 🎉“ → start view), „🏠“.
  - Render step n: paths of steps < n grey (`#999`), current step paths blue (`#1e6bd6`), stroke-width 4, round caps, no fill. Animate current paths one after another: `stroke-dasharray = stroke-dashoffset = getTotalLength()`, then transition offset → 0 over `max(0.6s, len/250 s)`.
  - Speech: `speechSynthesis.cancel()` then speak step text with `lang='de-DE'`, voice = first `de` voice (prefer „Anna“) if available, rate 0.9. Cancel on every step change and on leaving guide view.
  - Saved guide is opened by fetching `/api/guides/:id`; new guide opens immediately after creation.

- [ ] **Step 3: Verify manually**

Run `node server.js`, open `http://localhost:3000`: sample „Haus“ card visible; open it → strokes animate, text spoken, Zurück/Weiter/🔊/🏠 work, rapid Weiter clicks don't overlap speech. With real key in `.env` (`node --env-file=.env server.js`): enter „Fuchs“ → guide appears, card appears on start page after 🏠.

- [ ] **Step 4: Write `README.md`** (German, for adults: get key at aistudio.google.com, copy `.env.example` → `.env`, start command, open URL, guides live in `guides/`).

- [ ] **Step 5: Commit** `feat: drawing guide UI`
