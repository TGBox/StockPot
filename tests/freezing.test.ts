import { describe, expect, it } from 'vitest';
import { addDays } from '../src/domain/dates';
import { storageOf, type FoodDraft } from '../src/domain/food';
import { canFreeze, freezeFood, storeIn, thawFood, thawOne } from '../src/domain/freezing';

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

describe('freezing', () => {
  it('makes food last longer and keeps a place that older versions know', () => {
    const frozen = freezeFood(food('Toastbrot', 3, { place: 'pantry' }), TODAY);
    expect(frozen).toMatchObject({
      place: 'pantry',
      bestBefore: addDays(TODAY, 60),
      estimated: true,
    });
    expect(storageOf(frozen)).toBe('freezer');
  });

  it('never makes food last shorter', () => {
    expect(freezeFood(food('Erbsen', 400), TODAY)).toMatchObject({
      bestBefore: addDays(TODAY, 400),
      estimated: false,
    });
  });

  it('takes it back on the same day, with what was opened', () => {
    const sealed = { bestBefore: '2027-02-01', estimated: false, place: 'fridge' } as const;
    const cream = food('Sahne', 2, { opened: { on: TODAY, sealed } });
    const frozen = freezeFood(cream, TODAY);
    expect(frozen.opened).toBeUndefined();
    expect(thawFood(frozen, TODAY)).toEqual(cream);
  });

  it('leaves little time after thawing, and no more than there was before', () => {
    const later = '2027-02-10';
    const thawed = (item: FoodDraft) => thawFood(freezeFood(item, TODAY), later).bestBefore;
    expect(thawed(food('Hackfleisch', 2))).toBe('2027-02-11');
    expect(thawed(food('Butter', 60))).toBe('2027-02-24');
    expect(thawed(food('Butter', 5))).toBe('2027-02-15');
    expect(thawed(food('Butter', 0))).toBe('2027-02-11');
    const bought = storeIn(food('TK Lachs', 90), 'freezer', TODAY);
    expect(thawFood(bought, TODAY)).toMatchObject({ bestBefore: '2026-12-31', thawed: true });
  });

  it('thaws one portion and leaves the others frozen', () => {
    const chili = food('Chili', 3, { amount: 4, unit: 'Stück', leftover: true });
    const { thawed, rest } = thawOne(freezeFood(chili, TODAY), '2027-01-10');
    expect(thawed).toMatchObject({ amount: 1, frozen: undefined, thawed: true });
    expect(rest).toMatchObject({ amount: 3, frozen: { on: TODAY } });
  });

  it.each([
    [food('Schweinefleisch', 2), true],
    [food('Pilze', 2), true],
    [food('Milch', 0), true],
    [food('Milch', -1), false],
    [food('Milch', 2, { thawed: true }), false],
    [food('Kopfsalat', 2), false],
    [food('Rotwein', 2), false],
    [food('Thunfisch', 2, { unit: 'Dose', place: 'pantry' }), false],
    [food('Nudeln', 300, { place: 'pantry' }), false],
    [food('Brot', 2, { place: 'pantry' }), true],
    [food('Nudelsalat', 2, { leftover: true }), true],
  ])('offers freezing only where it helps: %o', (item, expected) => {
    expect(canFreeze(item, TODAY)).toBe(expected);
  });
});
