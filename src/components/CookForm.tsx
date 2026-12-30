import { useState } from 'react';
import { planUsage, type Usage } from '../domain/cooking';
import type { IsoDate } from '../domain/dates';
import { formatAmount, STORAGE_LABELS, type FoodDraft, type Storage } from '../domain/food';
import { leftoverOf } from '../domain/leftovers';
import type { CheckedRecipe } from '../domain/recipes';
import { Segments } from './Segments';

interface Props {
  recipe: CheckedRecipe;
  today: IsoDate;
  /** Returns false when the change could not be stored. */
  onSave: (usages: Usage[], leftover?: FoodDraft) => boolean;
}

const LEFTOVER_PLACES = (['fridge', 'freezer'] as const).map((id) => ({
  id,
  name: STORAGE_LABELS[id],
}));

interface Row extends Omit<Usage, 'used'> {
  /** Kept as typed, so the field can be empty while someone edits it. */
  used: string;
}

export function CookForm({ recipe, today, onSave }: Props) {
  const [rows, setRows] = useState<Row[]>(() =>
    planUsage(recipe).map((usage) => ({ ...usage, used: String(usage.used) })),
  );
  const [portions, setPortions] = useState('');
  const [storage, setStorage] = useState<Storage>('fridge');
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
    const left = Number(portions);
    if (!(left >= 0)) return setError('Gib bei den Resten eine Zahl ab 0 ein.');
    const usages = rows.map((row) => ({ ...row, used: Number(row.used) }));
    const leftover = left > 0 ? leftoverOf(recipe.recipe.name, left, storage, today) : undefined;
    if (!onSave(usages, leftover)) {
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
      <section className="stack">
        <h3>Ist etwas übrig?</h3>
        <div className="receipt-fields">
          <label>
            Reste
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="0"
              value={portions}
              onChange={(event) => setPortions(event.target.value)}
            />
            Portionen
          </label>
        </div>
        {Number(portions) > 0 && (
          <>
            <Segments
              label="Ort der Reste"
              options={LEFTOVER_PLACES}
              value={storage === 'freezer' ? 'freezer' : 'fridge'}
              onChange={setStorage}
            />
            <p className="muted">
              Im Kühlschrank halten Reste etwa 3 Tage, im Gefrierfach etwa 3 Monate.
            </p>
          </>
        )}
      </section>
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
