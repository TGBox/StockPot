import { describe, expect, it } from 'vitest';
import type { FoodItem, Unit } from '../src/domain/food';
import {
  availabilityOf,
  formatIngredient,
  isSameFood,
  parseIngredient,
} from '../src/domain/ingredients';
import { checkRecipe, rankRecipes, SAMPLE_RECIPES } from '../src/domain/recipes';
import { findGaps, type ShoppingItem } from '../src/domain/shopping';

const TODAY = '2026-12-30';
const updatedAt = '2026-12-30T12:00:00.000Z';
const food = (name: string, amount = 1, unit: Unit = 'Stück', bestBefore = '2027-03-01') =>
  ({
    id: name,
    name,
    amount,
    unit,
    place: 'fridge',
    bestBefore,
    estimated: false,
    updatedAt,
  }) satisfies FoodItem;
const listed = (name: string, amount?: number, unit?: string): ShoppingItem => ({
  id: name,
  name,
  amount,
  unit,
  checked: false,
  updatedAt,
});
const need = (line: string) => parseIngredient(line)!;

describe('parseIngredient', () => {
  it.each([
    ['200 g Rote Linsen', { name: 'Rote Linsen', amount: 200, unit: 'g' }],
    ['200g Mehl', { name: 'Mehl', amount: 200, unit: 'g' }],
    ['Karotten, 2 Stück', { name: 'Karotten', amount: 2, unit: 'Stück' }],
    ['2 Eier', { name: 'Eier', amount: 2, unit: 'Stück' }],
    ['1/2 Bund Petersilie', { name: 'Petersilie', amount: 0.5, unit: 'Bund' }],
    ['1 ½ l Milch', { name: 'Milch', amount: 1.5, unit: 'l' }],
    ['½ TL Salz', { name: 'Salz', amount: 0.5, unit: 'TL' }],
    ['2-3 Zehen Knoblauch', { name: 'Knoblauch', amount: 3, unit: 'Zehe' }],
    ['- 1,5 kg Kartoffeln', { name: 'Kartoffeln', amount: 1.5, unit: 'kg' }],
    ['1 Zwiebel, gehackt', { name: 'Zwiebel, gehackt', amount: 1, unit: 'Stück' }],
    ['Salz', { name: 'Salz' }],
    ['  ', null],
  ])('reads %s', (line, expected) => {
    expect(parseIngredient(line)).toEqual(expected);
  });

  it('writes sample ingredients so that they read back the same', () => {
    for (const ingredient of SAMPLE_RECIPES.flatMap((recipe) => recipe.ingredients)) {
      expect(parseIngredient(formatIngredient(ingredient))).toEqual(ingredient);
    }
  });
});

describe('isSameFood', () => {
  it.each([
    ['Milch', 'Bio Milch 3,8%'],
    ['Milch', 'H-Milch 1,5%'],
    ['Spinat', 'Blattspinat'],
    ['Blattspinat', 'TK-Spinat'],
    ['Eier', 'Eier Freiland 10er'],
    ['1 Ei', 'Eier'],
    ['Tomaten', 'Tomate'],
    ['Zwiebel, gehackt', 'Zwiebeln'],
    ['Äpfel', 'Apfel Elstar'],
    ['Reis', 'Basmatireis'],
    ['Hackfleisch', 'Gemischtes Hack 500 g'],
    ['Möhren', 'Karotten'],
    ['Paprikaschote, rote', 'Paprika'],
    ['Olivenöl', 'Öl'],
    ['Rote Linsen', 'Linsen'],
  ])('%s is %s', (wanted, name) => {
    expect(isSameFood(wanted, name)).toBe(true);
  });

  it.each([
    ['Milch', 'Buttermilch'],
    ['Kokosmilch', 'Milch'],
    ['Butter', 'Erdnussbutter'],
    ['Kartoffeln', 'Süßkartoffeln'],
    ['Lauch', 'Knoblauch'],
    ['Käse', 'Frischkäse'],
    ['Reis', 'Eis'],
    ['Eier', 'Reis'],
    ['Stückige Tomaten', 'Rispentomaten'],
  ])('%s is not %s', (wanted, name) => {
    expect(isSameFood(wanted, name)).toBe(false);
  });
});

describe('availabilityOf', () => {
  it('compares amounts across units and names the gap', () => {
    expect(availabilityOf(need('800 g Mehl'), [food('Mehl', 1, 'kg')]).state).toBe('there');
    const short = availabilityOf(need('1,5 kg Mehl'), [
      food('Mehl', 200, 'g'),
      food('Mehl', 200, 'g'),
    ]);
    expect(short).toMatchObject({ state: 'short', buy: { amount: 1.1, unit: 'kg' } });
  });

  it('counts food as there when the units cannot be compared', () => {
    expect(availabilityOf(need('2 EL Olivenöl'), [food('Olivenöl', 1, 'Flasche')]).state).toBe(
      'there',
    );
  });

  it('never asks to buy salt or water', () => {
    expect(availabilityOf(need('1 TL Salz'), []).state).toBe('there');
    expect(availabilityOf(need('500 ml Wasser'), []).state).toBe('there');
    expect(availabilityOf(need('Mehl'), []).state).toBe('missing');
  });
});

describe('findGaps', () => {
  it('adds up what several meals need and subtracts the stock', () => {
    const gaps = findGaps(
      [need('2 Eier'), need('200 g Mehl'), need('4 Eier'), need('1 kg Mehl')],
      [food('Eier', 4)],
      [],
      'x',
    );
    expect(gaps.add).toEqual([
      { name: 'Eier', amount: 2, unit: 'Stück', source: 'x' },
      { name: 'Mehl', amount: 1.2, unit: 'kg', source: 'x' },
    ]);
  });

  it('only raises entries that are on the list with too little', () => {
    const list = [listed('Eier', 2, 'Stück'), listed('Mehl', 1, 'kg'), listed('Milch')];
    const gaps = findGaps([need('6 Eier'), need('200 g Mehl'), need('Quark')], [], list, 'x');
    expect(gaps.raise.map(({ id, amount }) => [id, amount])).toEqual([['Eier', 6]]);
    expect(gaps.add.map(({ name }) => name)).toEqual(['Quark']);
  });
});

it('ranks recipes that rescue food first and ignores expired food', () => {
  const stock = [
    food('Hack', 1, 'Stück', '2026-12-29'),
    food('Spinat', 200, 'g', '2026-12-31'),
    food('Mehl', 1, 'kg'),
  ];
  const recipe = (name: string, line: string) =>
    checkRecipe(
      { id: name, name, minutes: 1, portions: 1, steps: '', updatedAt, ingredients: [need(line)] },
      stock,
      TODAY,
    );
  const ranked = rankRecipes([
    recipe('Bolognese', 'Hack'),
    recipe('Curry', 'Curry'),
    recipe('Quiche', 'Spinat'),
    recipe('Brot', 'Mehl'),
  ]);
  expect(ranked.map(({ recipe: { name }, rescues }) => [name, ...rescues])).toEqual([
    ['Quiche', 'Spinat'],
    ['Bolognese'],
    ['Brot'],
    ['Curry'],
  ]);
});
