import { useState, type FormEvent } from 'react';
import { addDays, isIsoDate, type IsoDate } from '../domain/dates';
import {
  PLACE_LABELS,
  PLACES,
  UNITS,
  type FoodDraft,
  type FoodItem,
  type Outcome,
  type Unit,
} from '../domain/food';
import { Segments } from './Segments';

interface Props {
  item?: FoodItem;
  today: IsoDate;
  /** Returns false when the entry could not be stored. */
  onSave: (draft: FoodDraft) => boolean;
  onFinish: (outcome: Outcome) => void;
}

const PLACE_OPTIONS = PLACES.map((id) => ({ id, name: PLACE_LABELS[id] }));
const ESTIMATES = [
  { label: '3 Tage', days: 3 },
  { label: '1 Woche', days: 7 },
  { label: '1 Monat', days: 30 },
  { label: '1 Jahr', days: 365 },
];

export function FoodForm({ item, today, onSave, onFinish }: Props) {
  const [name, setName] = useState(item?.name ?? '');
  const [amount, setAmount] = useState(String(item?.amount ?? 1));
  const [unit, setUnit] = useState<Unit>(item?.unit ?? 'Stück');
  const [place, setPlace] = useState(item?.place ?? 'fridge');
  const [bestBefore, setBestBefore] = useState(item?.bestBefore ?? '');
  const [estimated, setEstimated] = useState(item?.estimated ?? false);
  const [error, setError] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = Number(amount);
    if (!name.trim()) return setError('Gib einen Namen ein.');
    if (!(parsed > 0)) return setError('Gib eine Menge über 0 ein.');
    if (!isIsoDate(bestBefore)) return setError('Gib an, wie lange das Lebensmittel haltbar ist.');
    if (!onSave({ name: name.trim(), amount: parsed, unit, place, bestBefore, estimated })) {
      setError(
        'Der Browser konnte nicht speichern. Gib Speicherplatz frei und versuch es noch einmal.',
      );
    }
  }

  return (
    <form className="food-form" onSubmit={submit} noValidate>
      {item && (
        <div className="wide actions">
          <button type="button" className="button secondary" onClick={() => onFinish('used')}>
            Aufgebraucht
          </button>
          <button type="button" className="button secondary" onClick={() => onFinish('wasted')}>
            Weggeworfen
          </button>
        </div>
      )}
      <label className="wide">
        Lebensmittel
        <input
          autoFocus={!item}
          autoComplete="off"
          placeholder="Zum Beispiel Butter"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label>
        Menge
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step="any"
          value={amount}
          onChange={(event) => setAmount(event.target.value)}
        />
      </label>
      <label>
        Einheit
        <select value={unit} onChange={(event) => setUnit(event.target.value as Unit)}>
          {UNITS.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
      </label>
      <label className="wide">
        Haltbar bis
        <input
          type="date"
          value={bestBefore}
          onChange={(event) => {
            setBestBefore(event.target.value);
            setEstimated(false);
          }}
        />
      </label>
      <div className="wide estimates" role="group" aria-label="Haltbarkeit schätzen">
        <span className="muted">Kein Datum? Schätzen:</span>
        {ESTIMATES.map(({ label, days }) => {
          const date = addDays(today, days);
          return (
            <button
              key={days}
              type="button"
              className="chip"
              aria-pressed={estimated && bestBefore === date}
              onClick={() => {
                setBestBefore(date);
                setEstimated(true);
              }}
            >
              {label}
            </button>
          );
        })}
      </div>
      {estimated && (
        <p className="wide estimate-note">
          Das Datum ist geschätzt.
          <button type="button" className="chip" onClick={() => setEstimated(false)}>
            Datum stimmt
          </button>
        </p>
      )}
      <div className="wide">
        <Segments label="Ort" options={PLACE_OPTIONS} value={place} onChange={setPlace} />
      </div>
      {error && (
        <p className="wide error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="button wide">
        Speichern
      </button>
    </form>
  );
}
