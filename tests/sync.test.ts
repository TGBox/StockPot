import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FoodItem } from '../src/domain/food';
import type { Kitchen, KitchenStore } from '../src/storage/kitchenStore';
import { createGithubFile, parseRepo } from '../src/sync/githubFile';
import { mergeKitchens } from '../src/sync/mergeKitchen';
import { syncKitchen } from '../src/sync/syncKitchen';
import { createFakeGithub } from './fakeGithub';

const kitchen = (part: Partial<Kitchen> = {}): Kitchen => ({
  food: [],
  recipes: [],
  plan: [],
  shopping: [],
  ...part,
});
const food = (id: string, minute: number, part: Partial<FoodItem> = {}): FoodItem => ({
  id,
  name: `Käse ${id} 🧀`,
  amount: 1,
  unit: 'Stück',
  place: 'fridge',
  bestBefore: '2027-01-05',
  estimated: false,
  updatedAt: `2026-12-30T12:${String(minute).padStart(2, '0')}:00.000Z`,
  ...part,
});

describe('mergeKitchens', () => {
  const now = new Date('2026-12-31T12:00:00Z');

  it('keeps entries of both sides and the later change of each', () => {
    const ours = kitchen({ food: [food('a', 1), food('b', 5, { amount: 2 })] });
    const theirs = kitchen({
      food: [food('a', 3, { outcome: 'used' }), food('b', 4), food('c', 1)],
    });
    const merged = mergeKitchens(ours, theirs, now).food;
    expect(merged.map(({ id, amount, outcome }) => [id, amount, outcome])).toEqual([
      ['a', 1, 'used'],
      ['b', 2, undefined],
      ['c', 1, undefined],
    ]);
    const other = mergeKitchens(theirs, ours, now).food;
    expect(new Set(other)).toEqual(new Set(merged));
  });

  it('forgets removed entries after half a year, but no food in stock', () => {
    const updatedAt = '2026-05-01T00:00:00.000Z';
    const ours = kitchen({
      food: [food('a', 0, { updatedAt, outcome: 'used' }), food('b', 0, { updatedAt })],
    });
    expect(mergeKitchens(ours, kitchen(), now).food.map(({ id }) => id)).toEqual(['b']);
  });
});

it('keeps staples forever, although they are marked as removed', () => {
  const staple = {
    id: 's',
    name: 'Milch',
    checked: false,
    deleted: true as const,
    updatedAt: '2025-01-01T00:00:00.000Z',
  };
  const ours = kitchen({
    shopping: [
      { ...staple, staple: true },
      { ...staple, id: 'gone' },
    ],
  });
  expect(mergeKitchens(ours, kitchen()).shopping.map(({ id }) => id)).toEqual(['s']);
});

describe('syncKitchen', () => {
  let github: ReturnType<typeof createFakeGithub>;
  const file = () => createGithubFile({ repo: 'me/data', token: 'github_pat_ok' });
  function device(start: Kitchen) {
    let data = start;
    const store: KitchenStore = {
      load: () => data,
      save: (changes) => {
        data = { ...data, ...changes };
      },
      subscribe: () => () => {},
    };
    return { store, sync: () => syncKitchen(store, file(), () => true) };
  }
  const ids = ({ store }: ReturnType<typeof device>) =>
    store
      .load()
      .food.map(({ id }) => id)
      .sort();

  beforeEach(() => {
    github = createFakeGithub();
    vi.stubGlobal('fetch', github.fetch);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('brings two devices to the same state without needless writes', async () => {
    const phone = device(kitchen({ food: [food('a', 1)] }));
    const pc = device(kitchen({ food: [food('b', 2)] }));
    await phone.sync();
    await pc.sync();
    await phone.sync();
    expect(ids(phone)).toEqual(['a', 'b']);
    expect(ids(pc)).toEqual(['a', 'b']);
    expect(phone.store.load().food.find(({ id }) => id === 'b')?.name).toBe('Käse b 🧀');
    await pc.sync();
    expect(github.writes).toBe(2);
  });

  it('merges again when the other device was faster', async () => {
    const phone = device(kitchen({ food: [food('a', 1)] }));
    github.beforeWrite = () => {
      github.put(JSON.stringify({ format: 1, ...kitchen({ food: [food('b', 1)] }) }));
    };
    await phone.sync();
    expect(ids(phone)).toEqual(['a', 'b']);
    expect(github.file?.text).toContain('Käse a');
    expect(github.file?.text).toContain('Käse b');
  });

  it.each(['{broken', '{"format":2}', '{"format":1,"food":[{"id":1}]}'])(
    'leaves a file alone that it cannot read: %s',
    async (text) => {
      github.put(text);
      const phone = device(kitchen({ food: [food('a', 1)] }));
      await expect(phone.sync()).rejects.toMatchObject({ problem: 'unreadable' });
      expect(github.file?.text).toBe(text);
      expect(ids(phone)).toEqual(['a']);
    },
  );

  it('changes nothing after syncing was switched off', async () => {
    github.put(JSON.stringify({ format: 1, ...kitchen({ food: [food('b', 1)] }) }));
    const phone = device(kitchen());
    await syncKitchen(phone.store, file(), () => false);
    expect(ids(phone)).toEqual([]);
  });

  it('names the problem', async () => {
    const { sync } = device(kitchen({ food: [food('a', 1)] }));
    github.isPrivate = false;
    await expect(file().check()).rejects.toMatchObject({ problem: 'public' });
    github.canWrite = false;
    await expect(sync()).rejects.toMatchObject({ problem: 'readonly' });
    github.token = 'other';
    await expect(sync()).rejects.toMatchObject({ problem: 'token' });
    github.online = false;
    await expect(sync()).rejects.toMatchObject({ problem: 'offline' });
  });
});

it.each([
  ['me/data', 'me/data'],
  [' https://github.com/me/my.data.git ', 'me/my.data'],
  ['https://github.com/me/data/', 'me/data'],
  ['data', null],
  ['https://example.com/me/data', null],
  ['me/data/../other', null],
])('reads the repository from %s', (input, repo) => {
  expect(parseRepo(input)).toBe(repo);
});
