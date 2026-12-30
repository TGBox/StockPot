import { availabilityOf, isMore, isSameFood, sumIngredients, type Ingredient } from './ingredients';
import { UNITS, type FoodItem, type Unit } from './food';
import { isFood, type ReceiptItem } from './receipt';
import { shelfLifeOf } from './shelfLife';

export interface ShoppingDraft extends Ingredient {
  /** Name of the recipe or reason it is needed for; missing when it was typed in. */
  source?: string;
}

export interface ShoppingItem extends ShoppingDraft {
  id: string;
  checked: boolean;
  updatedAt: string;
  /** The entry stays, so a later sync can tell other devices about it. */
  deleted?: true;
  /** Not an entry but food that should always be there, see `staples.ts`. */
  staple?: true;
}

export interface ShoppingGaps {
  /** Not on the list yet. */
  add: ShoppingDraft[];
  /** On the list with a smaller amount. */
  raise: ShoppingItem[];
}

/**
 * What still has to go on the list to cook the given ingredients.
 * Asking twice for the same recipes changes nothing the second time.
 */
export function findGaps(
  ingredients: Ingredient[],
  stock: FoodItem[],
  list: ShoppingItem[],
  source: string,
): ShoppingGaps {
  const gaps: ShoppingGaps = { add: [], raise: [] };
  for (const ingredient of sumIngredients(ingredients)) {
    const { buy } = availabilityOf(ingredient, stock);
    if (!buy) continue;
    const listed = list.find((item) => isSameFood(buy.name, item.name));
    if (!listed) gaps.add.push({ ...buy, source });
    else if (isMore(buy, listed)) {
      gaps.raise.push({ ...listed, amount: buy.amount, unit: buy.unit, checked: false });
    }
  }
  return gaps;
}

/** Entries that are done once this food was bought. */
export function boughtFrom(list: ShoppingItem[], names: string[]): ShoppingItem[] {
  return list.filter((item) => names.some((name) => isSameFood(item.name, name)));
}

const STOCK_UNITS: readonly string[] = UNITS;

/** Bought entries in the form in which receipt items are checked before they are stored. */
export function toReceiptItems(items: ShoppingItem[]): ReceiptItem[] {
  return items.map((item) => {
    const usable = item.amount !== undefined && !!item.unit && STOCK_UNITS.includes(item.unit);
    return {
      raw: item.name,
      name: item.name,
      // "2 EL" says nothing about what was bought.
      amount: usable ? item.amount! : 1,
      unit: usable ? (item.unit as Unit) : 'Stück',
      food: isFood(item.name),
      ...shelfLifeOf(item.name),
    };
  });
}
