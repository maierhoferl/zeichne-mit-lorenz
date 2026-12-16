// Cloudflare Worker: public read of drawing guides, creation via the caller's own Gemini key.
// The key is only forwarded to Google for this one request; it is never stored or logged.
import { cleanTopic, validateGuide, makeId, isValidId, buildPrompt, GUIDE_SCHEMA, newestHydrogen } from '../guide.js';

function corsHeaders(req, env) {
  const origin = req.headers.get('origin') || '';
  const ok = origin === env.ALLOWED_ORIGIN || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
  return ok
    ? { 'access-control-allow-origin': origin, 'access-control-allow-methods': 'GET, POST', 'access-control-allow-headers': 'content-type, x-gemini-key', vary: 'origin' }
    : { vary: 'origin' };
}

const json = (status, data, headers) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json; charset=utf-8', ...headers } });

const row = (r) => ({ id: r.id, title: r.title, steps: JSON.parse(r.steps), created: r.created });

class GeminiError extends Error {
  constructor(status, msg) { super(msg); this.status = status; }
}

async function askGemini(topic, key, model) {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: buildPrompt(topic) }] }],
      generationConfig: { responseMimeType: 'application/json', responseSchema: GUIDE_SCHEMA },
    }),
    signal: AbortSignal.timeout(120_000),
  });
  if (!res.ok) throw new GeminiError(res.status, `Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  const text = data.candidates[0].content.parts.filter((p) => !p.thought).map((p) => p.text ?? '').join('');
  return validateGuide(JSON.parse(text));
}

// Cheap models, tried in order; aliases, so no model update needed.
async function modelChain(key) {
  let hydrogen = 'gemini-4-hydrogen'; // ponytail: fallback if the models list fails
  try {
    const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000', {
      headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) hydrogen = newestHydrogen((await res.json()).models.map((m) => m.name)) || hydrogen;
  } catch {}
  return ['gemini-flash-latest', 'gemini-flash-lite-latest', hydrogen];
}

// Busy or broken answer → next model. Key problems stop at once.
async function askAnyGemini(topic, key) {
  let lastErr;
  for (const model of await modelChain(key)) {
    try { return await askGemini(topic, key, model); } catch (err) {
      console.error(`${model}: ${err.message}`); // message only: never the request headers (key)
      if ([400, 401, 403].includes(err.status)) throw err;
      lastErr = err;
    }
  }
  throw lastErr;
}

async function createGuide(req, env, cors) {
  const ip = req.headers.get('cf-connecting-ip') || 'unknown';
  if (!(await env.CREATE_LIMIT.limit({ key: ip })).success) {
    return json(429, { error: 'Puh, so viele Bilder! Warte eine Minute und probier es dann nochmal.' }, cors);
  }
  const key = (req.headers.get('x-gemini-key') || '').trim();
  if (!key || key.length > 200) return json(401, { error: 'Es fehlt der Gemini-Schlüssel.' }, cors);
  let topic = null;
  try { topic = cleanTopic((await req.json()).topic); } catch {}
  if (!topic) return json(400, { error: 'Bitte schreib, was du malen möchtest (höchstens 60 Zeichen).' }, cors);

  try {
    const guide = await askAnyGemini(topic, key);
    const now = new Date();
    const saved = { id: makeId(guide.title, now), ...guide, created: now.toISOString() };
    await env.DB.prepare('INSERT INTO guides (id, title, steps, created) VALUES (?, ?, ?, ?)')
      .bind(saved.id, saved.title, JSON.stringify(saved.steps), saved.created).run();
    return json(201, saved, cors);
  } catch (err) {
    console.error(err.message); // message only: never the request headers (key)
    if (err.status === 400 || err.status === 401 || err.status === 403) {
      return json(401, { error: 'Der Gemini-Schlüssel funktioniert nicht. Bitte prüfe ihn.' }, cors);
    }
    const busy = err.status === 503 || err.status === 429 || err.name === 'TimeoutError';
    return json(502, { error: busy ? 'Die KI ist gerade sehr beschäftigt. Warte kurz und probier es nochmal.' : 'Das hat nicht geklappt, probier es nochmal.' }, cors);
  }
}

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const { pathname } = new URL(req.url);
    try {
      if (req.method === 'GET' && pathname === '/guides') {
        const { results } = await env.DB.prepare('SELECT * FROM guides ORDER BY created DESC').all();
        return json(200, results.map(row), cors);
      }
      const m = pathname.match(/^\/guides\/([^/]+)$/);
      if (req.method === 'GET' && m) {
        const r = isValidId(m[1]) && (await env.DB.prepare('SELECT * FROM guides WHERE id = ?').bind(m[1]).first());
        return r ? json(200, row(r), cors) : json(404, { error: 'Nicht gefunden.' }, cors);
      }
      if (req.method === 'POST' && pathname === '/guides') return await createGuide(req, env, cors);
      return json(404, { error: 'Nicht gefunden.' }, cors);
    } catch (err) {
      console.error(err.message);
      return json(500, { error: 'Fehler im Programm.' }, cors);
    }
  },
};
