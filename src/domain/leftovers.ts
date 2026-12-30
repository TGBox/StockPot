import { addDays, type IsoDate } from './dates';
import type { FoodDraft, Storage } from './food';
import { freezeFood } from './freezing';

/** Cooked food keeps two to three days in the fridge. */
const DAYS = 3;

export function leftoverOf(
  name: string,
  portions: number,
  storage: Storage,
  today: IsoDate,
): FoodDraft {
  const draft: FoodDraft = {
    name,
    amount: portions,
    unit: 'Stück',
    place: 'fridge',
    bestBefore: addDays(today, DAYS),
    estimated: true,
    leftover: true,
  };
  return storage === 'freezer' ? freezeFood(draft, today) : draft;
}
