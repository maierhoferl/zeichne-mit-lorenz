// Zeichne mit Lorenz – browser app. LLM-provided text only via textContent / setAttribute.
const API = location.hostname === 'localhost' || location.hostname === '127.0.0.1'
  ? 'http://localhost:8787'
  : 'https://zeichne-mit-lorenz.maierhofer-l.workers.dev';
const KEY_STORE = 'zeichne.geminiKey';
const SVG = 'http://www.w3.org/2000/svg';
const $ = (id) => document.getElementById(id);
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const tts = window.speechSynthesis;

let guide = null, stepNo = 0, renderId = 0;

// ---------- Vorlesen ----------
function speak(text) {
  if (!tts) return;
  tts.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'de-DE';
  u.rate = 0.9;
  const voices = tts.getVoices().filter((v) => v.lang.startsWith('de'));
  u.voice = voices.find((v) => v.name.startsWith('Anna')) || voices[0] || null;
  tts.speak(u);
}
tts?.getVoices(); // Stimmen vorladen

// ---------- Zeichnen ----------
function addPath(svg, d, cls) {
  const p = document.createElementNS(SVG, 'path');
  p.setAttribute('d', d);
  if (cls) p.setAttribute('class', cls);
  svg.append(p);
  return p;
}

function drawStroke(p, pen, id) {
  const len = p.getTotalLength();
  const dur = Math.max(700, len * 4); // ms
  p.style.strokeDasharray = len;
  p.style.strokeDashoffset = len;
  return new Promise((resolve) => {
    const start = performance.now();
    const frame = (now) => {
      if (id !== renderId) return resolve();
      const t = Math.min(1, (now - start) / dur);
      p.style.strokeDashoffset = len * (1 - t);
      const pt = p.getPointAtLength(len * t);
      pen.setAttribute('transform', `translate(${pt.x} ${pt.y}) scale(.7)`);
      t < 1 ? requestAnimationFrame(frame) : resolve();
    };
    requestAnimationFrame(frame);
  });
}

async function renderStep() {
  const id = ++renderId;
  const svg = $('canvas');
  const step = guide.steps[stepNo];
  const last = stepNo === guide.steps.length - 1;
  svg.replaceChildren();
  guide.steps.slice(0, stepNo).forEach((s) => s.paths.forEach((d) => addPath(svg, d, 'old')));
  const fresh = step.paths.map((d) => addPath(svg, d, 'new'));

  $('stepText').textContent = step.text;
  $('back').disabled = stepNo === 0;
  $('next').textContent = last ? 'Fertig! 🎉' : 'Weiter ▶';
  $('finale').hidden = !last;
  $('dots').replaceChildren(...guide.steps.map((_, i) => {
    const dot = document.createElement('span');
    dot.className = 'dot' + (i < stepNo ? ' done' : i === stepNo ? ' now' : '');
    return dot;
  }));
  speak(step.text);
  if (last) confetti();

  if (reducedMotion || !fresh.length) return;
  const pen = document.createElementNS(SVG, 'use');
  pen.setAttribute('href', '#pencil');
  svg.append(pen);
  for (const p of fresh) await drawStroke(p, pen, id);
  if (id === renderId) pen.remove();
}

function confetti() {
  if (reducedMotion) return;
  const colors = ['#f2545b', '#ffc73b', '#3dbe6a', '#2e86f0', '#9a5cf0'];
  for (let i = 0; i < 70; i++) {
    const c = document.createElement('span');
    c.className = 'confetti';
    c.style.left = Math.random() * 100 + 'vw';
    c.style.background = colors[i % colors.length];
    c.style.setProperty('--x', (Math.random() * 200 - 100) + 'px');
    c.style.setProperty('--r', (Math.random() * 900 - 450) + 'deg');
    c.style.setProperty('--d', (1.8 + Math.random() * 1.6) + 's');
    c.style.animationDelay = Math.random() * 0.4 + 's';
    document.body.append(c);
    setTimeout(() => c.remove(), 4000);
  }
}

// ---------- Ansichten ----------
function openGuide(g) {
  guide = g;
  stepNo = 0;
  $('title').textContent = g.title;
  $('startView').hidden = true;
  $('guideView').hidden = false;
  scrollTo(0, 0);
  renderStep();
}

function showStart() {
  renderId++;
  tts?.cancel();
  $('guideView').hidden = true;
  $('startView').hidden = false;
  loadList();
}

async function loadList() {
  $('keyFooter').hidden = !localStorage.getItem(KEY_STORE);
  try {
    const res = await fetch(`${API}/guides`);
    if (!res.ok) throw new Error();
    const guides = await res.json();
    $('grid').replaceChildren(...guides.map((g) => {
      const card = document.createElement('button');
      card.className = 'card';
      const svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('viewBox', '0 0 400 400');
      svg.setAttribute('aria-hidden', 'true');
      g.steps.forEach((s) => s.paths.forEach((d) => addPath(svg, d)));
      const label = document.createElement('div');
      label.textContent = g.title;
      card.append(svg, label);
      card.onclick = () => openGuide(g);
      return card;
    }));
  } catch {
    showMsg('Die Bilder konnten nicht geladen werden. Prüfe das Internet und lade die Seite neu.', true);
  }
}

// ---------- Neues Bild ----------
const WAIT_LINES = [
  'Stifti spitzt den Bleistift …',
  'Stifti überlegt, wo der Kopf hinkommt …',
  'Stifti sucht die schönsten Farben …',
  'Fast fertig, Stifti übt noch einmal …',
  'Gut Ding will Weile haben …',
];

function showMsg(text, error = false) {
  $('msg').textContent = text;
  $('msg').className = 'msg' + (error ? ' error' : '');
}

function askForKey(errorText) {
  $('keyError').hidden = !errorText;
  $('keyError').textContent = errorText || '';
  $('keyInput').value = '';
  $('keyDialog').showModal();
}

async function createGuide() {
  const topic = $('topic').value.trim();
  if (!topic) { $('topic').focus(); return; }
  const key = localStorage.getItem(KEY_STORE);
  if (!key) { askForKey(); return; }

  showMsg('');
  $('go').disabled = true;
  $('loading').hidden = false;
  let line = 0;
  $('loadingText').textContent = `Stifti überlegt, wie man „${topic}“ malt …`;
  const ticker = setInterval(() => { $('loadingText').textContent = WAIT_LINES[line++ % WAIT_LINES.length]; }, 6000);
  try {
    const res = await fetch(`${API}/guides`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-gemini-key': key },
      body: JSON.stringify({ topic }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      localStorage.removeItem(KEY_STORE);
      askForKey(data.error || 'Der Schlüssel funktioniert nicht.');
      return;
    }
    if (!res.ok) { showMsg(data.error || 'Das hat nicht geklappt, probier es nochmal.', true); return; }
    $('topic').value = '';
    openGuide(data);
  } catch {
    showMsg('Keine Verbindung. Prüfe das Internet und probier es nochmal.', true);
  } finally {
    clearInterval(ticker);
    $('go').disabled = false;
    $('loading').hidden = true;
  }
}

// ---------- Ereignisse ----------
$('form').onsubmit = (e) => { e.preventDefault(); createGuide(); };
$('back').onclick = () => { if (stepNo > 0) { stepNo--; renderStep(); } };
$('next').onclick = () => { if (stepNo < guide.steps.length - 1) { stepNo++; renderStep(); } else showStart(); };
$('again').onclick = () => renderStep();
$('home').onclick = showStart;
$('forget').onclick = () => { localStorage.removeItem(KEY_STORE); $('keyFooter').hidden = true; showMsg('Schlüssel gelöscht.'); };
$('keyCancel').onclick = () => $('keyDialog').close();
$('keyForm').onsubmit = (e) => {
  const key = $('keyInput').value.trim();
  if (!key) { e.preventDefault(); $('keyInput').focus(); return; }
  localStorage.setItem(KEY_STORE, key);
  $('keyFooter').hidden = false;
  setTimeout(createGuide); // dialog closes, then continue with the drawing
};

loadList();
