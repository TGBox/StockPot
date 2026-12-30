import { applyUsage, planUsage } from './cooking';
import { addDays, daysBetween, type IsoDate } from './dates';
import { inStock, type FoodItem } from './food';
import {
  checkRecipe,
  weekFrom,
  type CheckedRecipe,
  type PlannedMeal,
  type Recipe,
} from './recipes';

export interface MealIdea {
  date: IsoDate;
  /** Checked against what should still be there on that day. */
  recipe: CheckedRecipe;
  /** Names of food it uses up that would not last much longer than the week. */
  saves: string[];
}

const HORIZON = 8;
const GAP_COST = 2;
/** A meal of the days before should not come back at once. */
const REPEAT_COST = 5;
const RECENT_DAYS = 7;

/** The entries a recipe would start with, one for each ingredient that is there. */
const firstFood = ({ ingredients }: CheckedRecipe): FoodItem[] => [
  ...new Set(ingredients.flatMap(({ availability }) => availability.food.slice(0, 1))),
];

function cookFrom(stock: FoodItem[], recipe: CheckedRecipe): FoodItem[] {
  const changed = new Map(applyUsage(planUsage(recipe)).map((item) => [item.id, item]));
  return inStock(stock.map((item) => changed.get(item.id) ?? item));
}

/**
 * Finds a meal for each free day of the week. Goes through the days in order and takes the recipe
 * that uses up the most urgent food, then goes on with what is left of the stock.
 */
export function suggestWeek(
  recipes: Recipe[],
  stock: FoodItem[],
  plan: PlannedMeal[],
  today: IsoDate,
): MealIdea[] {
  const active = recipes.filter((recipe) => !recipe.deleted);
  const planned = new Map(plan.map((meal) => [meal.id, meal]));
  const week = weekFrom(today);
  const used = new Set(week.map((date) => planned.get(date)?.recipeId));
  const recent = new Set(
    plan
      .filter(({ id }) => id < today && id >= addDays(today, -RECENT_DAYS))
      .map((meal) => meal.recipeId),
  );
  const ideas: MealIdea[] = [];
  let left = stock;

  for (const date of week) {
    const fresh = left.filter((item) => item.bestBefore >= date);
    const check = (recipe: Recipe) => checkRecipe(recipe, fresh, date);
    const meal = planned.get(date);
    const fixed = active.find(({ id }) => id === meal?.recipeId);
    if (fixed) {
      // What was cooked already is no longer in the stock.
      if (!meal?.cooked) left = cookFrom(left, check(fixed));
      continue;
    }

    const urgent = (recipe: CheckedRecipe) =>
      firstFood(recipe).filter((item) => daysBetween(date, item.bestBefore) < HORIZON);
    const score = (recipe: CheckedRecipe) =>
      urgent(recipe).reduce((sum, item) => sum + HORIZON - daysBetween(date, item.bestBefore), 0) -
      GAP_COST * (recipe.ingredients.length - recipe.ready) -
      (recent.has(recipe.recipe.id) ? REPEAT_COST : 0);
    const best = active
      .filter(({ id }) => !used.has(id))
      .map((recipe) => check(recipe))
      .map((recipe) => ({ recipe, score: score(recipe) }))
      .sort(
        (a, b) =>
          b.score - a.score || a.recipe.recipe.name.localeCompare(b.recipe.recipe.name, 'de'),
      )
      .at(0)?.recipe;
    if (!best) break;
    used.add(best.recipe.id);
    ideas.push({ date, recipe: best, saves: [...new Set(urgent(best).map(({ name }) => name))] });
    left = cookFrom(left, best);
  }
  return ideas;
}
