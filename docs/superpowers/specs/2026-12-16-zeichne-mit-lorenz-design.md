# Zeichne mit Lorenz – Design

## Zweck
Kind (~10 J.) tippt ein, was es zeichnen will. App erzeugt Schritt-für-Schritt-Anleitung für Buntstifte: pro Schritt animierter Stift zeichnet neue Linien vor, Text wird vorgelesen, „Weiter“ → nächster Schritt bis Bild fertig. Jede Anleitung wird gespeichert und ist später wieder abrufbar.

## Ziele / Nicht-Ziele
- Ziele: beliebige Motive, kindgerechte einfache Formen, große Bedienelemente, deutsch.
- Nicht-Ziele: Nutzerkonten, Online-Hosting, Mehrsprachigkeit, Bearbeiten von Anleitungen.
- Anti-Ziel: Zeichnungen zu komplex zum Nachmalen; Kind muss Terminal bedienen.

## Annahmen (vom Nutzer nicht bestätigt)
- Kind bedient App allein → große Knöpfe, Prompt erzwingt kindgerechte Inhalte.

## Ansätze
1. Einzelne HTML-Datei, Key im Browser, Speicherung im Browser. Einfachster Start, aber Key einsehbar, Daten an Browser gebunden.
2. **Gewählt:** Kleiner lokaler Node-Server. Key versteckt in `.env`, Anleitungen als JSON-Dateien im Ordner. Erwachsener startet Server.

## Technik
- KI: **Google Gemini API** (Nutzerwunsch). Key + Modell in `.env` (`GEMINI_API_KEY`, `GEMINI_MODEL`).
- Node ≥ 20 (vorhanden: 24), **keine npm-Abhängigkeiten**: `node:http`, eingebautes `fetch`, Start `node --env-file=.env server.js` → `http://localhost:3000`.
- Vorlesen: Browser-Sprachausgabe (`speechSynthesis`, deutsche Stimme, z. B. „Anna“ auf macOS). Kostenlos, offline.
- Animation: SVG-Pfade, Strich-Animation per `stroke-dasharray`/`stroke-dashoffset` (CSS).

## Dateien
- `server.js` – statische Auslieferung + API + Gemini-Aufruf + Speichern.
- `public/index.html` – gesamte Oberfläche (HTML/CSS/JS in einer Datei).
- `guides/` – gespeicherte Anleitungen, eine JSON-Datei pro Anleitung.
- `.env.example`, `README.md` (Start-Anleitung für Erwachsene).

## API
- `POST /api/guides` `{thema}` → Gemini-Aufruf mit JSON-Schema-Antwort, validieren, speichern als `guides/<zeit>-<slug>.json`, zurückgeben.
- `GET /api/guides` → Liste `{id, title, created}` neueste zuerst.
- `GET /api/guides/:id` → komplette Anleitung. `id` nur `[a-z0-9-]` (kein Pfad-Trick).

## Anleitungsformat
```json
{ "title": "Fuchs", "steps": [ { "text": "Male zuerst einen großen Kreis für den Kopf.", "paths": ["M 200 120 A 60 60 0 1 0 200.1 120"] } ] }
```
- Zeichenfläche fest `viewBox 0 0 400 400`.
- 4–8 Schritte, je 1–5 Pfade, nur Linien (keine Füllung), einfache Grundformen.
- Letzter Schritt: Ausmal-Tipp mit Farbvorschlägen für Buntstifte (Text, keine neuen Pfade nötig).
- Prompt: kindgerecht, Du-Form, kurze Sätze; unpassende Themen → harmloses Ersatzmotiv.

## Oberfläche
Startseite:
```
  ✏️ Zeichne mit Lorenz
  [ Was möchtest du malen?        ] [Los!]
  Deine Bilder:  [🦊 Fuchs] [🏠 Haus] [🚀 Rakete] …  (Karten mit fertigem Bild als Vorschau)
```
Anleitung:
```
  Fuchs                         Schritt 2 von 6
  ┌──────────────────────┐
  │ alte Linien: grau     │
  │ neue Linien: blau,    │
  │ werden animiert       │
  └──────────────────────┘
  „Jetzt zwei spitze Dreiecke als Ohren.“
  [◀ Zurück] [🔊 Nochmal] [Weiter ▶]      [🏠]
```
- Beim Betreten eines Schritts: Animation + Vorlesen automatisch.
- Ladeanzeige während Gemini arbeitet („Ich überlege, wie man einen Fuchs malt…“).
- Fehler kindgerecht anzeigen („Das hat nicht geklappt, probier es nochmal“).

## Prüfung
- Ein kleiner Selbsttest (`node --test`) für Validierung der Gemini-Antwort + `id`-Prüfung.

## Risiko
- Qualität der KI-Zeichnungen schwankt; Prompt erzwingt einfache Formen. Schlechte Anleitung → einfach nochmal erzeugen. Löschen-Knopf erst bei Bedarf.

## Dem Bauenden überlassen
- Genaues Prompt-Wording, Farben/Schrift, aktuelles Gemini-Modell als Standard.
