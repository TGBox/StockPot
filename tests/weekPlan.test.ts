import { expect, it } from 'vitest';
import { addDays } from '../src/domain/dates';
import type { FoodItem } from '../src/domain/food';
import { parseIngredients } from '../src/domain/ingredients';
import type { PlannedMeal, Recipe } from '../src/domain/recipes';
import { suggestWeek } from '../src/domain/weekPlan';

const TODAY = '2026-12-30';
const updatedAt = '2026-12-30T12:00:00.000Z';
const food = (name: string, days: number, amount = 200): FoodItem => ({
  id: name,
  name,
  amount,
  unit: 'g',
  place: 'fridge',
  bestBefore: addDays(TODAY, days),
  estimated: false,
  updatedAt,
});
const recipe = (name: string, ingredients: string): Recipe => ({
  id: name,
  name,
  minutes: 1,
  portions: 1,
  steps: '',
  updatedAt,
  ingredients: parseIngredients(ingredients),
});
const meal = (days: number, recipeId: string, cooked?: true): PlannedMeal => ({
  id: addDays(TODAY, days),
  recipeId,
  cooked,
  updatedAt,
});
const suggest = (recipes: Recipe[], stock: FoodItem[], plan: PlannedMeal[] = []) =>
  suggestWeek(recipes, stock, plan, TODAY).map(({ date, recipe: { recipe }, saves }) =>
    [date.slice(5), recipe.name, ...saves].join(' '),
  );

const SOUP = recipe('Suppe', '200 g Karotten');
const PASTA = recipe('Pasta', '200 g Spinat');
const GRATIN = recipe('Gratin', '200 g Spinat\n200 g Lauch');

it('uses up what expires first, and nothing twice', () => {
  const stock = [food('Spinat', 1), food('Karotten', 5)];
  expect(suggest([SOUP, PASTA], stock)).toEqual(['12-30 Pasta Spinat', '12-31 Suppe Karotten']);
  // The spinach is gone after the pasta, so it no longer speaks for the gratin.
  expect(suggest([GRATIN, PASTA, SOUP], stock)).toEqual([
    '12-30 Pasta Spinat',
    '12-31 Suppe Karotten',
    '01-01 Gratin',
  ]);
});

it('keeps planned days and what they need', () => {
  const stock = [food('Spinat', 3), food('Karotten', 5)];
  expect(suggest([SOUP, PASTA, GRATIN], stock, [meal(0, 'Pasta')])).toEqual([
    '12-31 Suppe Karotten',
    '01-01 Gratin',
  ]);
  expect(suggest([PASTA, GRATIN], stock, [meal(0, 'Pasta', true)])).toEqual([
    '12-31 Gratin Spinat',
  ]);
});

it('does not count on food that has expired by then, and avoids recent meals', () => {
  expect(suggest([PASTA], [food('Spinat', 0)], [meal(0, 'x', true)])).toEqual([
    '12-30 Pasta Spinat',
  ]);
  expect(suggest([PASTA], [food('Spinat', -1)])).toEqual(['12-30 Pasta']);
  expect(suggest([PASTA, SOUP], [], [meal(-1, 'Pasta')])[0]).toBe('12-30 Suppe');
});
