export interface GithubSettings {
  /** "owner/name" */
  repo: string;
  token: string;
}

export type SyncProblem =
  | 'offline'
  | 'busy'
  | 'token'
  | 'missing'
  | 'public'
  | 'readonly'
  | 'unreadable'
  | 'storage'
  | 'unknown';

export class SyncError extends Error {
  constructor(readonly problem: SyncProblem) {
    super(problem);
  }
}

/** The file changed between reading and writing it. */
export class ConflictError extends Error {}

export interface RemoteFile {
  /** Throws a `SyncError` unless the place is private and can be reached. Returns its branch. */
  check(): Promise<string>;
  /** `null` while there is no file yet. */
  read(): Promise<{ text: string; version: string } | null>;
  /** Replaces the version that was read; throws a `ConflictError` when it is no longer current. */
  write(text: string, version?: string, message?: string): Promise<void>;
}

const API = 'https://api.github.com/repos/';
const KITCHEN_FILE = 'stockpot.json';
const TIMEOUT_MS = 20_000;

function toBase64(text: string): string {
  let binary = '';
  for (const byte of new TextEncoder().encode(text)) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromBase64(encoded: string): string {
  const binary = atob(encoded.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
}

/** Accepts "owner/name" and the address of the repository. */
export function parseRepo(input: string): string | null {
  const match =
    /^(?:https:\/\/github\.com\/)?([\w-]+)\/([\w.-]+?)(?:\.git)?\/?$/.exec(input.trim()) ?? null;
  return match && `${match[1]}/${match[2]}`;
}

export function createGithubFile({ repo, token }: GithubSettings, name = KITCHEN_FILE): RemoteFile {
  async function request(path: string, init: RequestInit = {}): Promise<Response> {
    let response: Response;
    try {
      response = await fetch(API + repo + path, {
        ...init,
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${token}` },
      });
    } catch {
      throw new SyncError('offline');
    }
    if (response.status === 401) throw new SyncError('token');
    if (response.status === 429 || response.status >= 500) throw new SyncError('busy');
    if (response.status === 403) {
      const isLimit = /rate limit/i.test(await response.text());
      throw new SyncError(isLimit ? 'busy' : 'readonly');
    }
    return response;
  }

  return {
    async check() {
      const response = await request('');
      if (response.status === 404) throw new SyncError('missing');
      if (!response.ok) throw new SyncError('unknown');
      const place = (await response.json()) as { private: boolean; default_branch: string };
      if (!place.private) throw new SyncError('public');
      return place.default_branch;
    },
    async read() {
      const response = await request(`/contents/${name}`);
      if (response.status === 404) return null;
      if (!response.ok) throw new SyncError('unknown');
      const file = (await response.json()) as { content: string; encoding: string; sha: string };
      // GitHub leaves out the content of files above 1 MB.
      if (file.encoding !== 'base64') throw new SyncError('unreadable');
      return { text: fromBase64(file.content), version: file.sha };
    },
    async write(text, version, message = 'StockPot-Abgleich') {
      const response = await request(`/contents/${name}`, {
        method: 'PUT',
        body: JSON.stringify({
          message,
          content: toBase64(text),
          sha: version,
        }),
      });
      // 409: another version is current. 422: the file was created in the meantime.
      if (response.status === 409 || response.status === 422) throw new ConflictError();
      if (response.status === 404) throw new SyncError('missing');
      if (!response.ok) throw new SyncError('unknown');
    },
  };
}
