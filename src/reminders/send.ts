/** Runs once a day as a GitHub Action in the private data repository, see `workflow.ts`. */
import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { toIsoDate } from '../domain/dates';
import { reminderFor, type Message } from '../domain/reminder';
import { parseFile } from '../sync/syncKitchen';
import { OTHER_CHANGE, parseReminders, REMINDER_FILE } from './reminderFile';
import { sendPush } from './webPush';

const CONFIRMATION: Message = {
  title: 'Erinnerungen sind an',
  body: 'StockPot meldet sich morgens, wenn etwas bald abläuft.',
};

async function readOptional(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch (error) {
    if ((error as { code?: string }).code === 'ENOENT') return null;
    throw error;
  }
}

/** Whether the run was started by a change that only the app needs to know of. */
async function isSilentChange(): Promise<boolean> {
  const event = JSON.parse(await readFile(process.env.GITHUB_EVENT_PATH ?? '', 'utf8')) as {
    head_commit?: { message: string } | null;
  };
  return event.head_commit?.message.startsWith(OTHER_CHANGE) ?? false;
}

async function run(): Promise<void> {
  const file = await readOptional(REMINDER_FILE);
  const reminders = file && parseReminders(file);
  if (!reminders || !reminders.devices.length) return console.log('Kein Gerät eingerichtet.');

  let { devices } = reminders;
  let message: Message | null;
  if (process.env.GITHUB_EVENT_NAME === 'push') {
    message = (await isSilentChange()) ? null : CONFIRMATION;
    devices = devices.slice(-1);
  } else {
    const kitchen = await readOptional('stockpot.json');
    const food = kitchen ? parseFile(kitchen).food : [];
    message = reminderFor(food, toIsoDate(new Date()), reminders.leadDays);
  }
  if (!message) return console.log('Heute gibt es nichts zu melden.');

  const text = JSON.stringify(message);
  const results = await Promise.all(
    devices.map((device) =>
      sendPush(device, reminders.keys, text).catch((error: unknown) => String(error)),
    ),
  );
  // The endpoint is as good as an address, so only its host goes into the log.
  results.forEach((result, index) =>
    console.log(`${new URL(devices[index].endpoint).host}: ${result}`),
  );
  const isSent = (result: number | string) =>
    typeof result === 'number' && result >= 200 && result < 300;
  // One lost device is normal. When none was reached, GitHub reports the failed run by mail.
  if (!results.some(isSent)) throw new Error('Kein Gerät wurde erreicht.');
}

await run();
