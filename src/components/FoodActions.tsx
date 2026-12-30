import type { IsoDate } from '../domain/dates';
import type { FoodItem, Outcome } from '../domain/food';
import { canFreeze } from '../domain/freezing';
import { canOpen } from '../domain/opening';

interface Props {
  item: FoodItem;
  today: IsoDate;
  onOpen?: () => void;
  onFreeze?: () => void;
  onThaw?: () => void;
  onFinish?: (outcome: Outcome) => void;
}

/** What can happen to food, each with one tap. */
export function FoodActions({ item, today, onOpen, onFreeze, onThaw, onFinish }: Props) {
  const steps = [
    canOpen(item) && { name: 'Geöffnet', onClick: onOpen },
    canFreeze(item, today) && { name: 'Einfrieren', onClick: onFreeze },
    item.frozen && { name: 'Auftauen', onClick: onThaw },
  ].filter((step) => !!step);
  return (
    <div className="stack">
      {steps.length > 0 && (
        <div className="actions">
          {steps.map(({ name, onClick }) => (
            <button key={name} type="button" className="button secondary" onClick={onClick}>
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="actions">
        <button type="button" className="button" onClick={() => onFinish?.('used')}>
          Aufgebraucht
        </button>
        <button type="button" className="button secondary" onClick={() => onFinish?.('wasted')}>
          Weggeworfen
        </button>
      </div>
    </div>
  );
}
