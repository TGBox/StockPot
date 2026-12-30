import { toIsoDate, type IsoDate } from './dates';
import type { FoodItem } from './food';
import { valueOf } from './prices';

/** Finished food is forgotten after 180 days, see `mergeKitchen.ts`; a longer look back would lie. */
export const PERIODS = [
  { id: '30', name: '30 Tage' },
  { id: '90', name: '3 Monate' },
  { id: '180', name: '6 Monate' },
] as const;

/** With less finished food than this, shares say little. */
export const ENOUGH_FOOD = 15;

export interface WastedFood {
  name: string;
  wasted: number;
  /** All of this food that is gone, eaten or thrown away. */
  total: number;
  /** How many of the wasted ones had been opened. */
  opened: number;
  /** What the wasted ones cost, as far as prices are known. */
  lost: number;
}

export interface WasteStats {
  used: number;
  wasted: number;
  /** What the wasted food cost, as far as prices are known. */
  lost: number;
  /** How many of the wasted entries have a price. */
  priced: number;
  /** Most often wasted first. */
  foods: WastedFood[];
}

/**
 * Counts entries that were finished since a day, because amounts in pieces and grams do not add up.
 * Finishing is the last change of an entry, so `updatedAt` is the time it happened.
 */
export function wasteStats(food: FoodItem[], since: IsoDate): WasteStats {
  const foods = new Map<string, WastedFood>();
  const stats = { used: 0, wasted: 0, lost: 0, priced: 0 };
  const finished = food
    .filter((item) => item.outcome && !item.deleted && toIsoDate(new Date(item.updatedAt)) >= since)
    // The newest spelling of a name is shown.
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  for (const item of finished) {
    const { name, outcome, opened } = item;
    const key = name.trim().toLocaleLowerCase('de');
    const entry = foods.get(key) ?? { name, wasted: 0, total: 0, opened: 0, lost: 0 };
    foods.set(key, entry);
    entry.total++;
    if (outcome === 'wasted') {
      stats.wasted++;
      entry.wasted++;
      if (opened) entry.opened++;
      const value = valueOf(item);
      if (value !== undefined) {
        stats.lost += value;
        stats.priced++;
        entry.lost += value;
      }
    } else stats.used++;
  }
  return {
    ...stats,
    foods: [...foods.values()]
      .filter(({ wasted }) => wasted > 0)
      .sort(
        (a, b) => b.wasted - a.wasted || a.total - b.total || a.name.localeCompare(b.name, 'de'),
      ),
  };
}
