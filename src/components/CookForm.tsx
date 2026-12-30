import { useState } from 'react';
import { planUsage, type Usage } from '../domain/cooking';
import { formatAmount } from '../domain/food';
import type { CheckedRecipe } from '../domain/recipes';

interface Props {
  recipe: CheckedRecipe;
  /** Returns false when the change could not be stored. */
  onSave: (usages: Usage[]) => boolean;
}

interface Row extends Omit<Usage, 'used'> {
  /** Kept as typed, so the field can be empty while someone edits it. */
  used: string;
}

export function CookForm({ recipe, onSave }: Props) {
  const [rows, setRows] = useState<Row[]>(() =>
    planUsage(recipe).map((usage) => ({ ...usage, used: String(usage.used) })),
  );
  const [error, setError] = useState('');

  const change = (index: number, part: Partial<Row>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...part } : row)));

  function save() {
    const wrong = rows.find(
      ({ item, used }) => used === '' || !(Number(used) >= 0) || Number(used) > item.amount,
    );
    if (wrong) {
      return setError(
        `Bei „${wrong.item.name}“ geht eine Menge von 0 bis ${formatAmount(wrong.item)}.`,
      );
    }
    if (!onSave(rows.map((row) => ({ ...row, used: Number(row.used) })))) {
      setError(
        'Der Browser konnte nicht speichern. Gib Speicherplatz frei und versuch es noch einmal.',
      );
    }
  }

  return (
    <>
      <p>
        {rows.length
          ? 'Das nimmt StockPot aus deinem Vorrat. Ändere die Mengen, wenn du mehr oder weniger verbraucht hast.'
          : 'Von diesen Zutaten ist nichts im Vorrat, es gibt also nichts auszutragen.'}
      </p>
      <ul className="ingredients">
        {rows.map(({ item, used, discardRest }, index) => {
          const hasRest = Number(used) < item.amount;
          return (
            <li key={item.id} className="usage">
              <span>
                <b>{item.name}</b>
                <small>Im Vorrat: {formatAmount(item)}</small>
              </span>
              <div className="receipt-fields">
                <label>
                  Verbraucht
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    max={item.amount}
                    step="any"
                    aria-label={`Verbraucht von ${item.name} in ${item.unit}`}
                    value={used}
                    onChange={(event) => change(index, { used: event.target.value })}
                  />
                  {item.unit}
                </label>
                {hasRest && (
                  <button
                    type="button"
                    className="chip"
                    aria-label={`${item.name}: Rest weggeworfen`}
                    aria-pressed={discardRest}
                    onClick={() => change(index, { discardRest: !discardRest })}
                  >
                    Rest weggeworfen
                  </button>
                )}
              </div>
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
        <button type="button" className="button" onClick={save}>
          {rows.length ? 'Austragen' : 'Als gekocht merken'}
        </button>
      </div>
    </>
  );
}
