import { daysBetween, type IsoDate } from './dates';
import {
  formatAmount,
  inStock,
  shortDaysLabel,
  STORAGE_LABELS,
  storageOf,
  type FoodItem,
} from './food';

export interface Message {
  title: string;
  body: string;
}

export const LEAD_DAYS = [1, 2, 3, 5, 7] as const;
export const DEFAULT_LEAD_DAYS = 2;
const NAMES_SHOWN = 5;

function listNames(names: string[]): string {
  const rest = names.length - NAMES_SHOWN;
  const shown = names.slice(0, NAMES_SHOWN).join(', ');
  return rest > 0 ? `${shown} und ${rest} weitere` : shown;
}

/** What to say about food that expires within `leadDays`; `null` when there is nothing to say. */
export function reminderFor(food: FoodItem[], today: IsoDate, leadDays: number): Message | null {
  const stock = inStock(food).map((item) => ({
    item,
    days: daysBetween(today, item.bestBefore),
  }));
  const due = stock.filter(({ days }) => days >= 0 && days <= leadDays);
  // Expired food alone sends nothing, or it would repeat every day until it is cleared.
  if (!due.length) return null;

  const expired = stock.filter(({ days }) => days < 0).map(({ item }) => item.name);
  const lines = expired.length ? [`Schon abgelaufen: ${listNames(expired)}`] : [];
  if (due.length === 1) {
    const [{ item, days }] = due;
    const when = days > 1 ? `in ${days} Tagen` : shortDaysLabel(days);
    return {
      title: `${item.name} läuft ${when} ab`,
      body: [
        `${formatAmount(item)} im ${STORAGE_LABELS[storageOf(item)]}${item.opened ? ', geöffnet' : ''}`,
        ...lines,
      ].join('\n'),
    };
  }
  return {
    title: `${due.length} Lebensmittel laufen bald ab`,
    body: [
      listNames(due.map(({ item, days }) => `${item.name} (${shortDaysLabel(days)})`)),
      ...lines,
    ].join('\n'),
  };
}
