import { useState, type FormEvent } from 'react';
import { formatIngredient, parseIngredients } from '../domain/ingredients';
import type { Recipe, RecipeDraft } from '../domain/recipes';

interface Props {
  recipe?: Recipe;
  /** What to start a new recipe with. */
  draft?: RecipeDraft;
  /** Shown above a new recipe. */
  intro?: string;
  /** Returns false when the recipe could not be stored. */
  onSave: (draft: RecipeDraft) => boolean;
}

export function RecipeForm({ recipe, draft: imported, intro, onSave }: Props) {
  const start = recipe ?? imported;
  const [name, setName] = useState(start?.name ?? '');
  const [ingredients, setIngredients] = useState(
    start?.ingredients.map(formatIngredient).join('\n') ?? '',
  );
  const [steps, setSteps] = useState(start?.steps ?? '');
  const [minutes, setMinutes] = useState(String(start?.minutes ?? 30));
  const [portions, setPortions] = useState(String(start?.portions ?? 2));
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
      ...(start?.source && { source: start.source }),
    };
    if (!onSave(draft)) {
      setError(
        'Der Browser konnte nicht speichern. Gib Speicherplatz frei und versuch es noch einmal.',
      );
    }
  }

  return (
    <form className="food-form" onSubmit={submit} noValidate>
      {intro && <p className="wide">{intro}</p>}
      <label className="wide">
        Name
        <input
          autoFocus={!start}
          autoComplete="off"
          placeholder="Zum Beispiel Linsensuppe"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="wide">
        Zutaten, eine pro Zeile
        <textarea
          rows={start ? 10 : 6}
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
