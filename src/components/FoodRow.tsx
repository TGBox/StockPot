import { daysBetween, type IsoDate } from '../domain/dates';
import {
  expiryLabel,
  formatAmount,
  freshnessPercent,
  urgencyOf,
  type FoodItem,
} from '../domain/food';
import { artFor } from '../domain/foodArt';
import { FoodArt } from './FoodArt';
import { Icon } from './Icon';

interface Props {
  item: FoodItem;
  today: IsoDate;
  onEdit: (item: FoodItem) => void;
  /** Without it the row shows no plus and minus buttons. */
  onStep?: (item: FoodItem, direction: 1 | -1) => void;
}

export function FoodRow({ item, today, onEdit, onStep }: Props) {
  const days = daysBetween(today, item.bestBefore);
  return (
    <li className="food-row">
      <FoodArt art={artFor(item.name)} />
      <button type="button" className="food-open" onClick={() => onEdit(item)}>
        <b>{item.name}</b>
        <span className="bar">
          <i className={urgencyOf(days)} style={{ width: `${freshnessPercent(days)}%` }} />
        </span>
        <span className="muted">{expiryLabel(item, today)}</span>
      </button>
      {onStep ? (
        <span className="stepper">
          <button
            type="button"
            className="icon-button"
            aria-label={`Weniger ${item.name}`}
            onClick={() => onStep(item, -1)}
          >
            <Icon name="minus" />
          </button>
          <span className="amount">{formatAmount(item)}</span>
          <button
            type="button"
            className="icon-button"
            aria-label={`Mehr ${item.name}`}
            onClick={() => onStep(item, 1)}
          >
            <Icon name="plus" />
          </button>
        </span>
      ) : (
        <span className="amount">{formatAmount(item)}</span>
      )}
    </li>
  );
}
