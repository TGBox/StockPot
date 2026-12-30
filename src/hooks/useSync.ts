import { useCallback, useEffect, useRef, useState } from 'react';
import type { KitchenStore } from '../storage/kitchenStore';
import {
  createGithubFile,
  SyncError,
  type GithubSettings,
  type SyncProblem,
} from '../sync/githubFile';
import { syncKitchen } from '../sync/syncKitchen';

export const SYNC_KEY = 'stockpot.sync.v1';
const AFTER_CHANGE_MS = 1500;
const EVERY_MS = 60_000;
/** Problems that only the person can solve, so trying again by itself is pointless. */
const NEEDS_HELP: SyncProblem[] = ['token', 'missing', 'public', 'readonly', 'unreadable'];

export interface SyncState {
  /** The repository in use; missing while syncing is off. */
  repo?: string;
  running: boolean;
  lastSync?: Date;
  problem?: SyncProblem;
  /** The problem will not go away on its own. */
  needsHelp: boolean;
}

function loadSettings(): GithubSettings | null {
  try {
    const stored = JSON.parse(
      localStorage.getItem(SYNC_KEY) ?? 'null',
    ) as Partial<GithubSettings> | null;
    return typeof stored?.repo === 'string' && typeof stored.token === 'string'
      ? { repo: stored.repo, token: stored.token }
      : null;
  } catch {
    return null;
  }
}

const problemOf = (error: unknown): SyncProblem =>
  error instanceof SyncError ? error.problem : 'unknown';

/**
 * Keeps the store in step with a file in a private GitHub repository.
 * `revision` changes with every local change, `onSynced` runs after the store may have changed.
 */
export function useSync(store: KitchenStore, revision: number, onSynced: () => void) {
  const [settings, setSettings] = useState(loadSettings);
  const [running, setRunning] = useState(false);
  const [lastSync, setLastSync] = useState<Date>();
  const [problem, setProblem] = useState<SyncProblem>();
  const active = useRef(settings);
  const job = useRef<{ again: boolean } | null>(null);
  const blocked = useRef(false);

  const sync = useCallback(async () => {
    if (job.current) {
      job.current.again = true;
      return;
    }
    const current = active.current;
    if (!current) return;
    const isActive = () => active.current === current;
    const own = { again: false };
    job.current = own;
    setRunning(true);
    try {
      do {
        own.again = false;
        await syncKitchen(store, createGithubFile(current), isActive);
      } while (own.again && isActive());
      if (isActive()) {
        blocked.current = false;
        setProblem(undefined);
        setLastSync(new Date());
      }
    } catch (error) {
      if (isActive()) {
        const reason = problemOf(error);
        blocked.current = NEEDS_HELP.includes(reason);
        setProblem(reason);
      }
    } finally {
      job.current = null;
      setRunning(false);
      onSynced();
    }
  }, [store, onSynced]);

  useEffect(() => {
    if (!settings) return;
    const timer = window.setTimeout(
      () => {
        if (!blocked.current) void sync();
      },
      revision ? AFTER_CHANGE_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [settings, revision, sync]);

  useEffect(() => {
    if (!settings) return;
    const retry = () => {
      if (!blocked.current) void sync();
    };
    const poll = () => {
      if (document.visibilityState === 'visible') retry();
    };
    const timer = window.setInterval(poll, EVERY_MS);
    // Also when the app is left, so a change made just before is not kept back.
    document.addEventListener('visibilitychange', retry);
    window.addEventListener('online', retry);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', retry);
      window.removeEventListener('online', retry);
    };
  }, [settings, sync]);

  /** Switches syncing on after a first complete run. Returns what went wrong, if anything. */
  async function connect(next: GithubSettings): Promise<SyncProblem | undefined> {
    const file = createGithubFile(next);
    try {
      await file.check();
      await syncKitchen(store, file, () => true);
      localStorage.setItem(SYNC_KEY, JSON.stringify(next));
    } catch (error) {
      onSynced();
      return problemOf(error);
    }
    active.current = next;
    blocked.current = false;
    setSettings(next);
    setProblem(undefined);
    setLastSync(new Date());
    onSynced();
    return undefined;
  }

  /** Forgets the token. The food stays on this device and in the repository. */
  function disconnect() {
    localStorage.removeItem(SYNC_KEY);
    active.current = null;
    setSettings(null);
    setProblem(undefined);
    setLastSync(undefined);
  }

  const state: SyncState = {
    repo: settings?.repo,
    running,
    lastSync,
    problem,
    needsHelp: problem !== undefined && NEEDS_HELP.includes(problem),
  };
  return { settings, state, sync, connect, disconnect };
}
