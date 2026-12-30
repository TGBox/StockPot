import { describe, expect, it, vi } from 'vitest';
import type { FoodItem } from '../src/domain/food';
import { createLocalFoodRepository, FOOD_KEY } from '../src/storage/foodRepository';

const milk: FoodItem = {
  id: '1',
  name: 'Milch',
  amount: 1,
  unit: 'l',
  place: 'fridge',
  bestBefore: '2027-01-02',
  estimated: false,
  updatedAt: '2026-12-30T12:00:00.000Z',
};

describe('local food repository', () => {
  it('returns what was saved', () => {
    const repository = createLocalFoodRepository(localStorage);
    repository.save([milk]);
    expect(createLocalFoodRepository(localStorage).load()).toEqual([milk]);
  });
  it.each(['{broken', '{"a":1}', '[{"id":1}]'])('keeps a copy of unreadable data: %s', (raw) => {
    localStorage.setItem(FOOD_KEY, raw);
    expect(createLocalFoodRepository(localStorage).load()).toEqual([]);
    expect(localStorage.getItem(`${FOOD_KEY}.unreadable`)).toBe(raw);
  });
  it('reports changes from another tab until unsubscribed', () => {
    const onChange = vi.fn();
    const unsubscribe = createLocalFoodRepository(localStorage).subscribe(onChange);
    const event = () =>
      new StorageEvent('storage', { key: FOOD_KEY, newValue: JSON.stringify([milk]) });
    window.dispatchEvent(event());
    expect(onChange).toHaveBeenCalledExactlyOnceWith([milk]);
    unsubscribe();
    window.dispatchEvent(event());
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
