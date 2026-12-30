# StockPot

A Typescript app for keeping track of groceries in the pantry and the fridge.

Modernes Web-Frontend mit **Vite**, **TypeScript** und **React 19**.

## Schnellstart

Voraussetzung: [Node.js](https://nodejs.org/) (Version >= 20)

```bash
# Abhängigkeiten installieren
npm install

# Lokalen Entwicklungsserver starten
npm run dev

# Tests mit Vitest ausführen
npm run test

# Produktions-Bundle bauen
npm run build

# Vorschau des Produktions-Builds
npm run preview

# Linter & Formatter ausführen
npm run lint
npm run format

# Aktuellen Stand auf GitHub Pages veröffentlichen
npm run deploy
```

Zum Ausprobieren auf dem Handy im selben WLAN: `npm run dev -- --host` starten und die angezeigte
Netzwerkadresse öffnen. Installation und Offline-Nutzung gehen nur über HTTPS oder `localhost`.

Veröffentlicht wird der Branch `gh-pages` unter <https://tgbox.github.io/StockPot/>.

## Funktionen

- **Heute:** zeigt, was zuerst gegessen werden sollte.
- **Vorrat:** Lebensmittel eintragen, ändern, suchen und nach Ort filtern.
- **Kassenzettel:** fotografieren, erkannte Lebensmittel prüfen und gesammelt übernehmen. Die
  Texterkennung (Tesseract) läuft auf dem Gerät, das Foto wird nicht hochgeladen. Beim ersten Zettel
  werden dafür einmalig etwa 5 MB geladen.
- **Rezepte:** speichern, mit dem Vorrat abgleichen und für die nächsten sieben Tage einplanen. „Heute“
  schlägt Rezepte vor, die bald ablaufende Lebensmittel verbrauchen.
- **Gekocht:** Verbrauchtes und weggeworfene Reste in einem Schritt aus dem Vorrat austragen.
- **Einkauf:** fehlende Zutaten aus Rezepten sammeln, eigene Einträge ergänzen und Gekauftes in den
  Vorrat übernehmen.
- **Aussehen:** sechs Themes, jeweils hell, dunkel oder passend zum Gerät.
- Als App installierbar und ohne Netz nutzbar.

Ohne Abgleich liegen die Daten nur im Browser des jeweiligen Geräts, und wer die Browserdaten löscht,
löscht auch den Vorrat.

## Geräte abgleichen

Unter „Einstellungen“ und „Geräte abgleichen“ lässt sich ein **privates** GitHub-Repo verbinden. Die App
speichert dort die Datei `stockpot.json` und führt Änderungen Eintrag für Eintrag zusammen, die
spätere Änderung gewinnt. Ohne Netz wird weiter lokal gespeichert und später abgeglichen.

Nötig ist je Gerät ein Fine-grained Personal Access Token, der nur für dieses eine Repo gilt und
„Contents: Read and write“ darf. Er liegt im `localStorage` des Browsers und geht nur an
`api.github.com`. Andere Seiten unter derselben Adresse (`tgbox.github.io`) könnten ihn lesen,
deshalb sollten dort nur eigene, vertrauenswürdige Seiten liegen.

## Projektstruktur

```
StockPot/
├── src/
│   ├── components/   Oberfläche
│   ├── domain/       Regeln für Lebensmittel und Datum, ohne React
│   ├── hooks/        Zustand der App
│   ├── ocr/          Texterkennung für Kassenzettel
│   ├── storage/      Speicherung im Browser
│   ├── sync/         Abgleich über GitHub
│   ├── App.tsx
│   ├── themes.css    Farben, Schriften und Ecken je Theme
│   └── style.css
├── tests/
├── public/
└── vite.config.ts
```
