import { expect, it } from 'vitest';
import type { FoodItem } from '../src/domain/food';
import { wasteStats } from '../src/domain/waste';

let id = 0;
const gone = (name: string, day: string, part: Partial<FoodItem> = {}): FoodItem => ({
  id: String(id++),
  name,
  amount: 1,
  unit: 'Packung',
  place: 'fridge',
  bestBefore: day,
  estimated: false,
  updatedAt: `${day}T12:00:00.000Z`,
  outcome: 'wasted',
  ...part,
});

it('counts what was wasted and eaten since a day, by name', () => {
  const sealed = { bestBefore: '2027-01-05', estimated: false, place: 'fridge' } as const;
  const stats = wasteStats(
    [
      gone('Salat', '2026-12-20', { amount: 2, price: { each: 1.5, unit: 'Packung' } }),
      // Counted in another unit since, so the price says nothing any more.
      gone('salat ', '2026-12-10', { price: { each: 9, unit: 'g' } }),
      gone('Salat', '2026-12-11', { outcome: 'used' }),
      gone('Milch', '2026-12-12', { opened: { on: '2026-12-08', sealed } }),
      gone('Brot', '2026-12-12', { outcome: 'used' }),
      gone('Käse', '2026-11-30'),
      gone('Wurst', '2026-12-12', { deleted: true }),
      gone('Butter', '2026-12-12', { outcome: undefined }),
    ],
    '2026-12-01',
  );
  expect(stats).toEqual({
    used: 2,
    wasted: 3,
    lost: 3,
    priced: 1,
    foods: [
      { name: 'Salat', wasted: 2, total: 3, opened: 0, lost: 3 },
      { name: 'Milch', wasted: 1, total: 1, opened: 1, lost: 0 },
    ],
  });
});
