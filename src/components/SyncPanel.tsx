import { useState, type FormEvent } from 'react';
import type { SyncState } from '../hooks/useSync';
import { parseRepo, type GithubSettings, type SyncProblem } from '../sync/githubFile';

interface Props {
  state: SyncState;
  onConnect: (settings: GithubSettings) => Promise<SyncProblem | undefined>;
  onSync: () => void;
  onDisconnect: () => void;
}

const NEW_REPO =
  'https://github.com/new?name=stockpot-daten&visibility=private&owner=@me&description=Daten+der+App+StockPot';
const NEW_TOKEN =
  'https://github.com/settings/personal-access-tokens/new?name=StockPot&expires_in=366&contents=write';

export const SYNC_PROBLEMS: Record<SyncProblem, string> = {
  offline:
    'GitHub ist gerade nicht erreichbar. Deine Änderungen bleiben hier gespeichert und werden später abgeglichen.',
  busy: 'GitHub nimmt gerade nichts an. StockPot versucht es gleich noch einmal.',
  token:
    'GitHub nimmt den Zugangsschlüssel nicht an. Vielleicht ist er abgelaufen. Erstell einen neuen und verbinde dich noch einmal.',
  missing:
    'Dieses Repo wurde nicht gefunden. Prüf den Namen und ob der Zugangsschlüssel für genau dieses Repo gilt.',
  public: 'Dieses Repo ist öffentlich, jeder könnte deinen Vorrat lesen. Nimm ein privates Repo.',
  readonly:
    'Der Zugangsschlüssel darf hier nicht schreiben. Gib ihm bei GitHub unter „Contents“ das Recht „Read and write“.',
  unreadable:
    'Die Datei stockpot.json im Repo ist beschädigt oder kommt von einer neueren Version. Sie wurde nicht verändert. Schließ die App und öffne sie neu.',
  storage: 'Der Browser konnte nicht speichern. Gib Speicherplatz frei.',
  unknown: 'Der Abgleich hat nicht geklappt. Versuch es später noch einmal.',
};

export function syncSummary({ repo, running, lastSync, problem }: SyncState): string {
  if (!repo) return 'Aus. Dein Vorrat liegt nur auf diesem Gerät.';
  if (problem) return SYNC_PROBLEMS[problem];
  if (running || !lastSync) return 'Wird abgeglichen';
  const time = lastSync.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  return `Zuletzt abgeglichen um ${time} Uhr`;
}

export function SyncPanel({ state, onConnect, onSync, onDisconnect }: Props) {
  const [repo, setRepo] = useState(state.repo ?? '');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isOn = state.repo !== undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const name = parseRepo(repo);
    const key = token.trim();
    if (!name) return setError('Gib das Repo so an: dein-name/stockpot-daten');
    if (/^gh[a-z]_/.test(key)) {
      return setError(
        'Dieser Schlüssel gilt für alle deine Repos. Erstell über den Link einen, der nur für dieses Repo gilt.',
      );
    }
    if (!key) return setError('Füg den Zugangsschlüssel ein.');
    setBusy(true);
    setError('');
    const problem = await onConnect({ repo: name, token: key });
    setBusy(false);
    if (problem) setError(SYNC_PROBLEMS[problem]);
    else setToken('');
  }

  return (
    <>
      {isOn && (
        <>
          <p>
            Verbunden mit <b>{state.repo}</b>
          </p>
          <p className={state.problem ? 'error' : 'muted'} role="status">
            {syncSummary(state)}
          </p>
          <div className="actions">
            <button type="button" className="button" disabled={state.running} onClick={onSync}>
              Jetzt abgleichen
            </button>
            <button type="button" className="button secondary" onClick={onDisconnect}>
              Trennen
            </button>
          </div>
        </>
      )}
      {(!isOn || state.needsHelp) && (
        <>
          {!isOn && (
            <p>
              Handy und PC teilen sich deinen Vorrat über eine Datei in einem privaten GitHub-Repo.
              Das richtest du auf jedem Gerät einmal ein.
            </p>
          )}
          <ol className="setup">
            <li>
              <a href={NEW_REPO} target="_blank" rel="noreferrer">
                Privates Repo anlegen
              </a>
              <p className="muted">
                Nur beim ersten Gerät. Lass „Private“ ausgewählt und tipp auf „Create repository“.
              </p>
            </li>
            <li>
              <a href={NEW_TOKEN} target="_blank" rel="noreferrer">
                Zugangsschlüssel erstellen
              </a>
              <p className="muted">
                Wähl unter „Repository access“ den Punkt „Only select repositories“ und dort nur
                dieses Repo. Unter „Permissions“ muss „Contents“ auf „Read and write“ stehen. Für
                jedes Gerät am besten einen eigenen.
              </p>
            </li>
            <li>Beides hier eintragen</li>
          </ol>
          <form className="food-form" onSubmit={(event) => void submit(event)} noValidate>
            <label className="wide">
              Repo
              <input
                autoCapitalize="none"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder="dein-name/stockpot-daten"
                value={repo}
                onChange={(event) => setRepo(event.target.value)}
              />
            </label>
            <label className="wide">
              Zugangsschlüssel
              <input
                type="password"
                autoComplete="off"
                placeholder="github_pat_…"
                value={token}
                onChange={(event) => setToken(event.target.value)}
              />
            </label>
            {error && (
              <p className="wide error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="button wide" disabled={busy}>
              {busy ? 'Wird verbunden' : 'Verbinden'}
            </button>
          </form>
          <p className="muted">
            Der Schlüssel bleibt in diesem Browser und geht nur an GitHub. Du kannst ihn dort
            jederzeit löschen.
          </p>
        </>
      )}
    </>
  );
}
