import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, isIsoDate, toIsoDate } from '../src/domain/dates';
import {
  expiryLabel,
  formatAmount,
  inStock,
  splitByUrgency,
  stepAmount,
  type FoodItem,
} from '../src/domain/food';
import { artFor } from '../src/domain/foodArt';

const TODAY = '2026-12-30';
const food = (name: string, days: number, more: Partial<FoodItem> = {}): FoodItem => ({
  id: name,
  name,
  amount: 1,
  unit: 'Stück',
  place: 'fridge',
  bestBefore: addDays(TODAY, days),
  estimated: false,
  updatedAt: '2026-12-30T12:00:00.000Z',
  ...more,
});

describe('dates', () => {
  it('counts calendar days across a year change and a clock change', () => {
    expect(daysBetween('2026-12-30', '2027-01-02')).toBe(3);
    expect(daysBetween('2027-03-27', '2027-03-29')).toBe(2);
    expect(daysBetween('2027-01-02', '2026-12-30')).toBe(-3);
  });
  it('uses the local day, also shortly after midnight', () => {
    expect(toIsoDate(new Date(2027, 0, 1, 0, 5))).toBe('2027-01-01');
  });
  it('rejects impossible dates', () => {
    expect(isIsoDate('2027-02-28')).toBe(true);
    expect(isIsoDate('2027-02-30')).toBe(false);
    expect(isIsoDate('')).toBe(false);
  });
});

describe('food', () => {
  it.each([
    [-3, 'seit 3 Tagen abgelaufen'],
    [-1, 'gestern abgelaufen'],
    [0, 'läuft heute ab'],
    [1, 'noch 1 Tag'],
    [5, 'noch 5 Tage'],
    [365, 'bis Dezember 2027'],
  ])('describes %i days left', (days, label) => {
    expect(expiryLabel(food('Milch', days), TODAY)).toBe(label);
  });
  it('marks estimated dates', () => {
    expect(expiryLabel(food('Salat', 2, { estimated: true }), TODAY)).toBe(
      'noch 2 Tage, geschätzt',
    );
  });
  it('formats amounts in German', () => {
    expect(formatAmount({ amount: 1.5, unit: 'l' })).toBe('1,5 l');
    expect(formatAmount({ amount: 2, unit: 'Dose' })).toBe('2 Dosen');
    expect(formatAmount({ amount: 1, unit: 'Dose' })).toBe('1 Dose');
  });
  it('steps by a useful size and never below zero', () => {
    expect(stepAmount({ amount: 200, unit: 'g' }, -1)).toBe(150);
    expect(stepAmount({ amount: 1, unit: 'l' }, -1)).toBe(0.5);
    expect(stepAmount({ amount: 20, unit: 'g' }, -1)).toBe(0);
  });
  it('sorts by date and hides finished food', () => {
    const items = [food('B', 5), food('A', 5), food('C', 1), food('D', 0, { outcome: 'used' })];
    expect(inStock(items).map(({ name }) => name)).toEqual(['C', 'A', 'B']);
  });
  it('puts at most four urgent items on the shelf and lists the rest after it', () => {
    const stock = inStock([1, 2, 3, 4, 5, 90].map((days) => food(`F${days}`, days)));
    const { shelf, next } = splitByUrgency(stock, TODAY);
    expect(shelf.map(({ name }) => name)).toEqual(['F1', 'F2', 'F3', 'F4']);
    expect(next.map(({ name }) => name)).toEqual(['F5', 'F90']);
  });
  it.each([
    ['Frische Vollmilch', 'milk'],
    ['Kokosmilch', 'can'],
    ['Olivenöl', 'jar'],
    ['Eier', 'eggs'],
    ['Reibekäse', 'cheese'],
    ['Etwas Unbekanntes', 'jar'],
  ])('draws %s as %s', (name, art) => {
    expect(artFor(name)).toBe(art);
  });
});
