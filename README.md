# ✏️ Zeichne mit Lorenz

Kinder tippen ein, was sie malen möchten. Stifti erstellt eine Schritt-für-Schritt-Anleitung für Buntstifte: Ein Stift zeichnet jeden Schritt vor, der Text wird vorgelesen.

- **Webseite:** GitHub Pages (Ordner `public/`, automatisch per GitHub Action bei Push auf `main`).
- **Speicher + KI-Anfrage:** Cloudflare Worker (`worker/`) mit D1-Datenbank `zeichne`.
- Anschauen geht ohne Schlüssel. Neue Bilder brauchen einen eigenen [Gemini-API-Schlüssel](https://aistudio.google.com/apikey). Er wird nur im Browser gespeichert und nur für diese Anfrage an den Worker geschickt, der ihn an Google weiterreicht und nie speichert.

## Worker ändern / deployen

```bash
cd worker
npx wrangler deploy
```

KI-Modelle: `gemini-flash-latest`, dann `gemini-flash-lite-latest`, dann neuestes `gemini-*-hydrogen` (bei Überlastung oder Fehler das nächste). Siehe `modelChain` in `worker/worker.js`.

## Lokal testen

```bash
cd worker && npx wrangler dev --port 8787     # Worker mit lokaler Datenbank
cd public && python3 -m http.server 5500       # Seite: http://localhost:5500
```

Lokale Datenbank einrichten: `npx wrangler d1 migrations apply zeichne --local && npx wrangler d1 execute zeichne --local --file=seed.sql`

## Bild löschen

```bash
cd worker
npx wrangler d1 execute zeichne --remote --command "DELETE FROM guides WHERE id = '<id>'"
```

## Tests

`node --test`
