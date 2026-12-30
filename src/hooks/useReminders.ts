import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEVICE_ADDED,
  parseReminders,
  REMINDER_FILE,
  updateReminders,
  type Reminders,
} from '../reminders/reminderFile';
import { fromBase64Url, type PushTarget } from '../reminders/webPush';
import { newWorkflowUrl, WORKFLOW_FILE } from '../reminders/workflow';
import {
  createGithubFile,
  SyncError,
  type GithubSettings,
  type SyncProblem,
} from '../sync/githubFile';

export const REMINDER_KEY = 'stockpot.reminders.v1';

export type ReminderProblem = SyncProblem | 'denied' | 'push';

export interface ReminderState {
  isSupported: boolean;
  /** Reminders reach this device. */
  isOn: boolean;
  /** Known once the repository was read. */
  leadDays?: number;
  /** Where to add the daily job; missing while unknown or when it is already there. */
  workflowUrl?: string;
  problem?: ReminderProblem;
}

/** What this device registered, to notice when the browser replaced or dropped it. */
interface Registration {
  repo: string;
  endpoint: string;
}

class ReminderError extends Error {
  constructor(readonly problem: ReminderProblem) {
    super(problem);
  }
}

const isSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

function loadRegistration(): Registration | null {
  try {
    const stored = JSON.parse(
      localStorage.getItem(REMINDER_KEY) ?? 'null',
    ) as Partial<Registration> | null;
    return typeof stored?.repo === 'string' && typeof stored.endpoint === 'string'
      ? { repo: stored.repo, endpoint: stored.endpoint }
      : null;
  } catch {
    return null;
  }
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const worker = await navigator.serviceWorker.getRegistration();
  return (await worker?.pushManager.getSubscription()) ?? null;
}

async function subscribe(publicKey: string): Promise<PushTarget> {
  try {
    // A subscription only works with the key it was made for, so start afresh.
    await (await currentSubscription())?.unsubscribe();
    const worker = await navigator.serviceWorker.getRegistration();
    if (!worker) throw new Error('No service worker');
    const subscription = await worker.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: fromBase64Url(publicKey),
    });
    const { endpoint, keys } = subscription.toJSON();
    if (!endpoint || !keys) throw new Error('Incomplete subscription');
    return { endpoint, p256dh: keys.p256dh, auth: keys.auth };
  } catch {
    throw new ReminderError('push');
  }
}

/** Adds this device to the reminders and takes out what it had registered before. */
async function register(settings: GithubSettings): Promise<Reminders> {
  const file = createGithubFile(settings, REMINDER_FILE);
  // Creates the keys when this is the first device.
  const { keys } = await updateReminders(file, (reminders) => reminders);
  const device = await subscribe(keys.publicKey);
  const before = loadRegistration()?.endpoint;
  const reminders = await updateReminders(
    file,
    (current) => ({
      ...current,
      devices: [...current.devices.filter(({ endpoint }) => endpoint !== before), device],
    }),
    DEVICE_ADDED,
  );
  localStorage.setItem(
    REMINDER_KEY,
    JSON.stringify({ repo: settings.repo, endpoint: device.endpoint }),
  );
  return reminders;
}

const problemOf = (error: unknown): ReminderProblem =>
  error instanceof SyncError || error instanceof ReminderError ? error.problem : 'unknown';

/** Daily reminders, sent by a job in the repository that also holds the synced data. */
export function useReminders(settings: GithubSettings | null) {
  const [registration, setRegistration] = useState(loadRegistration);
  const [leadDays, setLeadDays] = useState<number>();
  const [workflowUrl, setWorkflowUrl] = useState<string>();
  const [problem, setProblem] = useState<ReminderProblem>();
  const checked = useRef(false);

  const isOn =
    registration !== null &&
    registration.repo === settings?.repo &&
    isSupported() &&
    Notification.permission === 'granted';

  const attempt = useCallback(async (action: () => Promise<void>) => {
    try {
      await action();
      setProblem(undefined);
    } catch (error) {
      setProblem(problemOf(error));
    }
    setRegistration(loadRegistration());
  }, []);

  // Browsers replace or drop a subscription now and then, which would end the reminders silently.
  useEffect(() => {
    if (!settings || !isOn || checked.current) return;
    checked.current = true;
    void attempt(async () => {
      const subscription = await currentSubscription();
      if (subscription?.endpoint !== loadRegistration()?.endpoint) await register(settings);
    });
  }, [settings, isOn, attempt]);

  /** Reads what the repository says about reminders. */
  const refresh = useCallback(async () => {
    if (!settings) return;
    await attempt(async () => {
      const [branch, workflow, file] = await Promise.all([
        createGithubFile(settings).check(),
        createGithubFile(settings, WORKFLOW_FILE).read(),
        createGithubFile(settings, REMINDER_FILE).read(),
      ]);
      const { timeZone } = Intl.DateTimeFormat().resolvedOptions();
      setWorkflowUrl(workflow ? undefined : newWorkflowUrl(settings.repo, branch, timeZone));
      if (file) setLeadDays(parseReminders(file.text).leadDays);
    });
  }, [settings, attempt]);

  const enable = () =>
    attempt(async () => {
      if (!settings) return;
      // Has to come first: the browser only asks right after a tap.
      if ((await Notification.requestPermission()) !== 'granted') {
        throw new ReminderError('denied');
      }
      checked.current = true;
      setLeadDays((await register(settings)).leadDays);
    });

  /** Always ends the reminders on this device, even when the repository cannot be reached. */
  const disable = () =>
    attempt(async () => {
      const own = loadRegistration();
      localStorage.removeItem(REMINDER_KEY);
      if (isSupported()) await (await currentSubscription())?.unsubscribe();
      if (!own || own.repo !== settings?.repo) return;
      await updateReminders(createGithubFile(settings, REMINDER_FILE), (current) => ({
        ...current,
        devices: current.devices.filter(({ endpoint }) => endpoint !== own.endpoint),
      }));
    });

  const changeLeadDays = (days: number) =>
    attempt(async () => {
      if (!settings) return;
      const file = createGithubFile(settings, REMINDER_FILE);
      setLeadDays(
        (await updateReminders(file, (current) => ({ ...current, leadDays: days }))).leadDays,
      );
    });

  const state: ReminderState = {
    isSupported: isSupported(),
    isOn,
    leadDays,
    workflowUrl,
    problem,
  };
  return { state, refresh, enable, disable, changeLeadDays };
}
