import { useState } from 'react';
import { addDays, type IsoDate } from '../domain/dates';
import { PLACE_LABELS, type FoodDraft } from '../domain/food';
import type { ReceiptItem } from '../domain/receipt';

interface Props {
  items: ReceiptItem[];
  today: IsoDate;
  /** Returns false when the entries could not be stored. */
  onSave: (drafts: FoodDraft[]) => boolean;
}

interface Row extends Omit<ReceiptItem, 'amount' | 'days'> {
  checked: boolean;
  /** Kept as typed, so a field can be empty while someone edits it. */
  amount: string;
  days: string;
}

const isComplete = (row: Row) =>
  row.name.trim() !== '' && Number(row.amount) > 0 && /^\d{1,4}$/.test(row.days);

export function ReceiptReview({ items, today, onSave }: Props) {
  const [rows, setRows] = useState<Row[]>(() =>
    items.map((item) => ({
      ...item,
      checked: item.food,
      amount: String(item.amount),
      days: String(item.days),
    })),
  );
  const [error, setError] = useState('');
  const chosen = rows.filter((row) => row.checked);

  const change = (index: number, part: Partial<Row>) =>
    setRows((current) => current.map((row, i) => (i === index ? { ...row, ...part } : row)));

  function save() {
    const incomplete = chosen.find((row) => !isComplete(row));
    if (incomplete) {
      return setError(
        `Bei „${incomplete.name.trim() || incomplete.raw}“ fehlt der Name, die Menge oder die Haltbarkeit.`,
      );
    }
    const drafts = chosen.map((row) => ({
      name: row.name.trim(),
      amount: Number(row.amount),
      unit: row.unit,
      place: row.place,
      bestBefore: addDays(today, Number(row.days)),
      estimated: true,
    }));
    if (!onSave(drafts)) {
      setError(
        'Der Browser konnte nicht speichern. Gib Speicherplatz frei und versuch es noch einmal.',
      );
    }
  }

  return (
    <>
      <p>
        Auf dem Kassenzettel steht kein Ablaufdatum. Die Haltbarkeit ist deshalb geschätzt. Schau
        kurz drüber, bevor du alles übernimmst.
      </p>
      <ul>
        {rows.map((row, index) => (
          <li key={index} className="receipt-item">
            <input
              type="checkbox"
              aria-label={`${row.name} übernehmen`}
              checked={row.checked}
              onChange={(event) => change(index, { checked: event.target.checked })}
            />
            <input
              aria-label={`Name für ${row.raw}`}
              value={row.name}
              onChange={(event) => change(index, { name: event.target.value })}
            />
            {row.raw.toLowerCase() !== row.name.toLowerCase() && (
              <p className="muted receipt-raw">Auf dem Zettel: {row.raw}</p>
            )}
            {!row.food && !row.checked && <p className="muted">Wohl kein Lebensmittel</p>}
            {row.checked && (
              <div className="receipt-fields">
                <label>
                  Menge
                  <input
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    value={row.amount}
                    onChange={(event) => change(index, { amount: event.target.value })}
                  />
                  {row.unit}
                </label>
                <label>
                  Hält
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={row.days}
                    onChange={(event) => change(index, { days: event.target.value, known: true })}
                  />
                  Tage
                </label>
                <button
                  type="button"
                  className="chip"
                  aria-label={`${row.name}: ${PLACE_LABELS[row.place]}, Ort wechseln`}
                  onClick={() =>
                    change(index, { place: row.place === 'fridge' ? 'pantry' : 'fridge' })
                  }
                >
                  {PLACE_LABELS[row.place]}
                </button>
                {!row.known && <span className="warn">Haltbarkeit bitte prüfen</span>}
              </div>
            )}
          </li>
        ))}
      </ul>
      <div className="sheet-foot">
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button type="button" className="button" disabled={chosen.length === 0} onClick={save}>
          {chosen.length === 0 ? 'Nichts ausgewählt' : `${chosen.length} Lebensmittel übernehmen`}
        </button>
      </div>
    </>
  );
}
