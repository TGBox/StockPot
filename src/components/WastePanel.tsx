import { useState } from 'react';
import { addDays, type IsoDate } from '../domain/dates';
import type { FoodItem } from '../domain/food';
import { artFor } from '../domain/foodArt';
import { ENOUGH_FOOD, PERIODS, wasteStats, type WastedFood } from '../domain/waste';
import { FoodArt } from './FoodArt';
import { Segments } from './Segments';

interface Props {
  food: FoodItem[];
  today: IsoDate;
}

function describe({ wasted, total, opened }: WastedFood): string {
  const count = `${wasted} von ${total} weggeworfen`;
  return opened ? `${count}, davon ${opened} angebrochen` : count;
}

export function WastePanel({ food, today }: Props) {
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['id']>('30');
  const { used, wasted, foods } = wasteStats(food, addDays(today, 1 - Number(period)));
  const total = used + wasted;

  return (
    <>
      <Segments label="Zeitraum" options={PERIODS} value={period} onChange={setPeriod} />
      {total === 0 ? (
        <p>
          In dieser Zeit hast du noch nichts ausgetragen. Tipp bei einem Lebensmittel auf
          „Aufgebraucht“ oder „Weggeworfen“, dann erscheint es hier.
        </p>
      ) : (
        <section className="waste-total">
          <p>
            <b className="waste-share">{Math.round((wasted / total) * 100)} %</b> weggeworfen
          </p>
          <span className="bar">
            <i className="now" style={{ width: `${(wasted / total) * 100}%` }} />
          </span>
          <p className="muted">
            {wasted} weggeworfen, {used} aufgebraucht
          </p>
          {total < ENOUGH_FOOD && (
            <p className="muted">
              Das ist noch wenig. Nach ein paar Wochen sagt der Anteil mehr aus.
            </p>
          )}
        </section>
      )}
      {foods.length > 0 && (
        <section>
          <h3>Am häufigsten weggeworfen</h3>
          <ul>
            {foods.slice(0, 10).map((entry) => (
              <li key={entry.name} className="food-row">
                <FoodArt art={artFor(entry.name)} />
                <span className="food-open">
                  <b>{entry.name}</b>
                  <span className="bar">
                    <i
                      className="now"
                      style={{ width: `${(entry.wasted / entry.total) * 100}%` }}
                    />
                  </span>
                  <span className="muted">{describe(entry)}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {total > 0 && wasted === 0 && <p>Du hast nichts weggeworfen. Weiter so!</p>}
    </>
  );
}
