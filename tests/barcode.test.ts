import { afterEach, describe, expect, it, vi } from 'vitest';
import { findProduct, isBarcode, toQuantity } from '../src/barcode/findProduct';
import type { FoodItem } from '../src/domain/food';

const TODAY = '2026-12-30';
const CODE = '4000000000006';
const signal = () => new AbortController().signal;
const answer = (status: number, body: object = {}) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status }))),
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

it.each([
  ['4006381333931', true],
  ['4006381333932', false],
  ['96385074', true],
  ['036000291452', true],
  ['12345', false],
  ['', false],
])('checks the number %s', (code, valid) => {
  expect(isBarcode(code)).toBe(valid);
});

it.each([
  ['1000', 'ml', '1 l', { amount: 1, unit: 'l' }],
  [500, 'g', '500 g', { amount: 500, unit: 'g' }],
  [1980, 'ml', '6 x 330 ml', { amount: 1, unit: 'Packung' }],
  [undefined, undefined, undefined, { amount: 1, unit: 'Packung' }],
])('turns %s %s (%s) into an amount', (amount, unit, label, expected) => {
  expect(toQuantity(amount, unit, label)).toEqual(expected);
});

describe('findProduct', () => {
  it('takes name, amount and a guessed date from the database', async () => {
    answer(200, {
      product: {
        product_name: 'Oat drink',
        product_name_de: 'Haferdrink',
        product_quantity: '1000',
        product_quantity_unit: 'ml',
        quantity: '1 l',
      },
    });
    expect(await findProduct(CODE, [], TODAY, signal())).toEqual({
      barcode: CODE,
      source: 'database',
      draft: {
        name: 'Haferdrink',
        amount: 1,
        unit: 'l',
        place: 'pantry',
        bestBefore: '2027-02-28',
        estimated: true,
      },
    });
  });

  it('prefers the name that was given to the barcode before', async () => {
    answer(500);
    const known: FoodItem = {
      id: '1',
      name: 'Lieblingsjoghurt',
      amount: 50,
      unit: 'g',
      place: 'fridge',
      bestBefore: '2026-12-01',
      estimated: false,
      updatedAt: '2026-12-01T12:00:00.000Z',
      outcome: 'used',
      scan: { barcode: CODE, amount: 500, unit: 'g' },
    };
    const product = await findProduct(CODE, [known], TODAY, signal());
    expect(product).toMatchObject({
      source: 'stock',
      draft: { name: 'Lieblingsjoghurt', amount: 500, bestBefore: '2027-01-13' },
    });
    expect(product.draft).not.toHaveProperty('outcome');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('tells an unknown product from a missing connection', async () => {
    answer(404);
    expect(await findProduct(CODE, [], TODAY, signal())).toEqual({
      barcode: CODE,
      source: 'unknown',
    });
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    expect((await findProduct(CODE, [], TODAY, signal())).source).toBe('offline');
  });
});
