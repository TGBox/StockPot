import { addDays, daysBetween, type IsoDate } from './dates';
import { urgencyOf, type FoodItem } from './food';
import { availabilityOf, type Availability, type Ingredient } from './ingredients';

export interface RecipeDraft {
  name: string;
  minutes: number;
  portions: number;
  ingredients: Ingredient[];
  steps: string;
  /** Address of the page it was taken from. */
  source?: string;
}

export interface Recipe extends RecipeDraft {
  id: string;
  updatedAt: string;
  /** The entry stays, so a later sync can tell other devices about it. */
  deleted?: true;
}

/** The meal of one day. The date is the id, so a day has at most one meal. */
export interface PlannedMeal {
  id: IsoDate;
  /** `null` once the meal was taken off the plan. */
  recipeId: string | null;
  /** A cooked meal stays in the week but needs no more shopping. */
  cooked?: true;
  updatedAt: string;
}

export interface CheckedRecipe {
  recipe: Recipe;
  ingredients: { ingredient: Ingredient; availability: Availability }[];
  /** How many ingredients are there in full. */
  ready: number;
  /** Names of food that should be eaten soon and is used here. */
  rescues: string[];
}

export function checkRecipe(recipe: Recipe, stock: FoodItem[], today: IsoDate): CheckedRecipe {
  const ingredients = recipe.ingredients.map((ingredient) => ({
    ingredient,
    availability: availabilityOf(ingredient, stock),
  }));
  const urgent = ingredients
    .flatMap(({ availability }) => availability.food)
    .filter((item) => {
      const days = daysBetween(today, item.bestBefore);
      return days >= 0 && urgencyOf(days) !== 'fresh';
    });
  return {
    recipe,
    ingredients,
    ready: ingredients.filter(({ availability }) => availability.state === 'there').length,
    rescues: [...new Set(urgent.map((item) => item.name))],
  };
}

/** Recipes that use up urgent food come first, then those with the fewest gaps. */
export function rankRecipes(recipes: CheckedRecipe[]): CheckedRecipe[] {
  const gaps = ({ ingredients, ready }: CheckedRecipe) => ingredients.length - ready;
  return [...recipes].sort(
    (a, b) =>
      b.rescues.length - a.rescues.length ||
      gaps(a) - gaps(b) ||
      a.recipe.name.localeCompare(b.recipe.name, 'de'),
  );
}

/** The original page. Data may come from a synced file, so only web addresses are accepted. */
export function sourceOf({ source }: Recipe): URL | null {
  try {
    const url = new URL(source ?? '');
    return /^https?:$/.test(url.protocol) ? url : null;
  } catch {
    return null;
  }
}

export function readyLabel({ ready, ingredients }: CheckedRecipe): string {
  return ready === ingredients.length
    ? 'Alle Zutaten da'
    : `${ready} von ${ingredients.length} Zutaten da`;
}

export const weekFrom = (today: IsoDate): IsoDate[] =>
  Array.from({ length: 7 }, (_, index) => addDays(today, index));

const lines = (text: string): Ingredient[] =>
  text.split('; ').map((part) => {
    const [name, amount, unit] = part.split('|');
    return amount ? { name, amount: Number(amount), unit } : { name };
  });

/** Offered while there are no recipes yet. */
export const SAMPLE_RECIPES: RecipeDraft[] = [
  {
    name: 'Spinat-Feta-Pasta',
    minutes: 20,
    portions: 2,
    ingredients: lines(
      'Spaghetti|250|g; Spinat|200|g; Feta|1|Packung; Olivenöl|2|EL; Knoblauch|2|Zehe',
    ),
    steps:
      'Spaghetti kochen. Knoblauch in Olivenöl anbraten, Spinat zugeben und zusammenfallen lassen. Feta zerbröseln und alles mit etwas Nudelwasser vermengen.',
  },
  {
    name: 'Shakshuka',
    minutes: 30,
    portions: 2,
    ingredients: lines(
      'Eier|4|Stück; Stückige Tomaten|1|Dose; Paprika|2|Stück; Zwiebel|1|Stück; Olivenöl|2|EL; Kreuzkümmel|1|TL',
    ),
    steps:
      'Zwiebel und Paprika in Olivenöl weich braten. Tomaten und Kreuzkümmel zugeben und 10 Minuten einkochen. Eier hineinschlagen und zugedeckt stocken lassen.',
  },
  {
    name: 'Kichererbsen-Curry',
    minutes: 35,
    portions: 2,
    ingredients: lines(
      'Kichererbsen|1|Dose; Karotten|300|g; Reis|150|g; Zwiebel|1|Stück; Kokosmilch|1|Dose; Currypulver|1|EL',
    ),
    steps:
      'Reis kochen. Zwiebel und Karotten anbraten, Currypulver kurz mitrösten. Kichererbsen und Kokosmilch zugeben und 15 Minuten köcheln lassen.',
  },
  {
    name: 'Pfannkuchen',
    minutes: 25,
    portions: 2,
    ingredients: lines('Milch|300|ml; Eier|2|Stück; Mehl|200|g; Salz'),
    steps:
      'Milch, Eier, Mehl und eine Prise Salz glatt rühren und 10 Minuten ruhen lassen. Den Teig portionsweise in einer heißen Pfanne ausbacken.',
  },
  {
    name: 'Ofengemüse mit Quark',
    minutes: 45,
    portions: 2,
    ingredients: lines(
      'Kartoffeln|500|g; Karotten|300|g; Paprika|1|Stück; Quark|250|g; Olivenöl|3|EL; Salz',
    ),
    steps:
      'Das Gemüse klein schneiden, mit Öl und Salz mischen und bei 200 Grad etwa 35 Minuten backen. Quark mit Salz verrühren und dazu servieren.',
  },
  {
    name: 'Bananen-Haferbrei',
    minutes: 10,
    portions: 1,
    ingredients: lines('Haferflocken|50|g; Milch|200|ml; Banane|1|Stück'),
    steps:
      'Haferflocken mit der Milch aufkochen und kurz quellen lassen. Die Banane zerdrücken und unterrühren.',
  },
];
