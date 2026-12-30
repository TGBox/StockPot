import { daysBetween, formatDate, type IsoDate } from './dates';

export const PLACES = ['fridge', 'pantry'] as const;
export type Place = (typeof PLACES)[number];
export const PLACE_LABELS: Record<Place, string> = {
  fridge: 'Kühlschrank',
  pantry: 'Vorratsschrank',
};

export const UNITS = [
  'Stück',
  'Packung',
  'Becher',
  'Dose',
  'Flasche',
  'Glas',
  'g',
  'kg',
  'ml',
  'l',
] as const;
export type Unit = (typeof UNITS)[number];

export type Outcome = 'used' | 'wasted';

/** Set while a package is open. Older versions of the app keep it without knowing it. */
export interface Opened {
  on: IsoDate;
  /** What applied before, for the case that the food was not opened after all. */
  sealed: Pick<FoodDraft, 'bestBefore' | 'estimated' | 'place'>;
}

/** What a barcode stood for when the food was added, to recognise the product next time. */
export interface Scan {
  barcode: string;
  amount: number;
  unit: Unit;
}

export interface FoodDraft {
  name: string;
  amount: number;
  unit: Unit;
  place: Place;
  bestBefore: IsoDate;
  /** True while the date is a guess and not read from the package. */
  estimated: boolean;
  /** `bestBefore` already takes this into account, so nothing else has to look here. */
  opened?: Opened;
  scan?: Scan;
}

export interface FoodItem extends FoodDraft {
  id: string;
  /** ISO timestamp of the last change; a later sync can compare devices with it. */
  updatedAt: string;
  /** Set once the food is gone. The entry stays, so the change can reach other devices. */
  outcome?: Outcome;
  /** Set when adding the food was undone. */
  deleted?: true;
}

/** Food within this many days belongs on the "eat first" shelf. */
const SHELF_DAYS = 14;
const SHELF_SIZE = 4;

export type Urgency = 'now' | 'soon' | 'fresh';

export function urgencyOf(daysLeft: number): Urgency {
  if (daysLeft <= 1) return 'now';
  return daysLeft <= 4 ? 'soon' : 'fresh';
}

/** Share of the freshness bar to fill, from a visible minimum up to 100. */
export function freshnessPercent(daysLeft: number): number {
  return Math.round(Math.min(100, Math.max(6, (daysLeft / SHELF_DAYS) * 100)));
}

export function shortDaysLabel(daysLeft: number): string {
  if (daysLeft < 0) return 'vorbei';
  if (daysLeft === 0) return 'heute';
  return daysLeft === 1 ? 'morgen' : `${daysLeft} Tage`;
}

export function expiryLabel(item: FoodDraft, today: IsoDate): string {
  const days = daysBetween(today, item.bestBefore);
  let label: string;
  if (days < -1) label = `seit ${-days} Tagen abgelaufen`;
  else if (days === -1) label = 'gestern abgelaufen';
  else if (days === 0) label = 'läuft heute ab';
  else if (days === 1) label = 'noch 1 Tag';
  else if (days < 60) label = `noch ${days} Tage`;
  else label = `bis ${formatDate(item.bestBefore, { month: 'long', year: 'numeric' })}`;
  if (item.estimated) label += ', geschätzt';
  return item.opened ? `${label}, geöffnet` : label;
}

const PLURALS: Partial<Record<Unit, string>> = {
  Dose: 'Dosen',
  Packung: 'Packungen',
  Flasche: 'Flaschen',
  Glas: 'Gläser',
};

export function formatAmount({ amount, unit }: Pick<FoodDraft, 'amount' | 'unit'>): string {
  const number = amount.toLocaleString('de-DE', { maximumFractionDigits: 2 });
  return `${number} ${amount > 1 ? (PLURALS[unit] ?? unit) : unit}`;
}

function stepOf(unit: Unit): number {
  if (unit === 'g' || unit === 'ml') return 50;
  return unit === 'kg' || unit === 'l' ? 0.5 : 1;
}

/** Amount after one tap on plus or minus; 0 means nothing is left. */
export function stepAmount(
  { amount, unit }: Pick<FoodDraft, 'amount' | 'unit'>,
  direction: 1 | -1,
) {
  return Math.max(0, Math.round((amount + direction * stepOf(unit)) * 100) / 100);
}

export function inStock(items: FoodItem[]): FoodItem[] {
  return items
    .filter((item) => !item.outcome && !item.deleted)
    .sort((a, b) => a.bestBefore.localeCompare(b.bestBefore) || a.name.localeCompare(b.name, 'de'));
}

/** Splits sorted stock into the shelf to eat first and what follows. */
export function splitByUrgency(stock: FoodItem[], today: IsoDate) {
  const shelf = stock
    .filter((item) => daysBetween(today, item.bestBefore) <= SHELF_DAYS)
    .slice(0, SHELF_SIZE);
  return { shelf, next: stock.slice(shelf.length, shelf.length + SHELF_SIZE) };
}

export function searchStock(stock: FoodItem[], query: string): FoodItem[] {
  const needle = query.trim().toLocaleLowerCase('de');
  return stock.filter((item) => item.name.toLocaleLowerCase('de').includes(needle));
}
