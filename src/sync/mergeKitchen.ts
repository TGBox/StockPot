import { addDays, toIsoDate } from '../domain/dates';
import type { Kitchen, Table } from '../storage/kitchenStore';

/** Marks of removed entries are kept this long, so a device that was off can still learn of them. */
const KEEP_REMOVED_DAYS = 180;

type Row = Kitchen[Table][number];

function isGone(row: Row): boolean {
  if ('staple' in row && row.staple) return false;
  if ('deleted' in row && row.deleted) return true;
  if ('outcome' in row && row.outcome) return true;
  // Meals are only of interest while their day is near; their id is the date.
  return 'recipeId' in row;
}

function mergeRows<R extends Row>(ours: R[], theirs: R[], oldest: string): R[] {
  const rows = new Map(ours.map((row) => [row.id, row]));
  for (const row of theirs) {
    const own = rows.get(row.id);
    const isNewer =
      !own ||
      row.updatedAt > own.updatedAt ||
      // Any rule will do for equal times, as long as every device picks the same row.
      (row.updatedAt === own.updatedAt && JSON.stringify(row) > JSON.stringify(own));
    if (isNewer) rows.set(row.id, row);
  }
  return [...rows.values()].filter((row) => row.updatedAt >= oldest || !isGone(row));
}

/** Joins two versions entry by entry; the later change of an entry wins. */
export function mergeKitchens(ours: Kitchen, theirs: Kitchen, now = new Date()): Kitchen {
  const oldest = addDays(toIsoDate(now), -KEEP_REMOVED_DAYS);
  return {
    food: mergeRows(ours.food, theirs.food, oldest),
    recipes: mergeRows(ours.recipes, theirs.recipes, oldest),
    plan: mergeRows(ours.plan, theirs.plan, oldest),
    shopping: mergeRows(ours.shopping, theirs.shopping, oldest),
  };
}

/** Whether both hold the same entries, in any order. */
export function isSameKitchen(a: Kitchen, b: Kitchen): boolean {
  const flat = (kitchen: Kitchen) =>
    [kitchen.food, kitchen.recipes, kitchen.plan, kitchen.shopping]
      .map((rows) =>
        rows
          .map((row) => JSON.stringify(row))
          .sort()
          .join(),
      )
      .join('|');
  return flat(a) === flat(b);
}
