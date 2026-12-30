import { useState, type FormEvent } from 'react';
import { formatQuantity, parseIngredient } from '../domain/ingredients';
import type { ShoppingDraft, ShoppingItem } from '../domain/shopping';
import { Icon } from './Icon';

interface Props {
  shopping: ShoppingItem[];
  onStaples: () => void;
  onAdd: (draft: ShoppingDraft) => boolean;
  onCheck: (item: ShoppingItem, checked: boolean) => void;
  onRemove: (item: ShoppingItem) => void;
  /** Opens the check before bought food goes into the stock. */
  onStockUp: (items: ShoppingItem[]) => void;
}

export function ShoppingPage({ shopping, onStaples, onAdd, onCheck, onRemove, onStockUp }: Props) {
  const [text, setText] = useState('');
  const checked = shopping.filter((item) => item.checked);

  function submit(event: FormEvent) {
    event.preventDefault();
    const draft = parseIngredient(text);
    if (draft && onAdd(draft)) setText('');
  }

  return (
    <div className="content shopping">
      <div className="page-head">
        <h1>Einkaufsliste</h1>
        <button type="button" className="chip" onClick={onStaples}>
          Grundvorrat
        </button>
      </div>
      <form className="add-line" onSubmit={submit}>
        <input
          aria-label="Neuer Eintrag"
          autoComplete="off"
          enterKeyHint="done"
          placeholder="Zum Beispiel 2 l Milch"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <button type="submit" className="button">
          Hinzufügen
        </button>
      </form>
      {shopping.length === 0 ? (
        <p>
          Die Liste ist leer. Fehlende Zutaten kommen auch über ein Rezept dazu, und was du immer da
          haben willst, über den Grundvorrat.
        </p>
      ) : (
        <ul className="shopping-list">
          {shopping.map((item) => {
            const details = [formatQuantity(item), item.source && `für ${item.source}`];
            return (
              <li key={item.id}>
                <label>
                  <input
                    type="checkbox"
                    checked={item.checked}
                    onChange={(event) => onCheck(item, event.target.checked)}
                  />
                  <span>
                    <b>{item.name}</b>
                    <small>{details.filter(Boolean).join(', ')}</small>
                  </span>
                </label>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`${item.name} von der Liste nehmen`}
                  onClick={() => onRemove(item)}
                >
                  <Icon name="close" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {checked.length > 0 && (
        <button type="button" className="button" onClick={() => onStockUp(checked)}>
          {checked.length} Gekaufte in den Vorrat übernehmen
        </button>
      )}
    </div>
  );
}
