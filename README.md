# ✏️ Zeichne mit Lorenz

Kinder tippen ein, was sie malen möchten. Die App erstellt eine Schritt-für-Schritt-Anleitung für Buntstifte: Ein Stift zeichnet jeden Schritt vor, der Text wird vorgelesen.

## Einrichten (einmalig, für Erwachsene)

1. Node.js ab Version 20 installieren.
2. Einen Gemini-API-Schlüssel holen: https://aistudio.google.com/apikey
3. `.env.example` nach `.env` kopieren und den Schlüssel eintragen.

## Starten

```bash
node --env-file=.env server.js
```

Dann im Browser öffnen: http://localhost:3000

## Gut zu wissen

- Jede Anleitung wird als Datei in `guides/` gespeichert. Zum Löschen einfach die Datei löschen.
- Ein anderes Modell kann in `.env` mit `GEMINI_MODEL` gewählt werden (Standard: `gemini-4-hydrogen`).
- Eine Anleitung dauert etwa 30–120 Sekunden. Ist das Modell überlastet, erscheint ein Hinweis zum erneuten Versuchen.
- Tests: `node --test`
