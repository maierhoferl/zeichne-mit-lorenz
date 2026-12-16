// Pure helpers: input cleanup, Gemini prompt/schema, guide validation, ids.

export function cleanTopic(input) {
  if (typeof input !== 'string') return null;
  const t = input.trim().replace(/\s+/g, ' ');
  return t && t.length <= 60 ? t : null;
}

const PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/;

export function validateGuide(obj) {
  const fail = (msg) => { throw new Error(`Ungültige Anleitung: ${msg}`); };
  if (!obj || typeof obj.title !== 'string' || !obj.title.trim()) fail('title');
  if (!Array.isArray(obj.steps) || obj.steps.length < 4 || obj.steps.length > 8) fail('steps count');
  const steps = obj.steps.map((s, i) => {
    const last = i === obj.steps.length - 1;
    if (!s || typeof s.text !== 'string' || !s.text.trim()) fail(`step ${i} text`);
    if (!Array.isArray(s.paths) || s.paths.length > 5 || (!last && s.paths.length < 1)) fail(`step ${i} paths count`);
    if (!s.paths.every((p) => typeof p === 'string' && PATH_RE.test(p))) fail(`step ${i} path syntax`);
    return { text: s.text.trim(), paths: s.paths };
  });
  return { title: obj.title.trim(), steps };
}

export function makeId(title, now) {
  const p = (n) => String(n).padStart(2, '0');
  const stamp = `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
  const slug = title.toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30).replace(/-+$/, '');
  return slug ? `${stamp}-${slug}` : stamp;
}

export const isValidId = (id) => typeof id === 'string' && /^[a-z0-9-]{1,60}$/.test(id);

export const GUIDE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    title: { type: 'STRING' },
    steps: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: { text: { type: 'STRING' }, paths: { type: 'ARRAY', items: { type: 'STRING' } } },
        required: ['text', 'paths'],
      },
    },
  },
  required: ['title', 'steps'],
};

export function buildPrompt(topic) {
  return `Du bist ein freundlicher Zeichenlehrer für Kinder (ca. 10 Jahre), die mit Buntstiften malen.
Erstelle eine Schritt-für-Schritt-Zeichenanleitung für: "${topic}".

Regeln:
- Sprache Deutsch, Du-Form, kurze einfache Sätze (max. 2 Sätze pro Schritt).
- "title": kurzer Name des Motivs (z. B. "Fuchs").
- 4 bis 8 Schritte. Baue das Bild aus einfachen Grundformen auf: Kreise, Ovale, Linien, Dreiecke, Bögen. Erst große Formen, dann Details.
- Jeder Schritt enthält in "paths" NUR die NEUEN Linien dieses Schritts als SVG-Pfad-"d"-Strings (1 bis 5 Pfade).
- Zeichenfläche 400x400 (viewBox 0 0 400 400), mindestens 20 Pixel Rand, Bild schön mittig und groß.
- Nur Umrisslinien, keine Füllungen. Nur absolute oder relative Pfad-Befehle (M L H V C S Q T A Z) und Zahlen.
- Die Teile müssen zusammenpassen und am Ende klar erkennbar das Motiv ergeben.
- Der LETZTE Schritt ist ein Ausmal-Tipp: welche Buntstift-Farben für welche Teile. Dort ist "paths" leer [].
- Ist das Thema für Kinder ungeeignet (Gewalt, Gruseliges, Erwachseneninhalte), wähle stattdessen ein niedliches harmloses Tier und erkläre das im ersten Schritt freundlich.`;
}

// Newest "gemini-<version>-hydrogen" from a models list (no -latest alias exists for hydrogen).
export function newestHydrogen(names) {
  const found = names.map((n) => n.replace(/^models\//, '')).filter((n) => /^gemini-[\d.]+-hydrogen$/.test(n));
  return found.sort((a, b) => b.localeCompare(a, 'en', { numeric: true }))[0] || null;
}
