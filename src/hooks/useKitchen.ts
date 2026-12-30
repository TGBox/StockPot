import { useEffect, useState } from 'react';
import type { IsoDate } from '../domain/dates';
import { stepAmount, type FoodDraft, type FoodItem, type Outcome } from '../domain/food';
import type { PlannedMeal, Recipe, RecipeDraft } from '../domain/recipes';
import {
  boughtFrom,
  type ShoppingDraft,
  type ShoppingGaps,
  type ShoppingItem,
} from '../domain/shopping';
import type { Kitchen, KitchenStore, Table } from '../storage/kitchenStore';

/** Rows of one table as they were before a change; `null` means a row did not exist. */
type Before = { table: Table; id: string; row: Kitchen[Table][number] | null }[];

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

const stamp = () => new Date().toISOString();
const create = () => ({ id: createId(), updatedAt: stamp() });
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

  useEffect(
    () => store.subscribe((changes) => setKitchen((current) => ({ ...current, ...changes }))),
    [store],
  );

  function write(tables: Partial<Kitchen>, message: Notice | null) {
    try {
      store.save(tables);
    } catch {
      setNotice({ text: SAVE_FAILED });
      return false;
    }
    setKitchen({ ...kitchen, ...tables });
    setNotice(message);
    return true;
  }

  /** Stores changed and new rows of any tables in one go. With a text, it can be undone. */
  function commit(changes: Partial<Kitchen>, text?: string) {
    const tables: Partial<Kitchen> = {
      ...(changes.food && { food: merge(kitchen.food, changes.food) }),
      ...(changes.recipes && { recipes: merge(kitchen.recipes, changes.recipes) }),
      ...(changes.plan && { plan: merge(kitchen.plan, changes.plan) }),
      ...(changes.shopping && { shopping: merge(kitchen.shopping, changes.shopping) }),
    };
    const undo = (Object.keys(changes) as Table[]).flatMap((table) =>
      (changes[table] ?? []).map(({ id }) => ({
        table,
        id,
        row: kitchen[table].find((row) => row.id === id) ?? null,
      })),
    );
    return write(tables, text ? { text, undo } : null);
  }

  function undo() {
    if (!notice?.undo) return;
    const tables: Partial<Record<Table, unknown>> = {};
    for (const table of new Set(notice.undo.map((change) => change.table))) {
      const before = new Map(
        notice.undo.filter((change) => change.table === table).map(({ id, row }) => [id, row]),
      );
      tables[table] = kitchen[table].flatMap((row) => {
        const old = before.get(row.id);
        if (old === undefined) return [row];
        return old ? [{ ...old, updatedAt: stamp() }] : [];
      });
    }
    write(tables as Partial<Kitchen>, null);
  }

  const removed = (item: ShoppingItem): ShoppingItem => ({
    ...item,
    deleted: true,
    updatedAt: stamp(),
  });

  function saveFood(draft: FoodDraft, id?: string) {
    const before = kitchen.food.find((item) => item.id === id);
    return commit(
      { food: [{ ...before, ...draft, ...create(), ...(id && { id }) }] },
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
        food: drafts.map((draft) => ({ ...draft, ...create() })),
        ...(done.size && { shopping: [...done].map(removed) }),
      },
      done.size ? `${saved}, ${done.size} von der Einkaufsliste gestrichen` : saved,
    );
  }

  function finishFood(item: FoodItem, outcome: Outcome) {
    const verb = outcome === 'used' ? 'aufgebraucht' : 'weggeworfen';
    return commit({ food: [{ ...item, outcome, updatedAt: stamp() }] }, `${item.name} ${verb}`);
  }

  function stepFood(item: FoodItem, direction: 1 | -1) {
    const amount = stepAmount(item, direction);
    if (amount === 0) finishFood(item, 'used');
    else commit({ food: [{ ...item, amount, updatedAt: stamp() }] });
  }

  function addRecipes(drafts: RecipeDraft[]) {
    return commit(
      { recipes: drafts.map((draft) => ({ ...draft, ...create() })) },
      drafts.length === 1
        ? `${drafts[0].name} gespeichert`
        : `${drafts.length} Rezepte gespeichert`,
    );
  }

  function changeRecipe(recipe: Recipe) {
    return commit({ recipes: [{ ...recipe, updatedAt: stamp() }] }, `${recipe.name} gespeichert`);
  }

  function deleteRecipe(recipe: Recipe) {
    const meals = kitchen.plan.filter((meal) => meal.recipeId === recipe.id);
    return commit(
      {
        recipes: [{ ...recipe, deleted: true, updatedAt: stamp() }],
        plan: meals.map((meal) => ({ ...meal, recipeId: null, updatedAt: stamp() })),
      },
      `${recipe.name} gelöscht`,
    );
  }

  function planMeal(date: IsoDate, recipe: Recipe | null) {
    const meal: PlannedMeal = { id: date, recipeId: recipe?.id ?? null, updatedAt: stamp() };
    return commit({ plan: [meal] }, recipe ? `${recipe.name} eingeplant` : 'Aus dem Plan genommen');
  }

  function addShopping(drafts: ShoppingDraft[], text?: string) {
    return commit(
      { shopping: drafts.map((draft) => ({ ...draft, ...create(), checked: false })) },
      text,
    );
  }

  function shopFor({ add, raise }: ShoppingGaps) {
    const count = add.length + raise.length;
    return commit(
      {
        shopping: [
          ...raise.map((item) => ({ ...item, updatedAt: stamp() })),
          ...add.map((draft) => ({ ...draft, ...create(), checked: false })),
        ],
      },
      count === 1 ? '1 Zutat auf der Einkaufsliste' : `${count} Zutaten auf der Einkaufsliste`,
    );
  }

  const checkShopping = (item: ShoppingItem, checked: boolean) =>
    commit({ shopping: [{ ...item, checked, updatedAt: stamp() }] });

  const removeShopping = (items: ShoppingItem[], text: string) =>
    commit({ shopping: items.map(removed) }, text);

  return {
    ...kitchen,
    notice,
    dismissNotice: () => setNotice(null),
    undo,
    saveFood,
    stockUp,
    finishFood,
    stepFood,
    addRecipes,
    changeRecipe,
    deleteRecipe,
    planMeal,
    addShopping,
    shopFor,
    checkShopping,
    removeShopping,
  };
}
