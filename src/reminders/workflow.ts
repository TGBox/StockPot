export const WORKFLOW_FILE = '.github/workflows/erinnerungen.yml';
/** Built from `send.ts`. Loaded on every run, so an update of the app also updates the reminders. */
const SCRIPT = 'https://tgbox.github.io/StockPot/erinnerungen.mjs';

function workflowText(timeZone: string): string {
  return `# Schickt jeden Morgen eine Nachricht, wenn Lebensmittel in StockPot bald ablaufen.
name: Erinnerungen

on:
  schedule:
    # Minute und Stunde. Nicht zur vollen Stunde, weil GitHub dann überlastet ist.
    - cron: '7 8 * * *'
      timezone: '${timeZone}'
  push:
    paths:
      - erinnerungen.json
      - ${WORKFLOW_FILE}
  workflow_dispatch:

permissions:
  contents: read

jobs:
  senden:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    env:
      TZ: '${timeZone}'
    steps:
      - uses: actions/checkout@v7
        with:
          persist-credentials: false
      - name: Nachricht senden
        run: |
          curl -fsSL --retry 3 -o "$RUNNER_TEMP/erinnerungen.mjs" ${SCRIPT}
          node "$RUNNER_TEMP/erinnerungen.mjs"
`;
}

/** GitHub's form for a new file, filled in. The app's token must not be able to add workflows. */
export function newWorkflowUrl(repo: string, branch: string, timeZone: string): string {
  const query = new URLSearchParams({ filename: WORKFLOW_FILE, value: workflowText(timeZone) });
  return `https://github.com/${repo}/new/${encodeURIComponent(branch)}?${query}`;
}
