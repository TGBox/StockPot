import { isIsoDate } from '../domain/dates';
import { PLACES, UNITS, type FoodItem } from '../domain/food';
import type { PlannedMeal, Recipe } from '../domain/recipes';
import type { ShoppingItem } from '../domain/shopping';

export interface Kitchen {
  food: FoodItem[];
  recipes: Recipe[];
  plan: PlannedMeal[];
  shopping: ShoppingItem[];
}

export type Table = keyof Kitchen;

/** The only place that knows where data is stored. A synced store can implement it later. */
export interface KitchenStore {
  load(): Kitchen;
  /** Replaces the given tables. When one cannot be written, none is changed. */
  save(changes: Partial<Kitchen>): void;
  /** Reports changes made elsewhere, such as in another tab. Returns an unsubscribe function. */
  subscribe(onChange: (changes: Partial<Kitchen>) => void): () => void;
}

export const STORAGE_KEYS: Record<Table, string> = {
  food: 'stockpot.food.v1',
  recipes: 'stockpot.recipes.v1',
  plan: 'stockpot.plan.v1',
  shopping: 'stockpot.shopping.v1',
};
const TABLES = Object.keys(STORAGE_KEYS) as Table[];

type Fields = Record<string, unknown>;

const isText = (value: unknown) => typeof value === 'string';
const isOptional = (value: unknown, type: 'string' | 'number') =>
  value === undefined || typeof value === type;
const isIngredient = (value: Fields) =>
  isText(value.name) && isOptional(value.amount, 'number') && isOptional(value.unit, 'string');
const isDeletable = (value: Fields) => value.deleted === undefined || value.deleted === true;

/** What applied before food was opened or frozen. */
const isEarlier = (value: unknown): value is Fields =>
  isRow(value) &&
  isIsoDate(value.bestBefore) &&
  typeof value.estimated === 'boolean' &&
  PLACES.some((place) => place === value.place);
const isOpened = (value: unknown) =>
  value === undefined || (isRow(value) && isIsoDate(value.on) && isEarlier(value.sealed));
const isFrozen = (value: unknown) =>
  value === undefined ||
  (isRow(value) &&
    isIsoDate(value.on) &&
    (value.before === undefined || (isEarlier(value.before) && isOpened(value.before.opened))));
const isFlag = (value: unknown) => value === undefined || value === true;
const isPrice = (value: unknown) =>
  value === undefined ||
  (isRow(value) && typeof value.each === 'number' && UNITS.some((unit) => unit === value.unit));
const isScan = (value: unknown) =>
  value === undefined ||
  (isRow(value) &&
    isText(value.barcode) &&
    typeof value.amount === 'number' &&
    UNITS.some((unit) => unit === value.unit));

const CHECKS: Record<Table, (row: Fields) => boolean> = {
  food: (row) =>
    isText(row.name) &&
    typeof row.amount === 'number' &&
    UNITS.some((unit) => unit === row.unit) &&
    PLACES.some((place) => place === row.place) &&
    isIsoDate(row.bestBefore) &&
    typeof row.estimated === 'boolean' &&
    (row.outcome === undefined || row.outcome === 'used' || row.outcome === 'wasted') &&
    isOpened(row.opened) &&
    isFrozen(row.frozen) &&
    isFlag(row.thawed) &&
    isFlag(row.leftover) &&
    isPrice(row.price) &&
    isScan(row.scan) &&
    isDeletable(row),
  recipes: (row) =>
    isText(row.name) &&
    typeof row.minutes === 'number' &&
    typeof row.portions === 'number' &&
    isText(row.steps) &&
    Array.isArray(row.ingredients) &&
    row.ingredients.every((entry) => isRow(entry) && isIngredient(entry)) &&
    isOptional(row.source, 'string') &&
    isDeletable(row),
  plan: (row) =>
    isIsoDate(row.id) &&
    (row.recipeId === null || isText(row.recipeId)) &&
    (row.cooked === undefined || row.cooked === true),
  shopping: (row) =>
    isIngredient(row) &&
    typeof row.checked === 'boolean' &&
    isOptional(row.source, 'string') &&
    (row.staple === undefined || row.staple === true) &&
    isDeletable(row),
};

function isRow(value: unknown): value is Fields {
  return typeof value === 'object' && value !== null;
}

function checkRows<T extends Table>(table: T, data: unknown): Kitchen[T] {
  const isValid = (row: unknown) =>
    isRow(row) && isText(row.id) && isText(row.updatedAt) && CHECKS[table](row);
  if (!Array.isArray(data) || !data.every(isValid)) throw new Error(`Unexpected data in ${table}`);
  return data as Kitchen[T];
}

const parse = <T extends Table>(table: T, raw: string | null): Kitchen[T] =>
  checkRows(table, raw ? JSON.parse(raw) : []);

/** Checks data from elsewhere, such as a synced file. Throws when anything looks wrong. */
export function parseKitchen(data: Record<string, unknown>): Kitchen {
  return {
    food: checkRows('food', data.food),
    recipes: checkRows('recipes', data.recipes),
    plan: checkRows('plan', data.plan),
    shopping: checkRows('shopping', data.shopping),
  };
}

export function createLocalKitchenStore(storage: Storage): KitchenStore {
  function load<T extends Table>(table: T): Kitchen[T] {
    const key = STORAGE_KEYS[table];
    const raw = storage.getItem(key);
    try {
      return parse(table, raw);
    } catch {
      // Keep unreadable data under another key, because the next save replaces the original.
      if (raw) storage.setItem(`${key}.unreadable`, raw);
      return [] as unknown as Kitchen[T];
    }
  }

  return {
    load: () => ({
      food: load('food'),
      recipes: load('recipes'),
      plan: load('plan'),
      shopping: load('shopping'),
    }),
    save(changes) {
      const tables = TABLES.filter((table) => changes[table]);
      const before = tables.map((table) => storage.getItem(STORAGE_KEYS[table]));
      try {
        for (const table of tables) {
          storage.setItem(STORAGE_KEYS[table], JSON.stringify(changes[table]));
        }
      } catch (error) {
        // Free the space first, so the old values are sure to fit again.
        tables.forEach((table) => storage.removeItem(STORAGE_KEYS[table]));
        tables.forEach((table, index) => {
          const raw = before[index];
          if (raw !== null) storage.setItem(STORAGE_KEYS[table], raw);
        });
        throw error;
      }
    },
    subscribe(onChange) {
      const listener = (event: StorageEvent) => {
        const table = TABLES.find((name) => STORAGE_KEYS[name] === event.key);
        if (!table) return;
        try {
          onChange({ [table]: parse(table, event.newValue) });
        } catch {
          // Another tab wrote something this version cannot read; keep the current state.
        }
      };
      window.addEventListener('storage', listener);
      return () => window.removeEventListener('storage', listener);
    },
  };
}
