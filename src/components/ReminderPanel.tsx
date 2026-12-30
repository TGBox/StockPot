import { useEffect, useState } from 'react';
import { DEFAULT_LEAD_DAYS, LEAD_DAYS } from '../domain/reminder';
import type { ReminderProblem, ReminderState } from '../hooks/useReminders';
import { SYNC_PROBLEMS } from './SyncPanel';

interface Props {
  state: ReminderState;
  hasSync: boolean;
  onOpenSync: () => void;
  onRefresh: () => Promise<void>;
  onEnable: () => Promise<void>;
  onDisable: () => Promise<void>;
  onLeadDays: (days: number) => Promise<void>;
}

const PROBLEMS: Record<ReminderProblem, string> = {
  ...SYNC_PROBLEMS,
  offline: 'GitHub ist gerade nicht erreichbar. Versuch es später noch einmal.',
  busy: 'GitHub nimmt gerade nichts an. Versuch es gleich noch einmal.',
  unreadable:
    'Die Datei erinnerungen.json im Repo ist beschädigt oder kommt von einer neueren Version. Schließ die App und öffne sie neu.',
  unknown: 'Das hat nicht geklappt. Versuch es später noch einmal.',
  denied:
    'Benachrichtigungen sind für StockPot nicht erlaubt. Erlaub sie in den Einstellungen des Geräts oder Browsers und versuch es noch einmal.',
  push: 'Der Browser konnte die Benachrichtigungen nicht einrichten. Schließ die App, öffne sie neu und versuch es noch einmal.',
};

export function reminderSummary({ isOn, problem }: ReminderState): string {
  if (problem) return PROBLEMS[problem];
  return isOn ? 'An auf diesem Gerät' : 'Aus auf diesem Gerät';
}

export function ReminderPanel({
  state,
  hasSync,
  onOpenSync,
  onRefresh,
  onEnable,
  onDisable,
  onLeadDays,
}: Props) {
  const [busy, setBusy] = useState(false);
  const { isSupported, isOn, leadDays = DEFAULT_LEAD_DAYS, workflowUrl, problem } = state;

  useEffect(() => {
    if (!hasSync) return;
    const refresh = () => {
      if (document.visibilityState === 'visible') void onRefresh();
    };
    refresh();
    // Someone may come back from adding the daily job at GitHub.
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, [hasSync, onRefresh]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    await action();
    setBusy(false);
  }

  if (!hasSync) {
    return (
      <>
        <p>
          Die Erinnerungen verschickt dein privates GitHub-Repo, damit sie auch bei geschlossener
          App ankommen. Richte dafür zuerst den Abgleich ein.
        </p>
        <button type="button" className="button start" onClick={onOpenSync}>
          Abgleich einrichten
        </button>
      </>
    );
  }

  return (
    <>
      <p>
        StockPot meldet sich morgens gegen 8 Uhr, wenn etwas bald abläuft, auch bei
        geschlossener App. An Tagen ohne Ablaufendes bleibt es still.
      </p>
      {problem && (
        <p className="error" role="alert">
          {PROBLEMS[problem]}
        </p>
      )}
      {isSupported ? (
        <button
          type="button"
          className={isOn ? 'button secondary start' : 'button start'}
          disabled={busy}
          onClick={() => void run(isOn ? onDisable : onEnable)}
        >
          {isOn ? 'Auf diesem Gerät ausschalten' : 'Auf diesem Gerät einschalten'}
        </button>
      ) : (
        <p>
          Dieser Browser kann keine Benachrichtigungen empfangen. Auf dem iPhone geht es nur in der
          installierten App: Tipp in Safari auf „Teilen“ und „Zum Home-Bildschirm“.
        </p>
      )}
      {isOn && (
        <div className="food-form">
          <label className="wide">
            Wie früh erinnern?
            <select
              value={leadDays}
              disabled={busy}
              onChange={(event) => void run(() => onLeadDays(Number(event.target.value)))}
            >
              {LEAD_DAYS.map((days) => (
                <option key={days} value={days}>
                  {days === 1 ? '1 Tag vorher' : `${days} Tage vorher`}
                </option>
              ))}
            </select>
          </label>
          <p className="wide muted">Gilt für alle Geräte.</p>
        </div>
      )}
      {workflowUrl && (
        <section className="setup-step">
          <h3>Einmal nötig: täglichen Versand anlegen</h3>
          <p>
            Der Link öffnet bei GitHub eine fertig ausgefüllte Datei. Tipp dort auf „Commit changes“
            und bestätige. Am PC geht das am einfachsten.
          </p>
          <a href={workflowUrl} target="_blank" rel="noreferrer">
            Versand bei GitHub anlegen
          </a>
          <p className="muted">
            Danach kommt nach etwa einer Minute eine Nachricht zur Bestätigung, wenn die
            Erinnerungen auf einem Gerät eingeschaltet sind.
          </p>
        </section>
      )}
    </>
  );
}
