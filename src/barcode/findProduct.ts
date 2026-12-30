import { addDays, type IsoDate } from '../domain/dates';
import { UNITS, type FoodDraft, type FoodItem, type Unit } from '../domain/food';
import { freezeFood, storeIn } from '../domain/freezing';
import { shelfLifeOf } from '../domain/shelfLife';

export interface Product {
  barcode: string;
  /** Where the details come from; without any, only the barcode is known. */
  source: 'stock' | 'database' | 'unknown' | 'offline';
  draft?: FoodDraft;
}

const API = 'https://world.openfoodfacts.org/api/v3/product/';
const FIELDS =
  'product_name,product_name_de,generic_name_de,brands,quantity,product_quantity,product_quantity_unit';
const TIMEOUT_MS = 8_000;

/** Checks length and check digit of the codes on food packages. */
export function isBarcode(code: string): boolean {
  if (!/^(\d{8}|\d{12,13})$/.test(code)) return false;
  const sum = [...code]
    .reverse()
    .reduce((total, digit, index) => total + Number(digit) * (index % 2 ? 3 : 1), 0);
  return sum % 10 === 0;
}

type Quantity = Pick<FoodDraft, 'amount' | 'unit'>;

/** "1000 ml" as 1 l. Anything unclear, such as "6 x 330 ml", counts as one package. */
export function toQuantity(amount: unknown, unit: unknown, label: unknown): Quantity {
  const size = Number(amount);
  const isMultipack = typeof label === 'string' && /\d\s*[x×*]\s*\d/i.test(label);
  if (!(size > 0) || isMultipack) return { amount: 1, unit: 'Packung' };
  if (size >= 1000 && unit === 'g') return { amount: size / 1000, unit: 'kg' };
  if (size >= 1000 && unit === 'ml') return { amount: size / 1000, unit: 'l' };
  const known = UNITS.find((option) => option === unit && ['g', 'ml'].includes(option));
  return known ? { amount: size, unit: known } : { amount: 1, unit: 'Packung' };
}

function toDraft(name: string, quantity: Quantity, today: IsoDate, hint = ''): FoodDraft {
  const own = shelfLifeOf(name);
  const { days, place } = own.known ? own : shelfLifeOf(`${name} ${hint}`);
  const draft = { name, ...quantity, bestBefore: addDays(today, days), estimated: true };
  return storeIn(draft, place, today);
}

/** What the same barcode was saved as last time, with the name and place chosen back then. */
function findOwn(barcode: string, food: FoodItem[], today: IsoDate): FoodDraft | undefined {
  const last = food
    .filter((item) => item.scan?.barcode === barcode && !item.deleted)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .at(0);
  if (!last?.scan) return undefined;
  const { amount, unit }: { amount: number; unit: Unit } = last.scan;
  const place = last.frozen?.before?.place ?? last.opened?.sealed.place ?? last.place;
  const draft = { ...toDraft(last.name, { amount, unit }, today), place };
  const wasBoughtFrozen = last.frozen && !last.frozen.before;
  return wasBoughtFrozen && !draft.frozen
    ? storeIn(freezeFood(draft, today), 'freezer', today)
    : draft;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');

/** Looks a product up in the own stock first, then in the public database Open Food Facts. */
export async function findProduct(
  barcode: string,
  food: FoodItem[],
  today: IsoDate,
  signal: AbortSignal,
): Promise<Product> {
  const own = findOwn(barcode, food, today);
  if (own) return { barcode, source: 'stock', draft: own };
  try {
    const response = await fetch(`${API}${barcode}?fields=${FIELDS}`, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    });
    if (response.status === 404) return { barcode, source: 'unknown' };
    if (!response.ok) return { barcode, source: 'offline' };
    const { product } = (await response.json()) as { product?: Record<string, unknown> };
    const name =
      text(product?.product_name_de) || text(product?.product_name) || text(product?.brands);
    if (!product || !name) return { barcode, source: 'unknown' };
    const quantity = toQuantity(
      product.product_quantity,
      product.product_quantity_unit,
      product.quantity,
    );
    return {
      barcode,
      source: 'database',
      draft: toDraft(name, quantity, today, text(product.generic_name_de)),
    };
  } catch {
    signal.throwIfAborted();
    return { barcode, source: 'offline' };
  }
}
