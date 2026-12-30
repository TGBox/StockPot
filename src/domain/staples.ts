import { UNITS, type FoodItem } from './food';
import {
  formatQuantity,
  fromBase,
  isMore,
  isSameFood,
  toBase,
  type Ingredient,
} from './ingredients';
import type { ShoppingItem } from './shopping';

/**
 * Food that should always be there. It is kept as a removed entry of the shopping list, so that
 * older versions of the app sync it along without showing it.
 */
export type Staple = ShoppingItem & { staple: true };

const SOURCE = 'deinen Grundvorrat';
/** The same on every device, so two devices cannot put the same staple on the list twice. */
const entryId = (staple: Staple) => `staple ${staple.id}`;

export const isStaple = (item: ShoppingItem): item is Staple => item.staple === true;

export const toStaple = (ingredient: Ingredient) => ({
  ...ingredient,
  checked: false,
  deleted: true as const,
  staple: true as const,
});

/** The staple that a new line replaces, because it is about the same food. */
export function findStaple(staples: Staple[], name: string): Staple | undefined {
  const key = name.trim().toLocaleLowerCase('de');
  return staples.find((staple) => staple.name.toLocaleLowerCase('de') === key);
}

const MEASURES = ['g', 'kg', 'ml', 'l'];
const COUNTED: readonly string[] = UNITS.filter((unit) => !MEASURES.includes(unit));

/** Like `toBase`, but a receipt says "Stück" where someone else says "Packung" or "Glas". */
const toComparable = (amount: number, unit: string) =>
  COUNTED.includes(unit) ? { amount, unit: 'Stück' } : toBase(amount, unit);

const foodFor = (staple: Staple, stock: FoodItem[]) =>
  stock.filter(
    (item) =>
      !item.outcome && !item.deleted && !item.leftover && isSameFood(staple.name, item.name),
  );

/** What has to be bought to have enough again; `null` while there is enough. */
export function needOf(staple: Staple, stock: FoodItem[]): Ingredient | null {
  const { name, amount, unit } = staple;
  const food = foodFor(staple, stock);
  if (food.length === 0) return amount && unit ? { name, amount, unit } : { name };
  if (!amount || !unit) return null;
  const wanted = toComparable(amount, unit);
  const there = food.map((item) => toComparable(item.amount, item.unit));
  // "1 l" and "1 Packung" cannot be compared, so the food counts as enough.
  if (there.some((entry) => entry.unit !== wanted.unit)) return null;
  const gap = wanted.amount - there.reduce((sum, entry) => sum + entry.amount, 0);
  if (gap <= 0.001) return null;
  if (!COUNTED.includes(unit)) return { name, ...fromBase(gap, wanted.unit) };
  // Nobody can buy half a jar.
  return { name, amount: Math.ceil(gap - 0.001), unit };
}

/** For example "mindestens 2 Packungen, da: 1 Stück". */
export function describeStaple(staple: Staple, stock: FoodItem[]): string {
  const wanted = formatQuantity(staple);
  const there = foodFor(staple, stock).map(formatQuantity).join(' + ');
  return `${wanted ? `mindestens ${wanted}` : 'immer etwas da'}, ${there ? `da: ${there}` : 'nichts da'}`;
}

interface State {
  food: FoodItem[];
  shopping: ShoppingItem[];
}

const isSameNeed = (a: Ingredient | null, b: Ingredient | null) =>
  a === b || (!!a && !!b && a.name === b.name && a.amount === b.amount && a.unit === b.unit);

/**
 * Entries of the shopping list that have to change because a change of the stock left more or
 * less of a staple. Where the need stays the same nothing happens, so an entry that was taken
 * off the list by hand does not come back until more is used up.
 */
export function restock(before: State, after: State): { entries: ShoppingItem[]; added: string[] } {
  const entries: ShoppingItem[] = [];
  const added: string[] = [];
  const oldStaples = before.shopping.filter(isStaple);
  const staples = after.shopping.filter(isStaple);
  const active = after.shopping.filter((item) => !item.deleted);
  const ownEntry = (staple: Staple) => active.find((item) => item.id === entryId(staple));

  for (const old of oldStaples) {
    if (staples.some(({ id }) => id === old.id)) continue;
    const own = ownEntry(old);
    if (own && isSameNeed(own, needOf(old, before.food))) entries.push({ ...own, deleted: true });
  }

  for (const staple of staples) {
    const old = oldStaples.find(({ id }) => id === staple.id);
    const needed = old ? needOf(old, before.food) : null;
    const need = needOf(staple, after.food);
    if (isSameNeed(needed, need)) continue;

    const own = ownEntry(staple);
    // A recipe may have raised the entry, which then has to stay.
    const isUntouched = !!own && isSameNeed(own, needed);
    if (!need) {
      if (isUntouched) entries.push({ ...own, deleted: true });
      continue;
    }
    if (own) {
      if (isUntouched || isMore(need, own)) {
        entries.push({ ...own, ...need, unit: need.unit, amount: need.amount, checked: false });
      }
      continue;
    }
    const grew = !needed || isMore(need, needed);
    const other = active.find((item) => isSameFood(need.name, item.name));
    if (other) {
      if (grew && isMore(need, other)) {
        entries.push({ ...other, amount: need.amount, unit: need.unit, checked: false });
      }
      continue;
    }
    // Bought less than needed: the rest stays on the list.
    const wasListed = before.shopping.some(
      (item) => !item.deleted && isSameFood(need.name, item.name),
    );
    if (!grew && !wasListed) continue;
    entries.push({
      ...need,
      id: entryId(staple),
      source: SOURCE,
      checked: false,
      updatedAt: staple.updatedAt,
    });
    added.push(need.name);
  }
  return { entries, added };
}
