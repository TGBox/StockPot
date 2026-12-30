import { useCallback, useEffect, useState } from 'react';
import { applyUsage, type Usage } from '../domain/cooking';
import type { IsoDate } from '../domain/dates';
import {
  formatAmount,
  stepAmount,
  type FoodDraft,
  type FoodItem,
  type Outcome,
} from '../domain/food';
import { freezeFood, freezingText, thawOne } from '../domain/freezing';
import { openedText, openOne } from '../domain/opening';
import { SAMPLE_RECIPES, type Recipe, type RecipeDraft, type PlannedMeal } from '../domain/recipes';
import {
  boughtFrom,
  type ShoppingDraft,
  type ShoppingGaps,
  type ShoppingItem,
} from '../domain/shopping';
import { findStaple, isStaple, restock, toStaple, type Staple } from '../domain/staples';
import type { Ingredient } from '../domain/ingredients';
import type { Kitchen, KitchenStore, Table } from '../storage/kitchenStore';

/** Changed and new rows; the time of the change is added when they are stored. */
type Changes = { [T in Table]?: Omit<Kitchen[T][number], 'updatedAt'>[] };
type Row = { id: string; updatedAt: string };
/** Rows as they were before a change; `null` means a row did not exist. */
type Before = { table: Table; id: string; row: Row | null }[];

export interface Notice {
  text: string;
  undo?: Before;
}

const SAVE_FAILED =
  'Der Browser konnte nicht speichern. Gib Speicherplatz frei und versuch es noch einmal.';

/** `crypto.randomUUID` is missing on plain http, for example when a phone opens the dev server. */
function createId(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
}

const withId = <T extends object>(draft: T) => ({ ...draft, id: createId() });

/** Always later than the last change, even when another device's clock is ahead. */
function stampAfter(previous?: string): string {
  const earliest = previous ? Date.parse(previous) + 1 : 0;
  return new Date(Math.max(Date.now(), earliest)).toISOString();
}

const countFood = (count: number) => (count === 1 ? '1 Lebensmittel' : `${count} Lebensmittel`);

/** Replaces rows with the same id and appends the others. */
function merge<Row extends { id: string }>(rows: Row[], changed: Row[]): Row[] {
  const byId = new Map(changed.map((row) => [row.id, row]));
  const known = new Set(rows.map((row) => row.id));
  return [
    ...rows.map((row) => byId.get(row.id) ?? row),
    ...changed.filter((row) => !known.has(row.id)),
  ];
}

export function useKitchen(store: KitchenStore) {
  const [kitchen, setKitchen] = useState(() => store.load());
  const [notice, setNotice] = useState<Notice | null>(null);
  /** Counts the changes made here. */
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setKitchen(store.load()), [store]);

  useEffect(
    () => store.subscribe((changes) => setKitchen((current) => ({ ...current, ...changes }))),
    [store],
  );

  /** Adds what the changes mean for the shopping list, because of food that should always be there. */
  function withRestock(changes: Changes, { food, shopping }: Kitchen, text?: string) {
    const after = {
      food: merge(food, (changes.food ?? []) as FoodItem[]),
      shopping: merge(shopping, (changes.shopping ?? []) as ShoppingItem[]),
    };
    const { entries, added } = restock({ food, shopping }, after);
    if (!entries.length) return { changes, text };
    const listed = `Neu auf der Einkaufsliste: ${added.join(', ')}`;
    return {
      changes: { ...changes, shopping: merge((changes.shopping ?? []) as ShoppingItem[], entries) },
      text: added.length ? (text ? `${text}. ${listed}` : listed) : text,
    };
  }

  /** Stores changed and new rows of any tables in one go. With a text, it can be undone. */
  function commit(wanted: Changes, message?: string, isUndo = false) {
    // Read again, because a sync or another tab may have stored something since the last render.
    const current = store.load();
    const { changes, text } = isUndo
      ? { changes: wanted, text: message }
      : withRestock(wanted, current, message);
    const before: Before = [];
    const tables: Partial<Record<Table, Row[]>> = {};
    for (const table of Object.keys(changes) as Table[]) {
      const rows = new Map<string, Row>(current[table].map((row) => [row.id, row]));
      const stamped = (changes[table] ?? []).map((change) => {
        const row = rows.get(change.id) ?? null;
        before.push({ table, id: change.id, row });
        return { ...change, updatedAt: stampAfter(row?.updatedAt) };
      });
      tables[table] = merge(current[table] as Row[], stamped);
    }
    try {
      store.save(tables as Partial<Kitchen>);
    } catch {
      setNotice({ text: SAVE_FAILED });
      return false;
    }
    setKitchen({ ...current, ...(tables as Partial<Kitchen>) });
    setNotice(text ? { text, undo: before } : null);
    setRevision((count) => count + 1);
    return true;
  }

  function undo() {
    if (!notice?.undo) return;
    const current = store.load();
    const changes: Partial<Record<Table, object[]>> = {};
    for (const { table, id, row } of notice.undo) {
      // New rows are marked instead of removed, so that other devices drop them too.
      const undone =
        row ??
        (table === 'plan'
          ? { id, recipeId: null }
          : {
              ...(current[table] as Row[]).find((other) => other.id === id),
              id,
              deleted: true,
              staple: undefined,
            });
      (changes[table] ??= []).push(undone);
    }
    commit(changes as Changes, undefined, true);
  }

  const removed = (item: ShoppingItem): ShoppingItem => ({ ...item, deleted: true });

  function saveFood(draft: FoodDraft, id?: string) {
    const before = kitchen.food.find((item) => item.id === id);
    return commit(
      { food: [{ ...withId(draft), ...before, ...draft }] },
      `${draft.name} gespeichert`,
    );
  }

  /** Adds bought food and takes it off the shopping list, along with the given entries. */
  function stockUp(drafts: FoodDraft[], entries: ShoppingItem[] = []) {
    const open = kitchen.shopping.filter((item) => !item.deleted);
    const done = new Set([
      ...entries,
      ...boughtFrom(
        open,
        drafts.map((draft) => draft.name),
      ),
    ]);
    const saved =
      drafts.length === 1
        ? `${drafts[0].name} gespeichert`
        : `${countFood(drafts.length)} gespeichert`;
    return commit(
      {
        food: drafts.map(withId),
        ...(done.size && { shopping: [...done].map(removed) }),
      },
      done.size ? `${saved}, ${done.size} von der Einkaufsliste gestrichen` : saved,
    );
  }

  function finishFood(item: FoodItem, outcome: Outcome) {
    const verb = outcome === 'used' ? 'aufgebraucht' : 'weggeworfen';
    return commit({ food: [{ ...item, outcome }] }, `${item.name} ${verb}`);
  }

  /** Opens one package; others of the same entry stay closed. */
  function openFood(item: FoodItem, today: IsoDate) {
    const { opened, rest } = openOne(item, today);
    return commit(
      { food: rest ? [rest, withId(opened)] : [opened] },
      openedText(item, opened, today),
    );
  }

  /** Freezes the whole entry; what was opened before is not worth remembering. */
  function freeze(item: FoodItem, today: IsoDate) {
    const frozen = freezeFood(item, today);
    return commit({ food: [frozen] }, freezingText(frozen, today));
  }

  /** Thaws one portion or package; others of the same entry stay frozen. */
  function thaw(item: FoodItem, today: IsoDate) {
    const { thawed, rest } = thawOne(item, today);
    return commit(
      { food: rest ? [rest, withId(thawed)] : [thawed] },
      thawed.thawed
        ? freezingText(thawed, today)
        : `${item.name} ist wieder wie vor dem Einfrieren`,
    );
  }

  function stepFood(item: FoodItem, direction: 1 | -1) {
    const amount = stepAmount(item, direction);
    if (amount === 0) finishFood(item, 'used');
    else commit({ food: [{ ...item, amount }] });
  }

  const addRecipe = (draft: RecipeDraft) =>
    commit({ recipes: [withId(draft)] }, `${draft.name} gespeichert`);

  /** The ids are fixed, so adding the samples on two devices does not double them. */
  function addSamples() {
    const recipes = SAMPLE_RECIPES.map((draft) => ({ ...draft, id: `sample ${draft.name}` }));
    return commit({ recipes }, `${recipes.length} Rezepte gespeichert`);
  }

  function changeRecipe(recipe: Recipe) {
    return commit({ recipes: [recipe] }, `${recipe.name} gespeichert`);
  }

  function deleteRecipe(recipe: Recipe) {
    const meals = kitchen.plan.filter((meal) => meal.recipeId === recipe.id);
    return commit(
      {
        recipes: [{ ...recipe, deleted: true }],
        plan: meals.map((meal) => ({ ...meal, recipeId: null })),
      },
      `${recipe.name} gelöscht`,
    );
  }

  function planMeal(date: IsoDate, recipe: Recipe | null) {
    return commit(
      { plan: [{ id: date, recipeId: recipe?.id ?? null }] },
      recipe ? `${recipe.name} eingeplant` : 'Aus dem Plan genommen',
    );
  }

  const planMeals = (meals: { date: IsoDate; recipeId: string }[]) =>
    commit(
      { plan: meals.map(({ date, recipeId }) => ({ id: date, recipeId })) },
      meals.length === 1 ? '1 Essen eingeplant' : `${meals.length} Essen eingeplant`,
    );

  /**
   * Takes what was used and thrown away out of the stock, ticks off the planned meal and stores
   * the portions that are left.
   */
  function cook(recipe: Recipe, usages: Usage[], meal?: PlannedMeal, leftover?: FoodDraft) {
    return commit(
      {
        food: [...applyUsage(usages), ...(leftover ? [withId(leftover)] : [])],
        ...(meal && { plan: [{ ...meal, cooked: true }] }),
      },
      leftover
        ? `${recipe.name} gekocht, ${formatAmount(leftover)} übrig`
        : `${recipe.name} gekocht`,
    );
  }

  function addShopping(drafts: ShoppingDraft[], text?: string) {
    return commit(
      { shopping: drafts.map((draft) => ({ ...withId(draft), checked: false })) },
      text,
    );
  }

  function shopFor({ add, raise }: ShoppingGaps) {
    const count = add.length + raise.length;
    return commit(
      {
        shopping: [...raise, ...add.map((draft) => ({ ...withId(draft), checked: false }))],
      },
      count === 1 ? '1 Zutat auf der Einkaufsliste' : `${count} Zutaten auf der Einkaufsliste`,
    );
  }

  const checkShopping = (item: ShoppingItem, checked: boolean) =>
    commit({ shopping: [{ ...item, checked }] });

  const removeShopping = (items: ShoppingItem[], text: string) =>
    commit({ shopping: items.map(removed) }, text);

  /** Saving food that is a staple already changes how much of it should be there. */
  function saveStaple(ingredient: Ingredient) {
    const known = findStaple(kitchen.shopping.filter(isStaple), ingredient.name);
    return commit(
      { shopping: [{ ...withId(toStaple(ingredient)), ...(known && { id: known.id }) }] },
      `${ingredient.name} gehört zum Grundvorrat`,
    );
  }

  const removeStaple = (staple: Staple) =>
    commit(
      { shopping: [{ ...staple, staple: undefined }] },
      `${staple.name} gehört nicht mehr zum Grundvorrat`,
    );

  return {
    ...kitchen,
    revision,
    reload,
    notice,
    dismissNotice: () => setNotice(null),
    undo,
    saveFood,
    stockUp,
    finishFood,
    openFood,
    freeze,
    thaw,
    stepFood,
    addRecipe,
    addSamples,
    changeRecipe,
    deleteRecipe,
    planMeal,
    planMeals,
    cook,
    addShopping,
    shopFor,
    checkShopping,
    removeShopping,
    saveStaple,
    removeStaple,
  };
}
