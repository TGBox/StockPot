import type { Unit } from './food';
import { shelfLifeOf, type ShelfLife } from './shelfLife';

export interface ReceiptItem extends ShelfLife {
  /** The line as it was read, so a person can compare it with the paper. */
  raw: string;
  name: string;
  amount: number;
  unit: Unit;
  /** False for things like kitchen roll, which do not belong into the stock. */
  food: boolean;
}

interface Quantity {
  amount: number;
  unit: Unit;
  /** Price of one piece or one kilogram. */
  each?: number;
}

type Line =
  | { kind: 'item'; raw: string; text: string; price?: number; quantity?: Quantity }
  | { kind: 'quantity'; quantity: Quantity };

const PRICE = /\s+[„“‚'.,]?(-?)\s?(\d{1,3})\s?[,.]\s?(\d{2})\s?(-?)(?:\s*[A-Z*]{1,2}\d?){0,2}\s*$/;
/** "2 x 1,19", "2 Stk x 1,19" or "0,644 kg x 1,99 EUR/kg" on a line of its own. */
const QUANTITY =
  /^(\d{1,3}(?:[,.]\d{1,3})?)\s*(kg|g|st(?:k|ck|ück)?\.?)?\s*[x×*](?:\s*(\d{1,3}[,.]\d{2}))?(?:\s*(?:eur|€).*)?$/i;
/** "Joghurt 0,55 x 4" */
const PRICE_TIMES_COUNT = /\s+(\d{1,3}[,.]\d{2})\s*[x×]\s*(\d{1,2})$/i;
/** "4 x Joghurt" */
const COUNT_TIMES_NAME = /^(\d{1,2})\s*[x×]\s+(?=\p{L})/iu;

const HEADER =
  /\b\d{5}\s+\p{L}|stra(?:ß|ss)e|\bstr\.|\btel\b|telefon|\buid\b|ust-?id|www\.|öffnungszeit|\bgmbh\b|\bmarkt\b/iu;
const STORE =
  /^(?:rewe|lidl|aldi|edeka|penny|netto|kaufland|norma|marktkauf|tegut|globus|real|dm|rossmann)\b/i;
const END =
  /^(?:zwischen)?summe\b|zu zahlen|gesamt(?:betrag|summe)|^total\b|^betrag\b|^geg\.|^gegeben|mwst|ec-cash|girocard|^karte\b|bon-?nr|^posten\b/i;
const NOT_AN_ITEM =
  /pfand|leergut|rabatt|preisvorteil|coupon|gutschein|ersparnis|nachlass|storno|payback|punkte|^eur$|\d{2}\.\d{2}\.\d{2,4}/i;
const NOT_FOOD =
  /trage|tasche(?!n)|tüte|küchenrolle|toilettenpapier|taschent[uü]|serviette|spülmittel|spültabs|waschmittel|weichspüler|reiniger|seife|shampoo|duschgel|zahnpasta|zahnbürste|deo\b|müllbeutel|alufolie|backpapier|frischhalte|schwamm|batterie|windel|katzen|hunde|zeitung|zigarette|(?<!sonnen)blumen(?!kohl)|kerze/i;

export const isFood = (name: string) => !NOT_FOOD.test(name);

const ABBREVIATIONS: [RegExp, string][] = [
  [/^gem\.?\s*(?=hack)/i, 'gemischtes '],
  [/\bjogh\.?(?=\s|$)/i, 'Joghurt'],
  [/\bhähn\.?(?=\s|$)/i, 'Hähnchen'],
  [/\bkart\.?(?=\s|$)/i, 'Kartoffeln'],
  [/\bfrischk\.?(?=\s|$)/i, 'Frischkäse'],
];

export interface ReadWord {
  text: string;
  /** From 0 to 100. */
  confidence: number;
}

/** Joins the words of a line and leaves out marks and shadows that were read as short words. */
export function joinWords(words: ReadWord[]): string {
  return words
    .filter(({ text, confidence }) => {
      if (confidence >= 50 || /^\d+(?:kg|g|ml|l|%)$/i.test(text)) return true;
      return /^[\p{L}/.&-]{4,}$/u.test(text);
    })
    .map(({ text }) => text)
    .join(' ');
}

const toNumber = (text: string) => Number(text.replace(/\s/g, '').replace(',', '.'));

/** Drops specks that were read as characters before or after the text. */
function trimNoise(line: string): string {
  return (
    line
      .replace(/^[^\p{L}\d-]+(?=[\p{L}\d-])/u, '')
      .replace(/[\s_|;:=~—–<>"“”„]+$/u, '')
      .replace(/\s+/g, ' ')
      // A single digit before a name is a mark at the edge, unless it counts or weighs something.
      .replace(/^\d (?=\p{L}[\p{L}-])(?!st|kg|g\b)/iu, '')
      .trim()
  );
}

function readLine(raw: string): Line | null {
  const quantity = QUANTITY.exec(raw);
  if (quantity) {
    const [, amount, unit = '', each] = quantity;
    // The slashed zero of weights below one kilogram often comes out as "9,644" or "09,644".
    const value = toNumber(/^k/i.test(unit) ? amount.replace(/^0?9(?=[,.]\d{3})/, '0') : amount);
    if (!(value > 0)) return null;
    return {
      kind: 'quantity',
      quantity: {
        amount: value,
        unit: /^k?g$/i.test(unit) ? (unit.toLowerCase() as Unit) : 'Stück',
        each: each ? toNumber(each) : undefined,
      },
    };
  }

  const price = PRICE.exec(raw);
  if (price?.[1] || price?.[4]) return null;
  let text = price ? raw.slice(0, price.index) : raw;
  let count = 1;
  const inline = PRICE_TIMES_COUNT.exec(text);
  const leading = COUNT_TIMES_NAME.exec(text);
  if (inline) {
    count = Number(inline[2]);
    text = text.slice(0, inline.index);
  } else if (leading) {
    count = Number(leading[1]);
    text = text.slice(leading[0].length);
  }
  if ((text.match(/\p{L}/gu) ?? []).length < 3) return null;
  return {
    kind: 'item',
    raw,
    text,
    price: price ? toNumber(`${price[2]},${price[3]}`) : undefined,
    quantity: count > 1 ? { amount: count, unit: 'Stück' } : undefined,
  };
}

function tidyName(text: string): string {
  let name = trimNoise(text);
  const capitals = name.match(/\p{Lu}/gu)?.length ?? 0;
  const shouting = capitals > (name.match(/\p{Ll}/gu)?.length ?? 0);
  for (const [pattern, full] of ABBREVIATIONS) name = name.replace(pattern, full);
  if (shouting) {
    name = name
      .toLocaleLowerCase('de')
      .replace(/(^|[\s\-/&.])(\p{L})/gu, (_, before: string, letter: string) =>
        before.concat(letter.toLocaleUpperCase('de')),
      );
  }
  name = name.replace(
    /(\d)\s?(kg|g|ml|l)\b/gi,
    (_, digit: string, unit: string) => `${digit} ${unit.toLowerCase()}`,
  );
  return name.charAt(0).toLocaleUpperCase('de') + name.slice(1);
}

/** Whether a quantity explains the price of an item; undefined when a number is missing. */
function fits(quantity: Quantity, item?: Line): boolean | undefined {
  if (item?.kind !== 'item' || item.price === undefined || !quantity.each) return undefined;
  return Math.abs(quantity.amount * quantity.each - item.price) < 0.02;
}

/** Turns the text of a German supermarket receipt into food to check. */
export function parseReceipt(text: string): ReceiptItem[] {
  const all = text.split('\n').map(trimNoise).filter(Boolean);
  // A store name further down is part of an item, such as "REWE Bio Joghurt".
  const isHeader = (line: string, index: number) =>
    HEADER.test(line) || (index < 3 && STORE.test(line));
  const start = all.slice(0, 12).map(isHeader).lastIndexOf(true) + 1;
  // Edeka and Netto print the quantity above the item, the others below it.
  const quantityFirst = all.slice(0, start).some((line) => /edeka|marktkauf|netto/i.test(line));

  const lines: Line[] = [];
  for (const raw of all.slice(start)) {
    if (END.test(raw)) {
      if (lines.some((line) => line.kind === 'item')) break;
      continue;
    }
    if (NOT_AN_ITEM.test(raw)) continue;
    const line = readLine(raw);
    if (line) lines.push(line);
  }

  lines.forEach((line, index) => {
    if (line.kind !== 'quantity') return;
    const before = lines[index - 1];
    const after = lines[index + 1];
    const below =
      fits(line.quantity, after) ?? (fits(line.quantity, before) ? false : quantityFirst);
    const target = below ? after : before;
    if (target?.kind === 'item') target.quantity = line.quantity;
  });

  return lines.flatMap((line) => {
    if (line.kind !== 'item') return [];
    const name = tidyName(line.text);
    return {
      raw: line.raw,
      name,
      amount: line.quantity?.amount ?? 1,
      unit: line.quantity?.unit ?? 'Stück',
      food: isFood(name),
      ...shelfLifeOf(name),
    };
  });
}
