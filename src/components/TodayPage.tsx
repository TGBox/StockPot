import { useState } from 'react';
import { daysBetween, type IsoDate } from '../domain/dates';
import {
  expiryLabel,
  formatAmount,
  PLACE_LABELS,
  shortDaysLabel,
  splitByUrgency,
  urgencyOf,
  type FoodItem,
  type Outcome,
} from '../domain/food';
import { artFor } from '../domain/foodArt';
import { FoodArt } from './FoodArt';
import { FoodRow } from './FoodRow';
import { Icon } from './Icon';

interface Props {
  stock: FoodItem[];
  today: IsoDate;
  onAdd: () => void;
  onEdit: (item: FoodItem) => void;
  onFinish: (item: FoodItem, outcome: Outcome) => void;
  onAppearance: () => void;
}

export function TodayPage({ stock, today, onAdd, onEdit, onFinish, onAppearance }: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { shelf, next } = splitByUrgency(stock, today);
  const selected = shelf.find((item) => item.id === selectedId) ?? shelf.at(0);

  return (
    <>
      <section className="wall">
        <div className="page-head">
          <h1>Das solltest du zuerst essen</h1>
          <button
            type="button"
            className="icon-button phone-only"
            aria-label="Aussehen ändern"
            onClick={onAppearance}
          >
            <Icon name="palette" />
          </button>
        </div>
        {selected ? (
          <>
            <ul className="shelf">
              {shelf.map((item) => {
                const days = daysBetween(today, item.bestBefore);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={item === selected}
                      aria-label={`${item.name}, ${expiryLabel(item, today)}`}
                      onClick={() => setSelectedId(item.id)}
                    >
                      <FoodArt art={artFor(item.name)} />
                      <span className={urgencyOf(days) === 'now' ? 'tag hot' : 'tag'}>
                        {shortDaysLabel(days)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="pick">
              <div>
                <h2>{selected.name}</h2>
                <p className="muted">
                  {formatAmount(selected)} im {PLACE_LABELS[selected.place]},{' '}
                  {expiryLabel(selected, today)}
                </p>
              </div>
              <div className="actions">
                <button type="button" className="button" onClick={() => onFinish(selected, 'used')}>
                  Aufgebraucht
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => onFinish(selected, 'wasted')}
                >
                  Weggeworfen
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="pick">
            <p>
              {stock.length
                ? 'In den nächsten zwei Wochen läuft nichts ab.'
                : 'Dein Vorrat ist noch leer. Trag ein, was in Kühlschrank und Vorratsschrank liegt.'}
            </p>
            <button type="button" className="button" onClick={onAdd}>
              Lebensmittel eintragen
            </button>
          </div>
        )}
      </section>
      {next.length > 0 && (
        <section className="content">
          <h2>Danach an der Reihe</h2>
          <ul className="food-list columns">
            {next.map((item) => (
              <FoodRow key={item.id} item={item} today={today} onEdit={onEdit} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
