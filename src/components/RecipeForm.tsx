import { useState, type FormEvent } from 'react';
import { formatIngredient, parseIngredients } from '../domain/ingredients';
import type { Recipe, RecipeDraft } from '../domain/recipes';

interface Props {
  recipe?: Recipe;
  /** Returns false when the recipe could not be stored. */
  onSave: (draft: RecipeDraft) => boolean;
}

export function RecipeForm({ recipe, onSave }: Props) {
  const [name, setName] = useState(recipe?.name ?? '');
  const [ingredients, setIngredients] = useState(
    recipe?.ingredients.map(formatIngredient).join('\n') ?? '',
  );
  const [steps, setSteps] = useState(recipe?.steps ?? '');
  const [minutes, setMinutes] = useState(String(recipe?.minutes ?? 30));
  const [portions, setPortions] = useState(String(recipe?.portions ?? 2));
  const [error, setError] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = parseIngredients(ingredients);
    if (!name.trim()) return setError('Gib dem Rezept einen Namen.');
    if (!parsed.length) return setError('Trag mindestens eine Zutat ein.');
    if (!(Number(minutes) > 0)) return setError('Gib eine Dauer über 0 Minuten ein.');
    if (!(Number(portions) > 0)) return setError('Gib mindestens eine Portion an.');
    const draft = {
      name: name.trim(),
      ingredients: parsed,
      steps: steps.trim(),
      minutes: Number(minutes),
      portions: Number(portions),
    };
    if (!onSave(draft)) {
      setError(
        'Der Browser konnte nicht speichern. Gib Speicherplatz frei und versuch es noch einmal.',
      );
    }
  }

  return (
    <form className="food-form" onSubmit={submit} noValidate>
      <label className="wide">
        Name
        <input
          autoFocus={!recipe}
          autoComplete="off"
          placeholder="Zum Beispiel Linsensuppe"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="wide">
        Zutaten, eine pro Zeile
        <textarea
          rows={6}
          placeholder={'200 g Rote Linsen\n2 Karotten\nSalz'}
          value={ingredients}
          onChange={(event) => setIngredients(event.target.value)}
        />
      </label>
      <label className="wide">
        Zubereitung
        <textarea rows={4} value={steps} onChange={(event) => setSteps(event.target.value)} />
      </label>
      <label>
        Dauer in Minuten
        <input
          type="number"
          inputMode="numeric"
          min="1"
          value={minutes}
          onChange={(event) => setMinutes(event.target.value)}
        />
      </label>
      <label>
        Portionen
        <input
          type="number"
          inputMode="numeric"
          min="1"
          value={portions}
          onChange={(event) => setPortions(event.target.value)}
        />
      </label>
      {error && (
        <p className="wide error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="button wide">
        Rezept speichern
      </button>
    </form>
  );
}
