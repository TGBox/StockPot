import { describe, expect, it } from 'vitest';
import { reminderFor } from '../src/domain/reminder';
import type { FoodItem } from '../src/domain/food';

const TODAY = '2026-12-30';
const food = (name: string, bestBefore: string, part: Partial<FoodItem> = {}): FoodItem => ({
  id: name,
  name,
  amount: 1,
  unit: 'Packung',
  place: 'fridge',
  bestBefore,
  estimated: false,
  updatedAt: '2026-12-30T12:00:00.000Z',
  ...part,
});

describe('reminderFor', () => {
  it('names one food with amount and place', () => {
    expect(reminderFor([food('Milch', '2026-12-31')], TODAY, 2)).toEqual({
      title: 'Milch läuft morgen ab',
      body: '1 Packung im Kühlschrank',
    });
    expect(reminderFor([food('Milch', '2027-01-01')], TODAY, 2)?.title).toBe(
      'Milch läuft in 2 Tagen ab',
    );
    expect(reminderFor([food('Hack', TODAY, { frozen: { on: TODAY } })], TODAY, 2)?.body).toBe(
      '1 Packung im Gefrierfach',
    );
  });

  it('lists several, the most urgent first, and mentions what has expired', () => {
    const items = [
      food('Sahne', '2027-01-01'),
      food('Hackfleisch', TODAY),
      food('Joghurt', '2026-12-28'),
      food('Reis', '2027-08-01'),
      food('Käse', TODAY, { outcome: 'used' }),
    ];
    expect(reminderFor(items, TODAY, 2)).toEqual({
      title: '2 Lebensmittel laufen bald ab',
      body: 'Hackfleisch (heute), Sahne (2 Tage)\nSchon abgelaufen: Joghurt',
    });
  });

  it('shortens long lists', () => {
    const items = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((name) => food(name, TODAY));
    expect(reminderFor(items, TODAY, 1)?.body).toMatch(/E \(heute\) und 2 weitere$/);
  });

  it('stays silent when nothing expires soon or everything has expired already', () => {
    expect(reminderFor([food('Reis', '2027-01-02')], TODAY, 2)).toBeNull();
    expect(reminderFor([food('Joghurt', '2026-12-29')], TODAY, 2)).toBeNull();
  });
});
