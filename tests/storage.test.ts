import { describe, expect, it, vi } from 'vitest';
import type { FoodItem } from '../src/domain/food';
import { createLocalKitchenStore, STORAGE_KEYS } from '../src/storage/kitchenStore';

const FOOD_KEY = STORAGE_KEYS.food;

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

describe('local kitchen store', () => {
  it('returns what was saved', () => {
    const store = createLocalKitchenStore(localStorage);
    store.save({ food: [milk] });
    expect(createLocalKitchenStore(localStorage).load().food).toEqual([milk]);
  });
  it.each(['{broken', '{"a":1}', '[{"id":1}]'])('keeps a copy of unreadable data: %s', (raw) => {
    localStorage.setItem(FOOD_KEY, raw);
    expect(createLocalKitchenStore(localStorage).load().food).toEqual([]);
    expect(localStorage.getItem(`${FOOD_KEY}.unreadable`)).toBe(raw);
  });
  it('reports changes from another tab until unsubscribed', () => {
    const onChange = vi.fn();
    const unsubscribe = createLocalKitchenStore(localStorage).subscribe(onChange);
    const event = () =>
      new StorageEvent('storage', { key: FOOD_KEY, newValue: JSON.stringify([milk]) });
    window.dispatchEvent(event());
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ food: [milk] });
    unsubscribe();
    window.dispatchEvent(event());
    expect(onChange).toHaveBeenCalledTimes(1);
  });
  it('keeps every table as it was when one does not fit', () => {
    const store = createLocalKitchenStore(localStorage);
    store.save({ food: [milk] });
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    setItem.mockImplementationOnce(() => {
      throw new Error('full');
    });
    expect(() => store.save({ food: [], plan: [] })).toThrow('full');
    setItem.mockRestore();
    expect(store.load().food).toEqual([milk]);
  });
});
