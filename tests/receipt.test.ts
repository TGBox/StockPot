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

  it('keeps the quantity of a deposit away from the item before it', () => {
    expect(
      short(`REWE
12345 Musterstadt
ENERGY DRINK 3,12 A
8 Stk x 0, 39
PFAND 0,25 EURO 2,00 A *
2 Stk x 0,25
TABAK CLASSIC 6,75 A *
SUMME EUR 9,87`),
    ).toEqual(['Energy Drink | 8 | Stück', 'Tabak Classic | 1 | Stück | no food']);
  });

  it('works out a count that was not readable from the prices', () => {
    expect(short('ENERGY DRINK 3,12 A\n& Stk x 0,39\nBROT 2,95 B\ntk x ,25')).toEqual([
      'Energy Drink | 8 | Stück',
      'Brot | 1 | Stück',
    ]);
  });

  it('copes with misread letters, prices and gaps', () => {
    expect(
      short(`Lidl
12345 Musterstadt
FÜR
Breze m. Kase 0,99x 2 1,%A
Schokobröt chen 0,652x 3 1,95 A
Pland 0,25 EM 0,25 x 2 0,50 B
Preis vorteil 0,18
KAESE SPAETZLE 2,29 8
Zu janlen 3:0
Orlie`),
    ).toEqual([
      'Breze m. Käse | 2 | Stück',
      'Schokobrötchen | 3 | Stück',
      'Käse Spätzle | 1 | Stück',
    ]);
  });

  it('reads receipts that print a block for each item', () => {
    const items = parseReceipt(`Muster GmbH
12345 Musterstadt
Betrag 60,00 EUR
10000001
Verkäufe: Musterstadt
2er Geschenkbox
Geschenkboxen
6,10 € 2 0,00 € 12,20 €
10000002
Verkäufe: Musterstadt
Bratapfel (700ml, 20% vol.)
Muster Likör 700ml
26,90 € 8,97 € 44,83 €
10000003
Verkäufe: Musterstadt
Harte Nuss (700ml, 25% vol.)
Muster Likör 700ml
26,90 € i 4,48 € 22,42 €
Gesamt (brutto): 79,45 €`);
    expect(items.map(({ name, amount, food, days }) => [name, amount, food, days])).toEqual([
      ['2er Geschenkbox', 2, false, 7],
      ['Bratapfel', 2, true, 730],
      ['Harte Nuss', 1, true, 730],
    ]);
  });

  it('keeps the price of the whole line', () => {
    const text =
      'JOGHURT 0,55 x 4 2,20 B\nBROT 2,95 A\nBANANE 1,28 B\n0,644 kg x 1,99 EUR/kg\nBUTTER';
    expect(parseReceipt(text).map(({ name, amount, price }) => [name, amount, price])).toEqual([
      ['Joghurt', 4, 2.2],
      ['Brot', 1, 2.95],
      ['Banane', 0.644, 1.28],
      ['Butter', 1, undefined],
    ]);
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

  it('keeps prices and counts that were hardly readable', () => {
    const words = ['Brezel', '0,99', 'x', '2', '|', '1,98'].map((text) => ({
      text,
      confidence: text === '2' ? 90 : 10,
    }));
    expect(joinWords(words)).toBe('Brezel 0,99 x 2 1,98');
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
    ['Schokobrötchen', 2, 'pantry'],
    ['Brezel m. Käse', 2, 'pantry'],
    ['Leberkäse', 7, 'fridge'],
    ['TK Erbsen', 90, 'freezer'],
  ])('knows %s', (name, days, place) => {
    expect(shelfLifeOf(name)).toEqual({ days, place, known: true });
  });

  it('marks unknown food as a guess to check', () => {
    expect(shelfLifeOf('Xyz').known).toBe(false);
  });
});
