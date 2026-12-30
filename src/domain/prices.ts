import type { FoodDraft, Price, Unit } from './food';

/** The price of one unit; undefined when it was not entered or makes no sense. */
export function priceOf(total: number, amount: number, unit: Unit): Price | undefined {
  const each = total / amount;
  return total > 0 && Number.isFinite(each) ? { each, unit } : undefined;
}

/** What the food in this entry cost, as far as it is known. */
export function valueOf({
  amount,
  unit,
  price,
}: Pick<FoodDraft, 'amount' | 'unit' | 'price'>): number | undefined {
  return price?.unit === unit ? price.each * amount : undefined;
}

export const formatMoney = (value: number) =>
  value.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
