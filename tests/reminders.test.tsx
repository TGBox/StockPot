import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { REMINDER_KEY } from '../src/hooks/useReminders';
import { SYNC_KEY } from '../src/hooks/useSync';
import { DEVICE_ADDED, parseReminders, REMINDER_FILE } from '../src/reminders/reminderFile';
import { WORKFLOW_FILE } from '../src/reminders/workflow';
import { createLocalKitchenStore } from '../src/storage/kitchenStore';
import { createFakeGithub } from './fakeGithub';

const button = (name: string | RegExp) => screen.getByRole('button', { name });

/** Acts like the push part of a browser that hands out a new address for every subscription. */
function createFakePush() {
  let count = 0;
  const push = {
    current: null as string | null,
    permission: 'default' as NotificationPermission,
    answer: 'granted' as NotificationPermission,
  };
  const subscription = () =>
    push.current && {
      endpoint: push.current,
      unsubscribe: () => Promise.resolve((push.current = null)),
      toJSON: () => ({ endpoint: push.current, keys: { p256dh: 'key', auth: 'auth' } }),
    };
  const pushManager = {
    getSubscription: () => Promise.resolve(subscription()),
    subscribe: () => {
      push.current = `https://push.example.com/${++count}`;
      return Promise.resolve(subscription());
    },
  };
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('Notification', {
    get permission() {
      return push.permission;
    },
    requestPermission: () => Promise.resolve((push.permission = push.answer)),
  });
  Object.defineProperty(navigator, 'serviceWorker', {
    configurable: true,
    value: { getRegistration: () => Promise.resolve({ pushManager }) },
  });
  return push;
}

describe('reminders', () => {
  let github: ReturnType<typeof createFakeGithub>;
  let push: ReturnType<typeof createFakePush>;
  const saved = () => parseReminders(github.files.get(REMINDER_FILE)?.text ?? '');
  const endpoints = () => saved().devices.map(({ endpoint }) => endpoint);

  beforeEach(() => {
    github = createFakeGithub();
    push = createFakePush();
    vi.stubGlobal('fetch', github.fetch);
    localStorage.setItem(SYNC_KEY, JSON.stringify({ repo: 'me/data', token: 'github_pat_ok' }));
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, 'serviceWorker');
  });

  async function open() {
    const app = render(<App store={createLocalKitchenStore(localStorage)} />);
    const user = userEvent.setup();
    await user.click(screen.getAllByRole('button', { name: 'Einstellungen' })[0]);
    await user.click(button(/^Erinnerungen/));
    return { app, user };
  }

  it('registers this device, keeps the choice of days and switches off again', async () => {
    const { user } = await open();
    await user.click(button('Auf diesem Gerät einschalten'));
    const days = await screen.findByLabelText('Wie früh erinnern?');
    expect(endpoints()).toEqual(['https://push.example.com/1']);
    expect(github.messages.at(-1)).toBe(DEVICE_ADDED);

    await user.selectOptions(days, '5');
    await waitFor(() => expect(saved().leadDays).toBe(5));

    await user.click(button('Auf diesem Gerät ausschalten'));
    await screen.findByRole('button', { name: 'Auf diesem Gerät einschalten' });
    expect(endpoints()).toEqual([]);
    expect(push.current).toBeNull();
  });

  it('offers the daily job until it is in the repository', async () => {
    const { app } = await open();
    const link = await screen.findByRole('link', { name: 'Versand bei GitHub anlegen' });
    const url = new URL(link.getAttribute('href') ?? '');
    expect(url.pathname).toBe('/me/data/new/main');
    expect(url.searchParams.get('filename')).toBe(WORKFLOW_FILE);
    const text = url.searchParams.get('value') ?? '';
    expect(text).toContain('StockPot/erinnerungen.mjs');
    app.unmount();

    github.put(text, WORKFLOW_FILE);
    github.fetch.mockClear();
    await open();
    await waitFor(() =>
      expect(github.fetch.mock.calls.some(([address]) => address.endsWith(WORKFLOW_FILE))).toBe(
        true,
      ),
    );
    expect(screen.queryByRole('link', { name: 'Versand bei GitHub anlegen' })).toBeNull();
  });

  it('explains a refused permission and registers nothing', async () => {
    push.answer = 'denied';
    const { user } = await open();
    await user.click(button('Auf diesem Gerät einschalten'));
    expect((await screen.findByRole('alert')).textContent).toMatch(/nicht erlaubt/);
    expect(github.files.has(REMINDER_FILE)).toBe(false);
  });

  it('registers again when the browser dropped the subscription', async () => {
    const { app, user } = await open();
    await user.click(button('Auf diesem Gerät einschalten'));
    await screen.findByLabelText('Wie früh erinnern?');
    app.unmount();
    push.current = null;
    render(<App store={createLocalKitchenStore(localStorage)} />);
    await waitFor(() => expect(endpoints()).toEqual(['https://push.example.com/2']));
    await waitFor(() => expect(localStorage.getItem(REMINDER_KEY)).toContain('example.com/2'));
  });

  it('takes this device out when syncing is switched off', async () => {
    const { user } = await open();
    await user.click(button('Auf diesem Gerät einschalten'));
    await screen.findByLabelText('Wie früh erinnern?');
    await user.click(button('Schließen'));
    await user.click(screen.getAllByRole('button', { name: 'Einstellungen' })[0]);
    await user.click(button(/^Geräte abgleichen/));
    await user.click(button('Trennen'));
    await waitFor(() => expect(endpoints()).toEqual([]));
  });

  it('asks for syncing first', async () => {
    localStorage.removeItem(SYNC_KEY);
    const { user } = await open();
    await user.click(button('Abgleich einrichten'));
    expect(screen.getByLabelText('Repo')).toBeDefined();
  });
});
