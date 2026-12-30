import { describe, expect, it } from 'vitest';
import { joinWords, parseReceipt } from '../src/domain/receipt';
import { shelfLifeOf } from '../src/domain/shelfLife';

const short = (text: string) =>
  parseReceipt(text).map(({ name, amount, unit, food }) =>
    [name, amount, unit, ...(food ? [] : ['no food'])].join(' | '),
  );

describe('parseReceipt', () => {
  it('reads a receipt with quantities below the item', () => {
    expect(
      short(`REWE
Beispielstraße 12
12345 Musterstadt
UID Nr.: DE812706034
EUR
BIO MILCH 3,8% 2,38 B
2 Stk x 1,19
H-MILCH 1,5% 0,95 B
BANANE CHIQUITA 1,28 B
0,644 kg x 1,99 EUR/kg
GEM. HACK 500G 4,99 B
KÜCHENROLLE 2,49 A
PFAND 0,25 EURO 0,25 A *
SUMME EUR 24,09
Geg. EC-Cash EUR 24,09`),
    ).toEqual([
      'Bio Milch 3,8% | 2 | Stück',
      'H-Milch 1,5% | 1 | Stück',
      'Banane Chiquita | 0.644 | kg',
      'Gemischtes Hack 500 g | 1 | Stück',
      'Küchenrolle | 1 | Stück | no food',
    ]);
  });

  it('reads counts on the same line and skips discounts', () => {
    expect(
      short(`LIDL
12345 Musterstadt
Joghurt mild 3,5% 0,55 x 4 2,20 A
Butter 1,99 A
Preisvorteil -0,40
Rabatt Butter -0,20
Kartoffeln fk. 2kg 2,49 A
zu zahlen 21,06
Karte 21,06`),
    ).toEqual([
      'Joghurt mild 3,5% | 4 | Stück',
      'Butter | 1 | Stück',
      'Kartoffeln fk. 2 kg | 1 | Stück',
    ]);
  });

  it('reads a receipt with quantities above the item, even without prices', () => {
    const text = (prices: boolean) => `EDEKA Mustermann
Tel. 01234/56789
2 x 1,29
G&G SAHNE 200G${prices ? ' 2,58 A' : ''}
BIO SALATGURKE${prices ? ' 0,89 A' : ''}
0,412 kg x 2,99 EUR/kg
ÄPFEL ELSTAR${prices ? ' 1,23 A' : ''}
Posten: 3`;
    const expected = [
      'G&G Sahne 200 g | 2 | Stück',
      'Bio Salatgurke | 1 | Stück',
      'Äpfel Elstar | 0.412 | kg',
    ];
    expect(short(text(true))).toEqual(expected);
    expect(short(text(false))).toEqual(expected);
  });

  it('lets prices decide which item a quantity belongs to', () => {
    expect(short('2 x 1,29\nSahne 2,58 A\nBrot 2,95 A')).toEqual([
      'Sahne | 2 | Stück',
      'Brot | 1 | Stück',
    ]);
  });

  it('copes with specks and a misread zero', () => {
    expect(
      short('8 H-MILCH\n_ SKYR NATUR\n8 BANANE „1,28 B\n9,644 kg x 1,99 EUR/kg\n| 4 >'),
    ).toEqual(['H-Milch | 1 | Stück', 'Skyr Natur | 1 | Stück', 'Banane | 0.644 | kg']);
  });

  it('leaves out short words that were hardly readable', () => {
    const words = [
      ['8', 24],
      ['SCHINKEN', 93],
      ['GEKOCHT', 8],
      ['1KG', 38],
      ['Fr', 25],
      ['2,49', 95],
      ['BO', 41],
    ] as const;
    expect(joinWords(words.map(([text, confidence]) => ({ text, confidence })))).toBe(
      'SCHINKEN GEKOCHT 1KG 2,49',
    );
  });

  it('keeps items that start with the name of the store', () => {
    expect(short('REWE\n12345 Musterstadt\nMILCH\nBUTTER\nREWE BIO JOGHURT\nSUMME')).toHaveLength(
      3,
    );
  });

  it('finds nothing in text that is no receipt', () => {
    expect(parseReceipt('')).toEqual([]);
    expect(parseReceipt('.. 12 |\n--')).toEqual([]);
  });
});

describe('shelfLifeOf', () => {
  it.each([
    ['H-Milch 1,5%', 60, 'pantry'],
    ['Bio Milch', 7, 'fridge'],
    ['Buttermilch', 14, 'fridge'],
    ['Kokosmilch', 365, 'pantry'],
    ['Gemischtes Hack 500 g', 1, 'fridge'],
    ['Süßkartoffeln', 21, 'pantry'],
    ['Basmati Reis', 365, 'pantry'],
    ['Eisbergsalat', 4, 'fridge'],
  ])('knows %s', (name, days, place) => {
    expect(shelfLifeOf(name)).toEqual({ days, place, known: true });
  });

  it('marks unknown food as a guess to check', () => {
    expect(shelfLifeOf('Xyz').known).toBe(false);
  });
});
