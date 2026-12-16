# Zeichne mit Lorenz – Online-Version (GitHub Pages + Cloudflare)

Erweitert `2026-12-16-zeichne-mit-lorenz-design.md`. Anleitungsformat, Validierung, Prompt-Regeln bleiben gleich.

## Zweck
App öffentlich nutzbar. Jeder sieht Sammlung ohne Key. Neue Zeichnung braucht eigenen Gemini-Key, im Browser gespeichert. Oberfläche lustiger, kindgerechter.

## Entscheidungen (Nutzer)
- Hosting Webseite: GitHub Pages (Account `maierhoferl`).
- Speicher: Cloudflare (Worker + D1), inkl. bestehender Zeichnungen (Haus, Fuchs).
- Sehen: jeder. Speichern: jeder mit eigenem Gemini-Key.
- Worker ruft Gemini selbst auf (Key wird durchgereicht, nie gespeichert/geloggt), damit nur echte, geprüfte Gemini-Ausgaben gespeichert werden.

## Ansätze
1. **Gewählt:** Browser → Worker (Thema + Key) → Gemini → Worker validiert → D1. Inhalte kontrolliert, Prompt serverseitig fest. Kosten: Key passiert eigenen Worker.
2. Browser → Gemini direkt → Worker speichert. Key sieht nur Google, aber jeder könnte ohne Key beliebigen Text speichern. Verworfen.

## Architektur
- `public/index.html` → GitHub Pages (Deploy per GitHub Action, nur Ordner `public/`).
- `worker/worker.js` + `worker/wrangler.toml` → Cloudflare Worker, D1-Datenbank `zeichne`, nutzt `guide.js` (cleanTopic, validateGuide, makeId, isValidId, buildPrompt, GUIDE_SCHEMA).
- Lokaler Node-Server `server.js` entfällt (ersetzt durch Worker; lokal testen mit `wrangler dev`).

## Worker-API
- `GET /guides` → alle `{id,title,steps,created}`, neueste zuerst.
- `GET /guides/:id` → eine Anleitung, 404 bei ungültiger/unbekannter id.
- `POST /guides` Body `{topic}`, Header `X-Gemini-Key` → 201 Anleitung | 400 Thema | 401 Key fehlt/falsch | 429 zu viele | 502 Gemini-Fehler/ungültig | 503-artige Überlast → kindgerechte Meldung.
- CORS nur für `https://maierhoferl.github.io` und `http://localhost:*`.
- Rate-Limit (Cloudflare Rate-Limiting-Binding): 3 neue Zeichnungen pro Minute pro IP.
- Modell per `GEMINI_MODEL`-Variable, Standard `gemini-4-hydrogen`.

## Daten
D1-Tabelle `guides(id TEXT PRIMARY KEY, title TEXT, steps TEXT /*JSON*/, created TEXT)`. Migration legt Tabelle an; Seed-SQL aus `guides/*.json` (Haus, Fuchs). Löschen unpassender Zeichnungen: Cloudflare-Dashboard / `wrangler d1 execute`.

## Key-Sicherheit
- Eingabe `type=password`, gespeichert in `localStorage`, nur bei „Neue Zeichnung“ abgefragt, Knopf „Schlüssel vergessen“.
- Key nur im Header an eigenen Worker über HTTPS. Worker speichert/loggt Key nie, Fehlerlogs ohne Header.
- Seite: Content-Security-Policy (keine fremden Skripte, `connect-src` nur Worker) → XSS kann Key nicht abgreifen. LLM-Texte nur per `textContent`.
- Hinweis: alle Pages-Projekte unter `maierhoferl.github.io` teilen sich localStorage.

## Oberfläche (lustiger)
Bunte Farben, große runde Knöpfe, Maskottchen-Stift, Karten-Galerie, lustige wechselnde Wartesprüche während Gemini arbeitet (dauert bis ~2 Min), Konfetti bei „Fertig“. Animation + Vorlesen wie bisher.

## Einrichtung durch Nutzer (einmalig)
Kostenloses Cloudflare-Konto, `npx wrangler login`. Rest (D1 anlegen, Worker deployen, GitHub-Repo + Pages) erledigt Claude.

## Prüfung
- Bestehende `node --test` für `guide.js`.
- Worker-Test mit `wrangler dev` + curl (Liste, 404, 400, 401 ohne Key, echte Erstellung).
