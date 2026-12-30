import { useEffect, useRef, useState, type FormEvent } from 'react';
import { findLink, readRecipeText } from '../domain/recipeImport';
import type { RecipeDraft } from '../domain/recipes';
import { loadRecipe, LoadError, type LoadProblem } from '../recipes/loadRecipe';

interface Props {
  onRecipe: (draft: RecipeDraft) => void;
}

const COPY_INSTEAD =
  'Kopier auf der Seite Zutaten und Zubereitung und füg den Text hier statt des Links ein.';
const PROBLEMS: Record<LoadProblem, string> = {
  offline: `Die Seite ließ sich nicht laden. Prüf die Internetverbindung und versuch es noch einmal. Oder: ${COPY_INSTEAD}`,
  busy: `Gerade kamen zu viele Anfragen. Versuch es in einer Minute noch einmal. Oder: ${COPY_INSTEAD}`,
  blocked: `Diese Seite lässt sich nicht laden. ${COPY_INSTEAD}`,
  empty: `Auf dieser Seite hat StockPot kein Rezept gefunden. ${COPY_INSTEAD}`,
};

export function RecipeImport({ onRecipe }: Props) {
  const [text, setText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController>(null);
  useEffect(() => () => abort.current?.abort(), []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (isLoading) return;
    setError('');
    const link = findLink(text);
    if (!link) {
      const recipe = readRecipeText(text);
      if (recipe) return onRecipe(recipe);
      return setError(
        text.trim()
          ? 'In diesem Text sind keine Zutaten zu erkennen. Am besten steht jede Zutat in einer eigenen Zeile.'
          : 'Füg zuerst einen Link oder den Text eines Rezepts ein.',
      );
    }
    const controller = new AbortController();
    abort.current = controller;
    setIsLoading(true);
    try {
      onRecipe(await loadRecipe(link, controller.signal));
    } catch (problem) {
      // Otherwise the dialog was closed.
      if (problem instanceof LoadError) setError(PROBLEMS[problem.problem]);
    }
    setIsLoading(false);
  }

  return (
    <form className="choices" onSubmit={(event) => void submit(event)}>
      <label>
        Link oder Text
        <textarea
          autoFocus
          rows={7}
          placeholder="Link zum Rezept einfügen, oder Zutaten und Zubereitung als Text"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="button" disabled={isLoading}>
        {isLoading ? 'Rezept wird geladen' : 'Rezept übernehmen'}
      </button>
      <p className="muted">
        Bei einem Link lädt der Dienst{' '}
        <a href="https://jina.ai/reader" target="_blank" rel="noreferrer">
          Jina Reader
        </a>{' '}
        die Seite für dich. Er erfährt die Adresse des Rezepts und wie jede Webseite deine
        IP-Adresse, aber nichts aus deinem Vorrat. Eingefügter Text bleibt auf deinem Gerät.
      </p>
    </form>
  );
}
