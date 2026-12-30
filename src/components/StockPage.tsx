import { useState } from 'react';
import type { IsoDate } from '../domain/dates';
import {
  searchStock,
  STORAGE_LABELS,
  storageOf,
  STORAGES,
  type FoodItem,
  type Storage,
} from '../domain/food';
import { FoodRow } from './FoodRow';
import { Icon } from './Icon';
import { Segments } from './Segments';

interface Props {
  stock: FoodItem[];
  today: IsoDate;
  onAdd: () => void;
  onEdit: (item: FoodItem) => void;
  onStep: (item: FoodItem, direction: 1 | -1) => void;
  onWaste: () => void;
  onStaples: () => void;
  onSettings: () => void;
}

const FILTERS = [
  { id: 'all', name: 'Alle' },
  ...STORAGES.map((id) => ({ id, name: STORAGE_LABELS[id] })),
] as const;

export function StockPage(props: Props) {
  const { stock, today, onAdd, onEdit, onStep } = props;
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Storage | 'all'>('all');
  const hits = searchStock(stock, query);
  const groups = STORAGES.filter((storage) => filter === 'all' || filter === storage)
    .map((storage) => ({ storage, items: hits.filter((item) => storageOf(item) === storage) }))
    .filter(({ items }) => items.length > 0);

  return (
    <div className="content">
      <div className="page-head">
        <h1>Vorrat</h1>
        <button type="button" className="chip with-icon" onClick={props.onWaste}>
          <Icon name="chart" />
          Statistik
        </button>
        <button
          type="button"
          className="icon-button phone-only"
          aria-label="Einstellungen"
          onClick={props.onSettings}
        >
          <Icon name="settings" />
        </button>
      </div>
      {stock.length === 0 ? (
        <>
          <p>Dein Vorrat ist noch leer. Trag ein, was in Kühlschrank und Vorratsschrank liegt.</p>
          <button type="button" className="button start" onClick={onAdd}>
            Lebensmittel eintragen
          </button>
        </>
      ) : (
        <>
          <input
            type="search"
            aria-label="Vorrat durchsuchen"
            placeholder="Lebensmittel suchen"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <button type="button" className="chip start" onClick={props.onStaples}>
            Grundvorrat: was immer da sein soll
          </button>
          <Segments label="Ort" options={FILTERS} value={filter} onChange={setFilter} />
          <div className="groups">
            {groups.map(({ storage, items }) => (
              <section key={storage}>
                <h2>{STORAGE_LABELS[storage]}</h2>
                <ul className="food-list">
                  {items.map((item) => (
                    <FoodRow
                      key={item.id}
                      item={item}
                      today={today}
                      onEdit={onEdit}
                      onStep={onStep}
                    />
                  ))}
                </ul>
              </section>
            ))}
          </div>
          {groups.length === 0 && <p role="status">Dazu ist nichts im Vorrat.</p>}
        </>
      )}
    </div>
  );
}
