import { describe, expect, it } from 'vitest';
import type { FoodItem, Unit } from '../src/domain/food';
import { parseIngredient } from '../src/domain/ingredients';
import type { ShoppingItem } from '../src/domain/shopping';
import { needOf, restock, toStaple, type Staple } from '../src/domain/staples';

const updatedAt = '2026-12-30T12:00:00.000Z';
const food = (name: string, amount = 1, unit: Unit = 'Stück'): FoodItem => ({
  id: name,
  name,
  amount,
  unit,
  place: 'pantry',
  bestBefore: '2027-03-01',
  estimated: false,
  updatedAt,
});
const staple = (line: string): Staple => ({
  ...toStaple(parseIngredient(line)!),
  id: 's',
  updatedAt,
});
const listed = (line: string, id = 'x'): ShoppingItem => ({
  ...parseIngredient(line)!,
  id,
  checked: false,
  updatedAt,
});

describe('needOf', () => {
  it.each<[string, FoodItem[], object | null]>([
    ['Salz', [], { name: 'Salz' }],
    ['Salz', [food('Salz')], null],
    ['2 Packungen Nudeln', [], { name: 'Nudeln', amount: 2, unit: 'Packung' }],
    ['2 Packungen Nudeln', [food('Nudeln')], { name: 'Nudeln', amount: 1, unit: 'Packung' }],
    ['3 Gläser Pesto', [food('Pesto', 1.5, 'Glas')], { name: 'Pesto', amount: 2, unit: 'Glas' }],
    ['2 l Milch', [food('H-Milch', 500, 'ml')], { name: 'Milch', amount: 1.5, unit: 'l' }],
    ['1 l Milch', [food('Milch', 1, 'Packung')], null],
    ['Milch', [food('Buttermilch')], { name: 'Milch' }],
    ['Milch', [{ ...food('Milch'), outcome: 'used' }], { name: 'Milch' }],
  ])('%s', (line, stock, expected) => {
    expect(needOf(staple(line), stock)).toEqual(expected);
  });
});

describe('restock', () => {
  const nudeln = staple('3 Packungen Nudeln');
  const own = (amount: number) => listed(`${amount} Packungen Nudeln`, 'staple s');
  const run = (from: number, to: number, before: ShoppingItem[] = [], after = before) => {
    const stock = (amount: number) => (amount ? [food('Nudeln', amount, 'Packung')] : []);
    const { entries } = restock(
      { food: stock(from), shopping: [nudeln, ...before] },
      { food: stock(to), shopping: [nudeln, ...after] },
    );
    return entries.map(({ id, amount, deleted }) => [id, deleted ? 'removed' : amount]);
  };

  it('adds what is missing and follows further changes', () => {
    expect(run(3, 2)).toEqual([['staple s', 1]]);
    expect(run(2, 1, [own(1)])).toEqual([['staple s', 2]]);
    expect(run(1, 2, [own(2)])).toEqual([['staple s', 1]]);
    expect(run(2, 3, [own(1)])).toEqual([['staple s', 'removed']]);
  });

  it('leaves an entry off that was removed by hand, until more is used up', () => {
    expect(run(2, 2, [own(1)], [])).toEqual([]);
    expect(run(1, 2)).toEqual([]);
    expect(run(2, 1)).toEqual([['staple s', 2]]);
  });

  it('keeps the rest on the list when less than needed was bought', () => {
    expect(run(0, 2, [own(3)], [{ ...own(3), deleted: true }])).toEqual([['staple s', 1]]);
  });

  it('uses an entry that is already there and never lowers it', () => {
    expect(run(3, 1, [listed('1 Packung Nudeln')])).toEqual([['x', 2]]);
    expect(run(3, 1, [listed('5 Packungen Nudeln')])).toEqual([]);
    expect(run(2, 3, [own(5)])).toEqual([]);
  });

  it('follows a new, a changed and a removed staple', () => {
    const plain: ShoppingItem = { ...nudeln, staple: undefined };
    const at = (shopping: ShoppingItem[]) => ({ food: [], shopping });
    expect(restock(at([]), at([nudeln])).added).toEqual(['Nudeln']);
    const more = { ...nudeln, amount: 4 };
    expect(restock(at([nudeln, own(3)]), at([more, own(3)])).entries[0].amount).toBe(4);
    expect(restock(at([nudeln, own(3)]), at([plain, own(3)])).entries[0].deleted).toBe(true);
  });
});
