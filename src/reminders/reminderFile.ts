import { DEFAULT_LEAD_DAYS } from '../domain/reminder';
import { ConflictError, SyncError, type RemoteFile } from '../sync/githubFile';
import { createPushKeys, type PushKeys, type PushTarget } from './webPush';

export const REMINDER_FILE = 'erinnerungen.json';
const FORMAT = 1;
const ATTEMPTS = 4;

export interface Reminders {
  /** Sign every message, so only this repository can write to the devices. */
  keys: PushKeys;
  leadDays: number;
  /** In the order they were added. */
  devices: PushTarget[];
}

/** Commit messages; the daily job looks at them to tell a new device from other changes. */
export const DEVICE_ADDED = 'StockPot: Erinnerungen eingeschaltet';
export const OTHER_CHANGE = 'StockPot: Erinnerungen geändert';

const isText = (value: unknown) => typeof value === 'string';

export function parseReminders(text: string): Reminders {
  try {
    const { format, keys, leadDays, devices } = JSON.parse(text) as Reminders & { format: number };
    const isValid =
      format === FORMAT &&
      isText(keys.publicKey) &&
      typeof keys.privateKey === 'object' &&
      typeof leadDays === 'number' &&
      devices.every(
        ({ endpoint, p256dh, auth }) =>
          isText(endpoint) && endpoint.startsWith('https://') && isText(p256dh) && isText(auth),
      );
    if (!isValid) throw new Error('Unknown format');
    return { keys, leadDays, devices };
  } catch {
    // Never replace a file that this version does not understand.
    throw new SyncError('unreadable');
  }
}

/**
 * Applies a change to the newest version of the file and creates it when missing.
 * `change` returns its argument when there is nothing to do.
 */
export async function updateReminders(
  file: RemoteFile,
  change: (reminders: Reminders) => Reminders,
  message = OTHER_CHANGE,
): Promise<Reminders> {
  for (let attempt = 1; ; attempt++) {
    const remote = await file.read();
    const current = remote
      ? parseReminders(remote.text)
      : { keys: await createPushKeys(), leadDays: DEFAULT_LEAD_DAYS, devices: [] };
    const next = change(current);
    if (remote && next === current) return current;
    try {
      const text = JSON.stringify({ format: FORMAT, ...next }, null, 2);
      await file.write(text, remote?.version, message);
      return next;
    } catch (error) {
      if (!(error instanceof ConflictError)) throw error;
      if (attempt === ATTEMPTS) throw new SyncError('busy');
    }
  }
}
