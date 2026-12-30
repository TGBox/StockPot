import { vi } from 'vitest';

const encode = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const decode = (encoded: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)));

/** Answers like the GitHub API for one private repository. */
export function createFakeGithub() {
  const state = {
    token: 'github_pat_ok',
    isPrivate: true,
    canWrite: true,
    online: true,
    files: new Map<string, { text: string; sha: string }>(),
    messages: [] as string[],
    get file() {
      return state.files.get('stockpot.json') ?? null;
    },
    writes: 0,
    /** Runs once before the next write, to act as another device. */
    beforeWrite: null as (() => void) | null,
    put(text: string, name = 'stockpot.json') {
      state.writes++;
      state.files.set(name, { text, sha: `sha-${state.writes}` });
    },
  };
  const json = (status: number, body: object) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));

  const fetchMock = vi.fn((url: string, init: RequestInit = {}) => {
    if (!state.online) return Promise.reject(new TypeError('Failed to fetch'));
    const headers = new Headers(init.headers);
    if (headers.get('Authorization') !== `Bearer ${state.token}`) return json(401, {});
    const path = url.replace('https://api.github.com/repos/me/data', '');
    if (path === '') return json(200, { private: state.isPrivate, default_branch: 'main' });
    if (!path.startsWith('/contents/')) return json(404, {});
    const name = path.slice('/contents/'.length);
    if (init.method !== 'PUT') {
      const file = state.files.get(name);
      if (!file) return json(404, {});
      const content = encode(file.text).replace(/(.{60})/g, '$1\n');
      return json(200, { encoding: 'base64', content, sha: file.sha });
    }
    if (!state.canWrite) {
      return json(403, { message: 'Resource not accessible by personal access token' });
    }
    state.beforeWrite?.();
    state.beforeWrite = null;
    const body = JSON.parse(init.body as string) as {
      content: string;
      message: string;
      sha?: string;
    };
    const existing = state.files.get(name);
    if (existing && !body.sha) return json(422, {});
    if (existing?.sha !== body.sha) return json(409, {});
    state.messages.push(body.message);
    state.put(decode(body.content), name);
    return json(200, {});
  });
  return Object.assign(state, { fetch: fetchMock });
}
