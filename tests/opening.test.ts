import { describe, expect, it } from 'vitest';
import { addDays } from '../src/domain/dates';
import { expiryLabel, type FoodDraft } from '../src/domain/food';
import { canOpen, openedLifeOf, openedText, openFood, openOne } from '../src/domain/opening';
import { reminderFor } from '../src/domain/reminder';

const TODAY = '2026-12-30';
const food = (name: string, days: number, part: Partial<FoodDraft> = {}): FoodDraft => ({
  name,
  amount: 1,
  unit: 'Packung',
  place: 'fridge',
  bestBefore: addDays(TODAY, days),
  estimated: false,
  ...part,
});

describe('opening food', () => {
  it('shortens the date, moves it to the fridge and remembers what applied before', () => {
    const milk = food('H-Milch', 60, { place: 'pantry' });
    const opened = openFood(milk, TODAY);
    expect(opened).toMatchObject({
      bestBefore: '2027-01-03',
      estimated: true,
      place: 'fridge',
      opened: {
        on: TODAY,
        sealed: { bestBefore: milk.bestBefore, estimated: false, place: 'pantry' },
      },
    });
    expect(expiryLabel(opened, TODAY)).toBe('noch 4 Tage, geschätzt, geöffnet');
    expect(openedText(milk, opened, TODAY)).toBe(
      'H-Milch geöffnet, noch 4 Tage. Gehört jetzt in den Kühlschrank',
    );
  });

  it('never makes food last longer', () => {
    const milk = food('Milch', 1);
    expect(openFood(milk, TODAY)).toMatchObject({ bestBefore: milk.bestBefore, estimated: false });
    const rice = food('Reis', 300, { place: 'pantry' });
    expect(openFood(rice, TODAY)).toMatchObject({ bestBefore: rice.bestBefore, place: 'pantry' });
  });

  it('starts from the date on the package when the day of opening is corrected', () => {
    const opened = openFood(food('Milch', 10), TODAY);
    const earlier = openFood(opened, '2026-12-28');
    expect(earlier.bestBefore).toBe('2026-12-31');
    expect(earlier.opened?.sealed).toEqual(opened.opened?.sealed);
  });

  it('takes one package out of several but opens weighed food as a whole', () => {
    const { opened, rest } = openOne(food('Joghurt', 14, { amount: 4, unit: 'Becher' }), TODAY);
    expect([opened.amount, opened.bestBefore]).toEqual([1, '2027-01-02']);
    expect([rest?.amount, rest?.bestBefore, rest?.opened]).toEqual([3, '2027-01-13', undefined]);
    expect(openOne(food('Milch', 7, { amount: 2, unit: 'l' }), TODAY).rest).toBeUndefined();
  });

  it.each([
    ['Frische Vollmilch', 3],
    ['Hummus Natur', 3],
    ['Kokosmilch', 3],
    ['Buttermilch', 3],
    ['Erdnussbutter', null],
    ['Olivenöl', null],
    ['Zuckermais', 3],
    ['Schweinefilet', 1],
    ['Spaghetti', null],
    ['Orangensaft', 7],
  ])('knows how long %s keeps', (name, days) => {
    expect(openedLifeOf(food(name, 100))).toMatchObject({ days, known: true });
  });

  it('is only offered where there is something to open', () => {
    expect(canOpen(food('Eier', 10, { unit: 'Stück' }))).toBe(false);
    expect(canOpen(food('Bananen', 4, { unit: 'Stück' }))).toBe(false);
    expect(canOpen(food('Pfirsiche', 400, { unit: 'Dose' }))).toBe(true);
    expect(canOpen(food('Milch', 7, { unit: 'Stück' }))).toBe(true);
    expect(canOpen(openFood(food('Milch', 7), TODAY))).toBe(false);
  });

  it('is what the reminders go by', () => {
    const hummus = { ...food('Hummus', 14), id: '1', updatedAt: '2026-12-30T12:00:00.000Z' };
    const inTwoDays = addDays(TODAY, 2);
    expect(reminderFor([hummus], inTwoDays, 2)).toBeNull();
    expect(reminderFor([openFood(hummus, TODAY)], inTwoDays, 2)).toEqual({
      title: 'Hummus läuft morgen ab',
      body: '1 Packung im Kühlschrank, geöffnet',
    });
  });
});
