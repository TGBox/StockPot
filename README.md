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
- **Geöffnet:** ein Tipp verkürzt die Haltbarkeit passend zum Lebensmittel, zum Beispiel bei Milch auf
  drei Tage. Bei mehreren Packungen wird nur eine geöffnet. Die Tage sind vorsichtige Richtwerte
  (`src/domain/opening.ts`), die Angabe auf der Packung geht vor.
- **Gefrierfach:** „Einfrieren“ verlängert die Haltbarkeit, „Auftauen“ verkürzt sie wieder, bei mehreren
  Packungen oder Portionen für eine davon. Auch das sind vorsichtige Richtwerte
  (`src/domain/freezing.ts`).
- **Reste:** nach dem Kochen übrige Portionen in den Kühlschrank (3 Tage) oder ins Gefrierfach legen.
- **Barcode:** einzelne Produkte mit der Kamera, einem Foto oder der Nummer eintragen. Gelesen wird auf
  dem Gerät, nur die Nummer geht an [Open Food Facts](https://de.openfoodfacts.org) (Daten unter ODbL).
  Unbekannte Produkte merkt sich StockPot unter dem eingegebenen Namen.
- **Wegwerf-Statistik:** zeigt im Vorrat, welcher Anteil weggeworfen wurde, was am häufigsten
  und wie viel Geld das war. Preise kommen vom Kassenzettel oder von Hand. Rabatte, die dort in einer
  eigenen Zeile stehen, werden nicht abgezogen.
- **Rezepte:** speichern, mit dem Vorrat abgleichen und für die nächsten sieben Tage einplanen. „Heute“
  schlägt Rezepte vor, die bald ablaufende Lebensmittel verbrauchen.
- **Wochenplan-Vorschlag:** füllt die freien Tage mit gespeicherten Rezepten, bald Ablaufendes zuerst.
  Jeder Tag lässt sich vor dem Übernehmen ändern.
- **Rezepte aus dem Internet:** Link oder kopierten Text einfügen, prüfen und speichern. Einen Link lädt
  der Dienst [Jina Reader](https://jina.ai/reader), weil Browser fremde Seiten nicht lesen dürfen. Er
  erfährt die Adresse des Rezepts, aber nichts aus dem Vorrat. Text wird auf dem Gerät gelesen.
- **Gekocht:** Verbrauchtes und weggeworfene Reste in einem Schritt aus dem Vorrat austragen.
- **Einkauf:** fehlende Zutaten aus Rezepten sammeln, eigene Einträge ergänzen und Gekauftes in den
  Vorrat übernehmen.
- **Grundvorrat:** festlegen, was immer da sein soll, zum Beispiel „2 Packungen Nudeln“. Ist weniger im
  Vorrat, kommt der Rest von selbst auf die Einkaufsliste.
- **Erinnerungen:** eine Benachrichtigung am Morgen, wenn etwas bald abläuft, auch bei geschlossener
  App. Braucht den Abgleich.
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

Alle Geräte lesen dieselbe Datei, auch solche mit einer älteren Version der App. Neues kommt deshalb nur
als zusätzliches, optionales Feld dazu. Eingefrorenes behält zum Beispiel den Ort `fridge` oder `pantry`
und trägt zusätzlich `frozen`, denn einen unbekannten Ort würde eine ältere Version ablehnen.

## Erinnerungen

Ein geplanter GitHub-Actions-Workflow im privaten Daten-Repo liest jeden Morgen `stockpot.json` und
schickt den eingeschalteten Geräten eine verschlüsselte Web-Push-Nachricht. Ein eigener Server ist
nicht nötig. Einrichten lässt sich das unter „Einstellungen“ und „Erinnerungen“:

- **Je Gerät:** einschalten. Die App trägt das Gerät in `erinnerungen.json` im Daten-Repo ein. Dort
  liegt auch der Schlüssel, der die Nachrichten signiert.
- **Einmal:** über den Link in der App `.github/workflows/erinnerungen.yml` anlegen. Der
  Zugangsschlüssel der App darf das absichtlich nicht selbst. Die Uhrzeit steht in dieser Datei.

Der Workflow lädt bei jedem Lauf `erinnerungen.mjs` von der veröffentlichten App, gebaut aus
`src/reminders/send.ts`. Nach Änderungen daran genügt also `npm run deploy`. Auf dem iPhone kommen
Benachrichtigungen nur an, wenn StockPot über „Zum Home-Bildschirm“ installiert ist. GitHub kann den
täglichen Lauf verzögern und bei hoher Last ausfallen lassen.

## Projektstruktur

```
StockPot/
├── src/
│   ├── barcode/      Barcode lesen und Produkt nachschlagen
│   ├── components/   Oberfläche
│   ├── domain/       Regeln für Lebensmittel und Datum, ohne React
│   ├── hooks/        Zustand der App
│   ├── ocr/          Texterkennung für Kassenzettel
│   ├── recipes/      Rezepte aus dem Internet laden
│   ├── reminders/    Erinnerungen: Einrichtung und täglicher Versand
│   ├── storage/      Speicherung im Browser
│   ├── sync/         Abgleich über GitHub
│   ├── App.tsx
│   ├── themes.css    Farben, Schriften und Ecken je Theme
│   └── style.css
├── tests/
├── public/
└── vite.config.ts
```
