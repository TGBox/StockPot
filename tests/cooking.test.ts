import { expect, it } from 'vitest';
import { applyUsage, planUsage } from '../src/domain/cooking';
import type { FoodItem, Place, Unit } from '../src/domain/food';
import { parseIngredients } from '../src/domain/ingredients';
import { checkRecipe } from '../src/domain/recipes';

const updatedAt = '2026-12-30T12:00:00.000Z';
const food = (id: string, name: string, amount: number, unit: Unit, place: Place = 'fridge') =>
  ({
    id,
    name,
    amount,
    unit,
    place,
    bestBefore: '2027-01-05',
    estimated: false,
    updatedAt,
  }) satisfies FoodItem;

function plan(ingredients: string, stock: FoodItem[]) {
  const recipe = {
    id: 'r',
    name: 'R',
    minutes: 1,
    portions: 1,
    steps: '',
    updatedAt,
    ingredients: parseIngredients(ingredients),
  };
  return planUsage(checkRecipe(recipe, stock, '2026-12-30'));
}
const used = (...args: Parameters<typeof plan>) =>
  plan(...args).map((usage) => [usage.item.id, usage.used]);

it('takes from the first entry before the next and converts units', () => {
  const stock = [food('a', 'Milch', 200, 'ml'), food('b', 'H-Milch', 1, 'l')];
  expect(used('500 ml Milch', stock)).toEqual([
    ['a', 200],
    ['b', 0.3],
  ]);
});

it('never takes more than there is, also for two ingredients of the same food', () => {
  expect(used('2 Eier\n6 Eier', [food('a', 'Eier', 6, 'Stück')])).toEqual([['a', 6]]);
});

it('guesses when units cannot be compared', () => {
  const stock = [
    food('a', 'Spinat', 1, 'Stück'),
    food('b', 'Mehl', 1, 'Packung', 'pantry'),
    food('c', 'Senf', 1, 'Glas'),
  ];
  expect(used('200 g Spinat\n200 g Mehl\n1 EL Senf', stock)).toEqual([
    ['a', 1],
    ['b', 0],
    ['c', 0],
  ]);
});

it('uses up, reduces, throws away or leaves entries', () => {
  const item = (id: string) => food(id, id, 3, 'Stück');
  const result = applyUsage([
    { item: item('a'), used: 3, discardRest: true },
    { item: item('b'), used: 1, discardRest: false },
    { item: item('c'), used: 1, discardRest: true },
    { item: item('d'), used: 0, discardRest: false },
  ]);
  expect(result.map(({ id, amount, outcome }) => [id, amount, outcome])).toEqual([
    ['a', 3, 'used'],
    ['b', 2, undefined],
    ['c', 2, 'wasted'],
  ]);
});
