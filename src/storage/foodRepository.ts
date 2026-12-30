import { isIsoDate } from '../domain/dates';
import { PLACES, UNITS, type FoodItem } from '../domain/food';

/** The only place that knows where food is stored. A synced store can implement it later. */
export interface FoodRepository {
  load(): FoodItem[];
  save(items: FoodItem[]): void;
  /** Reports changes made elsewhere, such as in another tab. Returns an unsubscribe function. */
  subscribe(onChange: (items: FoodItem[]) => void): () => void;
}

export const FOOD_KEY = 'stockpot.food.v1';

function isFoodItem(value: unknown): value is FoodItem {
  if (typeof value !== 'object' || value === null) return false;
  const item = value as Record<string, unknown>;
  return (
    typeof item.id === 'string' &&
    typeof item.name === 'string' &&
    typeof item.amount === 'number' &&
    UNITS.some((unit) => unit === item.unit) &&
    PLACES.some((place) => place === item.place) &&
    isIsoDate(item.bestBefore) &&
    typeof item.estimated === 'boolean' &&
    typeof item.updatedAt === 'string' &&
    (item.outcome === undefined || item.outcome === 'used' || item.outcome === 'wasted')
  );
}

function parse(raw: string | null): FoodItem[] {
  if (!raw) return [];
  const data: unknown = JSON.parse(raw);
  if (!Array.isArray(data) || !data.every(isFoodItem)) throw new Error('Unexpected food data');
  return data;
}

export function createLocalFoodRepository(storage: Storage): FoodRepository {
  return {
    load() {
      const raw = storage.getItem(FOOD_KEY);
      try {
        return parse(raw);
      } catch {
        // Keep unreadable data under another key, because the next save replaces the original.
        if (raw) storage.setItem(`${FOOD_KEY}.unreadable`, raw);
        return [];
      }
    },
    save(items) {
      storage.setItem(FOOD_KEY, JSON.stringify(items));
    },
    subscribe(onChange) {
      const listener = (event: StorageEvent) => {
        if (event.key !== FOOD_KEY) return;
        try {
          onChange(parse(event.newValue));
        } catch {
          // Another tab wrote something this version cannot read; keep the current state.
        }
      };
      window.addEventListener('storage', listener);
      return () => window.removeEventListener('storage', listener);
    },
  };
}
