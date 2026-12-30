import { useMemo, useState } from 'react';
import { dayLabel, type IsoDate } from '../domain/dates';
import type { FoodItem } from '../domain/food';
import { readyLabel, type PlannedMeal, type Recipe } from '../domain/recipes';
import { suggestWeek, type MealIdea } from '../domain/weekPlan';

interface Props {
  recipes: Recipe[];
  stock: FoodItem[];
  plan: PlannedMeal[];
  today: IsoDate;
  /** Returns false when the meals could not be stored. */
  onSave: (meals: { date: IsoDate; recipeId: string }[]) => boolean;
}

function reasonOf({ recipe, saves }: MealIdea): string {
  const ready = readyLabel(recipe);
  return saves.length ? `Verbraucht ${saves.join(', ')}. ${ready}` : ready;
}

export function WeekSuggestion({ recipes, stock, plan, today, onSave }: Props) {
  const ideas = useMemo(
    () => suggestWeek(recipes, stock, plan, today),
    [recipes, stock, plan, today],
  );
  const choices = useMemo(
    () =>
      recipes
        .filter((recipe) => !recipe.deleted)
        .sort((a, b) => a.name.localeCompare(b.name, 'de')),
    [recipes],
  );
  /** What was picked instead of the suggestion; empty for a free day. */
  const [picked, setPicked] = useState<Record<IsoDate, string>>({});
  const [error, setError] = useState('');
  const meals = ideas
    .map(({ date, recipe }) => ({ date, recipeId: picked[date] ?? recipe.recipe.id }))
    .filter(({ recipeId }) => recipeId !== '');

  if (ideas.length === 0) {
    return <p>Alle deine Rezepte sind schon eingeplant. Mit mehr Rezepten füllt sich die Woche.</p>;
  }
  return (
    <>
      <p>
        Was bald abläuft, kommt zuerst dran. Du kannst jeden Tag ändern oder frei lassen. Fehlende
        Zutaten setzt du danach auf die Einkaufsliste.
      </p>
      <ul className="ideas">
        {ideas.map((idea) => {
          const { date, recipe } = idea;
          const value = picked[date] ?? recipe.recipe.id;
          return (
            <li key={date}>
              <label>
                {dayLabel(date, today)}
                <select
                  value={value}
                  onChange={(event) => setPicked({ ...picked, [date]: event.target.value })}
                >
                  <option value="">frei lassen</option>
                  {choices.map(({ id, name }) => (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
              {value === recipe.recipe.id && <p className="muted">{reasonOf(idea)}</p>}
            </li>
          );
        })}
      </ul>
      <div className="sheet-foot">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button
          type="button"
          className="button"
          disabled={meals.length === 0}
          onClick={() => {
            if (!onSave(meals)) {
              setError(
                'Der Browser konnte nicht speichern. Gib Speicherplatz frei und versuch es noch einmal.',
              );
            }
          }}
        >
          {meals.length === 0 ? 'Nichts ausgewählt' : `${meals.length} Essen einplanen`}
        </button>
      </div>
    </>
  );
}
