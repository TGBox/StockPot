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
import { canOpen, openFood } from '../domain/opening';
import { Segments } from './Segments';

interface Props {
  item?: FoodItem;
  /** What to start a new entry with. */
  draft?: FoodDraft;
  /** Shown above a new entry. */
  intro?: string;
  today: IsoDate;
  /** Returns false when the entry could not be stored. */
  onSave: (draft: FoodDraft) => boolean;
  /** Only needed for an existing entry. */
  onFinish?: (outcome: Outcome) => void;
  onOpen?: () => void;
}

const PLACE_OPTIONS = PLACES.map((id) => ({ id, name: PLACE_LABELS[id] }));
const ESTIMATES = [
  { label: '3 Tage', days: 3 },
  { label: '1 Woche', days: 7 },
  { label: '1 Monat', days: 30 },
  { label: '1 Jahr', days: 365 },
];

export function FoodForm({ item, draft, intro, today, onSave, onFinish, onOpen }: Props) {
  const start = item ?? draft;
  const [name, setName] = useState(start?.name ?? '');
  const [amount, setAmount] = useState(String(start?.amount ?? 1));
  const [unit, setUnit] = useState<Unit>(start?.unit ?? 'Stück');
  const [place, setPlace] = useState(start?.place ?? 'fridge');
  const [bestBefore, setBestBefore] = useState(start?.bestBefore ?? '');
  const [estimated, setEstimated] = useState(start?.estimated ?? false);
  const [opened, setOpened] = useState(item?.opened);
  const [openedOn, setOpenedOn] = useState(item?.opened?.on ?? '');
  const [error, setError] = useState('');

  /** The day of opening decides how long the food keeps. */
  function changeOpenedOn(value: string) {
    setOpenedOn(value);
    if (!opened || !isIsoDate(value) || value > today) return;
    const redated = openFood(
      { name, amount: 1, unit, place, bestBefore, estimated, opened },
      value,
    );
    setOpened(redated.opened);
    setBestBefore(redated.bestBefore);
    setEstimated(redated.estimated);
  }

  function close() {
    if (!opened) return;
    setBestBefore(opened.sealed.bestBefore);
    setEstimated(opened.sealed.estimated);
    setPlace(opened.sealed.place);
    setOpened(undefined);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const parsed = Number(amount);
    if (!name.trim()) return setError('Gib einen Namen ein.');
    if (!(parsed > 0)) return setError('Gib eine Menge über 0 ein.');
    if (!isIsoDate(bestBefore)) return setError('Gib an, wie lange das Lebensmittel haltbar ist.');
    if (opened && (!isIsoDate(openedOn) || openedOn > today)) {
      return setError(
        'Gib an, wann du das Lebensmittel geöffnet hast. Der Tag darf nicht in der Zukunft liegen.',
      );
    }
    const saved = { name: name.trim(), amount: parsed, unit, place, bestBefore, estimated, opened };
    if (!onSave(saved)) {
      setError(
        'Der Browser konnte nicht speichern. Gib Speicherplatz frei und versuch es noch einmal.',
      );
    }
  }

  return (
    <form className="food-form" onSubmit={submit} noValidate>
      {intro && <p className="wide">{intro}</p>}
      {item && (
        <div className="wide actions">
          {canOpen(item) && (
            <button type="button" className="button wide-action" onClick={onOpen}>
              Geöffnet
            </button>
          )}
          <button type="button" className="button secondary" onClick={() => onFinish?.('used')}>
            Aufgebraucht
          </button>
          <button type="button" className="button secondary" onClick={() => onFinish?.('wasted')}>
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
      {opened && (
        <>
          <label>
            Geöffnet am
            <input
              type="date"
              max={today}
              value={openedOn}
              onChange={(event) => changeOpenedOn(event.target.value)}
            />
          </label>
          <button type="button" className="chip end" onClick={close}>
            Doch nicht geöffnet
          </button>
        </>
      )}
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
