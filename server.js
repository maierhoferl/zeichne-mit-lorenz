// Local server: serves the UI, asks Gemini for drawing guides, stores them in guides/.
import http from 'node:http';
import { readFile, writeFile, readdir, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { cleanTopic, validateGuide, makeId, isValidId, buildPrompt, GUIDE_SCHEMA } from './guide.js';

const PORT = 3000;
const ROOT = import.meta.dirname;
const GUIDES = join(ROOT, 'guides');
const MODEL = process.env.GEMINI_MODEL || 'gemini-4-hydrogen';

await mkdir(GUIDES, { recursive: true });

async function askGemini(topic) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ parts: [{ text: buildPrompt(topic) }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: GUIDE_SCHEMA },
    }),
    signal: AbortSignal.timeout(180_000), // ponytail: Gemini 4 can be slow under load; raise if timeouts continue
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${await res.text()}`);
  const data = await res.json();
  const text = data.candidates[0].content.parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  return validateGuide(JSON.parse(text));
}

async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 1024) throw new Error('body too large');
  }
  return body;
}

const send = (res, status, data) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
};

async function listGuides() {
  const files = (await readdir(GUIDES)).filter((f) => f.endsWith('.json'));
  const guides = await Promise.all(files.map(async (f) => JSON.parse(await readFile(join(GUIDES, f), 'utf8'))));
  return guides.sort((a, b) => b.created.localeCompare(a.created));
}

async function createGuide(req, res) {
  let topic;
  try { topic = cleanTopic(JSON.parse(await readBody(req)).topic); } catch { topic = null; }
  if (!topic) return send(res, 400, { error: 'Bitte schreib, was du malen möchtest (höchstens 60 Zeichen).' });
  if (!process.env.GEMINI_API_KEY) return send(res, 500, { error: 'Es fehlt der Gemini-Schlüssel. Bitte einen Erwachsenen fragen.' });
  try {
    const guide = await askGemini(topic);
    const now = new Date();
    const saved = { id: makeId(guide.title, now), ...guide, created: now.toISOString() };
    await writeFile(join(GUIDES, `${saved.id}.json`), JSON.stringify(saved, null, 2));
    send(res, 201, saved);
  } catch (err) {
    console.error(err);
    const busy = String(err.message).startsWith('Gemini 503') || err.name === 'TimeoutError';
    send(res, 502, { error: busy ? 'Die KI ist gerade sehr beschäftigt. Warte kurz und probier es nochmal.' : 'Das hat nicht geklappt, probier es nochmal.' });
  }
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    const m = url.pathname.match(/^\/api\/guides\/(.+)$/);
    if (req.method === 'GET' && url.pathname === '/') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(await readFile(join(ROOT, 'public', 'index.html')));
    } else if (req.method === 'GET' && url.pathname === '/api/guides') {
      send(res, 200, await listGuides());
    } else if (req.method === 'POST' && url.pathname === '/api/guides') {
      await createGuide(req, res);
    } else if (req.method === 'GET' && m) {
      if (!isValidId(m[1])) return send(res, 404, { error: 'Nicht gefunden.' });
      try {
        send(res, 200, JSON.parse(await readFile(join(GUIDES, `${m[1]}.json`), 'utf8')));
      } catch {
        send(res, 404, { error: 'Nicht gefunden.' });
      }
    } else {
      send(res, 404, { error: 'Nicht gefunden.' });
    }
  } catch (err) {
    console.error(err);
    send(res, 500, { error: 'Fehler im Programm.' });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Zeichne mit Lorenz läuft: http://localhost:${PORT}  (Modell: ${MODEL})`));
