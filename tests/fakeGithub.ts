import { vi } from 'vitest';

const encode = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
const decode = (encoded: string) =>
  new TextDecoder().decode(Uint8Array.from(atob(encoded), (char) => char.charCodeAt(0)));

/** Answers like the GitHub API for one private repository with one file. */
export function createFakeGithub() {
  const state = {
    token: 'github_pat_ok',
    isPrivate: true,
    canWrite: true,
    online: true,
    file: null as { text: string; sha: string } | null,
    writes: 0,
    /** Runs once before the next write, to act as another device. */
    beforeWrite: null as (() => void) | null,
    put(text: string) {
      state.writes++;
      state.file = { text, sha: `sha-${state.writes}` };
    },
  };
  const json = (status: number, body: object) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));

  const fetchMock = vi.fn((url: string, init: RequestInit = {}) => {
    if (!state.online) return Promise.reject(new TypeError('Failed to fetch'));
    const headers = new Headers(init.headers);
    if (headers.get('Authorization') !== `Bearer ${state.token}`) return json(401, {});
    const path = url.replace('https://api.github.com/repos/me/data', '');
    if (path === '') return json(200, { private: state.isPrivate });
    if (path !== '/contents/stockpot.json') return json(404, {});
    if (init.method !== 'PUT') {
      if (!state.file) return json(404, {});
      const content = encode(state.file.text).replace(/(.{60})/g, '$1\n');
      return json(200, { encoding: 'base64', content, sha: state.file.sha });
    }
    if (!state.canWrite) {
      return json(403, { message: 'Resource not accessible by personal access token' });
    }
    state.beforeWrite?.();
    state.beforeWrite = null;
    const body = JSON.parse(init.body as string) as { content: string; sha?: string };
    if (state.file && !body.sha) return json(422, {});
    if (state.file?.sha !== body.sha) return json(409, {});
    state.put(decode(body.content));
    return json(200, {});
  });
  return Object.assign(state, { fetch: fetchMock });
}
