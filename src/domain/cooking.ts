import type { FoodItem } from './food';
import { toBase, type Ingredient } from './ingredients';
import type { CheckedRecipe } from './recipes';

/** What cooking takes from one entry of the stock. */
export interface Usage {
  item: FoodItem;
  /** In the unit of the item, from 0 to its amount. */
  used: number;
  /** Whether the rest goes into the bin. */
  discardRest: boolean;
}

/** Amounts that never use up a package. */
const SMALL_UNITS = ['EL', 'TL', 'Prise', 'Zehe', 'Scheibe', 'Messerspitze', 'Zweig', 'Stiel'];

const round = (amount: number) => Math.round(amount * 1000) / 1000;

/** A guess for "200 g" from "1 Packung": open food in the fridge is usually used up. */
function guessUse(ingredient: Ingredient, item: FoodItem): number {
  if (item.place !== 'fridge' || SMALL_UNITS.includes(ingredient.unit ?? '')) return 0;
  return Math.min(1, item.amount);
}

/** Proposes what a recipe uses up, taking food that expires first before the rest. */
export function planUsage({ ingredients }: CheckedRecipe): Usage[] {
  const usages = new Map<string, Usage>();
  for (const { ingredient, availability } of ingredients) {
    let need =
      ingredient.amount !== undefined && ingredient.unit
        ? toBase(ingredient.amount, ingredient.unit)
        : undefined;
    let guessed = false;
    for (const item of availability.food) {
      const usage = usages.get(item.id) ?? { item, used: 0, discardRest: false };
      usages.set(item.id, usage);
      const rest = item.amount - usage.used;
      const unit = toBase(1, item.unit);
      if (need && unit.unit === need.unit) {
        const taken = Math.min(rest, need.amount / unit.amount);
        usage.used = round(usage.used + taken);
        need = { ...need, amount: need.amount - taken * unit.amount };
      } else if (!guessed) {
        usage.used = round(Math.min(item.amount, Math.max(usage.used, guessUse(ingredient, item))));
        guessed = true;
      }
    }
  }
  return [...usages.values()];
}

/** The entries of the stock after cooking; entries that stay as they are left out. */
export function applyUsage(usages: Usage[]): FoodItem[] {
  return usages.flatMap(({ item, used, discardRest }) => {
    const rest = round(item.amount - used);
    if (rest <= 0) return [{ ...item, outcome: 'used' as const }];
    if (discardRest) return [{ ...item, amount: rest, outcome: 'wasted' as const }];
    return used > 0 ? [{ ...item, amount: rest }] : [];
  });
}
