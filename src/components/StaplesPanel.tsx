import { useRef, useState, type FormEvent } from 'react';
import type { FoodItem } from '../domain/food';
import { formatIngredient, parseIngredient, type Ingredient } from '../domain/ingredients';
import { describeStaple, findStaple, needOf, type Staple } from '../domain/staples';
import { Icon } from './Icon';

interface Props {
  staples: Staple[];
  stock: FoodItem[];
  /** Why the last change could not be stored. */
  failure?: string;
  onSave: (ingredient: Ingredient) => boolean;
  onRemove: (staple: Staple) => void;
}

export function StaplesPanel({ staples, stock, failure, onSave, onRemove }: Props) {
  const [text, setText] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const draft = parseIngredient(text);
  const sorted = [...staples].sort((a, b) => a.name.localeCompare(b.name, 'de'));

  function submit(event: FormEvent) {
    event.preventDefault();
    if (draft && onSave(draft)) setText('');
  }

  return (
    <>
      <p>
        Leg fest, was immer da sein soll. Ist weniger im Vorrat, setzt StockPot den Rest von selbst
        auf die Einkaufsliste.
      </p>
      <form className="add-line" onSubmit={submit}>
        <input
          ref={input}
          aria-label="Was immer da sein soll"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="2 Packungen Nudeln"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="button">
          {draft && findStaple(staples, draft.name) ? 'Ändern' : 'Hinzufügen'}
        </button>
      </form>
      {failure && (
        <p className="error" role="alert">
          {failure}
        </p>
      )}
      {sorted.length > 0 && (
        <ul className="staples">
          {sorted.map((staple) => (
            <li key={staple.id}>
              <button
                type="button"
                onClick={() => {
                  setText(formatIngredient(staple));
                  input.current?.focus();
                }}
              >
                <b>{staple.name}</b>
                <small>{describeStaple(staple, stock)}</small>
              </button>
              {needOf(staple, stock) && <span className="warn">nachkaufen</span>}
              <button
                type="button"
                className="icon-button"
                aria-label={`${staple.name} aus dem Grundvorrat nehmen`}
                onClick={() => onRemove(staple)}
              >
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {sorted.length > 0 && (
        <p className="muted">Tipp auf einen Eintrag, um die Menge zu ändern.</p>
      )}
    </>
  );
}
