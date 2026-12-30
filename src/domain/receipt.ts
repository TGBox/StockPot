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
  /** For the whole amount, as printed; discounts on a line of their own are not included. */
  price?: number;
}

interface Quantity {
  /** Missing when it was not readable; the prices may still tell it. */
  amount?: number;
  unit: Unit;
  /** Price of one piece or one kilogram. */
  each?: number;
}

interface ItemLine {
  kind: 'item';
  raw: string;
  text: string;
  price?: number;
  quantity?: Quantity;
}

type Line =
  /** Something like a deposit, which keeps its quantity away from the item before it. */
  { kind: 'skipped' } | ItemLine | { kind: 'quantity'; quantity: Quantity };

/** The tax letters A and B behind a price often come out as 4, 8, 6 or ß. */
const PRICE =
  /\s+[„“‚'.,]?(-?)\s?(\d{1,3})\s?[,.]\s?(\d{2})[68]?\s?(-?)(?:\s*[A-Zß*]{1,2}\d?|\s[468][A-Z]?){0,2}\s*$/;
/** "2 x 1,19", "2 Stk x 1,19" or "0,644 kg x 1,99 EUR/kg" on a line of its own. */
const QUANTITY =
  /^(\d{1,3}(?:[,.]\d{1,3})?)\s*(kg|g|st(?:k|ck|ück)?\.?)?\s*[x×*](?:\s*(\d{1,3}[,.]\d{1,2}))?(?:\s*(?:eur|€).*)?$/i;
/** The same for pieces when the count in front was not readable. */
const QUANTITY_WITHOUT_COUNT = /^(?:\S\s)?s?tk\.?\s*[x×*]?\s*(\d{0,3}[,.]\d{2})?\D{0,2}$/i;
/** "Joghurt 0,55 x 4", also with a misread price behind it. */
const PRICE_TIMES_COUNT = /\s+\d{1,3}[,.]\d{2,3}[,.]?\s*[x×]\S?\s*(\d{1,2})(?:\s.*)?$/i;
/** "4 x Joghurt" */
const COUNT_TIMES_NAME = /^(\d{1,2})\s*[x×]\s+(?=\p{L})/iu;

const HEADER =
  /\b\d{5}\s+\p{L}|stra(?:ß|ss)e|\bstr\.|\btel\b|telefon|\buid\b|ust-?id|www\.|öffnungszeit|\bgmbh\b|\bmarkt\b|\bde\s?\d{7}|^steuer\b/iu;
const STORE =
  /^(?:rewe|lidl|aldi|edeka|penny|netto|kaufland|norma|marktkauf|tegut|globus|real|dm|rossmann)\b/i;
const END =
  /^(?:zwischen)?summe\b|\b[zj]a[hn]len\b|gesamt(?:betrag|summe)|^total\b|^betrag\b|^geg\.|^gegeben|mwst|ec-cash|girocard|^karte\b|bon-?nr|^posten\b/i;
const NOT_AN_ITEM =
  /pfand|^\S{0,3}and \d[,.]\d{2}\b|leergut|rabatt|preis\s?vor|vorteil|coupon|gutschein|ersparnis|nachlass|storno|payback|punkte|^(?:eur|f[uü]r)$|^[\d,.\s]+euro?$|\d{2}\.\d{2}\.\d{2,4}/i;
const NOT_FOOD =
  /trage|tasche(?!n)|tüte|küchenrolle|toilettenpapier|taschent[uü]|serviette|spülmittel|spültabs|waschmittel|weichspüler|reiniger|seife|shampoo|duschgel|zahnpasta|zahnbürste|deo\b|müllbeutel|alufolie|backpapier|frischhalte|schwamm|batterie|windel|katzen|hunde|zeitung|zigarette|tabak|pueblo|gizeh|blättchen|\bfilter\b|geschenk(?:box|papier|tüte)|(?<!sonnen)blumen(?!kohl)|kerze/i;

export const isFood = (name: string) => !NOT_FOOD.test(name);

const ABBREVIATIONS: [RegExp, string][] = [
  [/^gem\.?\s*(?=hack)/i, 'gemischtes '],
  [/\bjogh\.?(?=\s|$)/i, 'Joghurt'],
  [/\bhähn\.?(?=\s|$)/i, 'Hähnchen'],
  [/\bkart\.?(?=\s|$)/i, 'Kartoffeln'],
  [/\bfrischk\.?(?=\s|$)/i, 'Frischkäse'],
];

/** Some shops print "KAESE", and faint dots turn "Käse" into "Kase". */
const UMLAUTS: [RegExp, string][] = [
  [/k(ae|a)se(?=\b|sp)/gi, 'käse'],
  [/spae?tzle/gi, 'spätzle'],
  [/broetchen/gi, 'brötchen'],
  [/haehn/gi, 'hähn'],
  [/aepfel/gi, 'äpfel'],
  [/gemuese/gi, 'gemüse'],
  [/muesli/gi, 'müsli'],
  [/nuesse/gi, 'nüsse'],
  [/suess/gi, 'süß'],
  [/kuerbis/gi, 'kürbis'],
  [/moehre/gi, 'möhre'],
  [/wuerst/gi, 'würst'],
];

export interface ReadWord {
  text: string;
  /** From 0 to 100. */
  confidence: number;
}

/** Joins the words of a line and leaves out marks and shadows that were read as short words. */
export function joinWords(words: ReadWord[]): string {
  return words
    .map(({ text, confidence }) => ({ text: text.trim(), confidence }))
    .filter(({ text, confidence }) => {
      if (confidence >= 50 || /^(?:\d+(?:kg|g|ml|l|%)|x)$/i.test(text)) return true;
      return /^(?:[\p{L}/.&-]{4,}:?|-?\d{1,3}[,.]\d{2,3}(?:[,.]?x)?)$/u.test(text);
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
      .replace(/ı/g, 'i')
      .replace(/(\d[,.]) (?=\d{2}(?!\d))/g, '$1')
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

  const uncounted = QUANTITY_WITHOUT_COUNT.exec(raw);
  if (uncounted) {
    const each = uncounted[1] ? toNumber(uncounted[1]) : undefined;
    return { kind: 'quantity', quantity: { unit: 'Stück', each } };
  }

  const price = PRICE.exec(raw);
  if (price?.[1] || price?.[4]) return null;
  let text = price ? raw.slice(0, price.index) : raw;
  let count = 1;
  const inline = PRICE_TIMES_COUNT.exec(raw);
  const leading = COUNT_TIMES_NAME.exec(text);
  if (inline) {
    count = Number(inline[1]);
    text = raw.slice(0, inline.index);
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
  // A gap within a word, as in "Bröt chen".
  let name = trimNoise(text).replace(/(\p{Ll}) chen\b/gu, '$1chen');
  for (const [pattern, full] of UMLAUTS) {
    name = name.replace(pattern, (found) =>
      /^\p{Lu}/u.test(found) ? full.charAt(0).toLocaleUpperCase('de') + full.slice(1) : full,
    );
  }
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

/** How often the price of one piece fits into the price of an item. */
function countFrom({ each }: Quantity, price?: number): number | undefined {
  if (!each || !price) return undefined;
  const count = Math.round(price / each);
  return count > 0 && Math.abs(count * each - price) < 0.02 ? count : undefined;
}

/** Whether a quantity explains the price of an item; undefined when a number is missing. */
function fits(quantity: Quantity, item?: Line): boolean | undefined {
  if (item?.kind !== 'item' || item.price === undefined || !quantity.each) return undefined;
  if (quantity.amount === undefined) return Number.isInteger(countFrom(quantity, item.price));
  return Math.abs(quantity.amount * quantity.each - item.price) < 0.02;
}

function toItem({ raw, text, price, quantity }: Omit<ItemLine, 'kind'>): ReceiptItem {
  const name = tidyName(text);
  return {
    raw,
    name,
    amount: quantity?.amount ?? 1,
    unit: quantity?.unit ?? 'Stück',
    food: isFood(name),
    ...(price && { price }),
    ...shelfLifeOf(name),
  };
}

const ARTICLE_NUMBER = /^\d{6,13}$/;

/**
 * Some till systems print a block for each item: its number, the seller, the name, the group and
 * then "26,90 € 2 8,97 € 44,83 €" for price, count, discount and total.
 */
function parseBlocks(lines: string[]): ReceiptItem[] {
  const starts = lines.flatMap((line, index) => (ARTICLE_NUMBER.test(line) ? index : []));
  return starts.flatMap((start, i) => {
    const block = lines.slice(start + 1, starts[i + 1] ?? start + 6);
    const end = block.findIndex((line) => /\d[,.]\d{2,3}\s?€/.test(line));
    const texts = block.slice(0, end < 0 ? 3 : end);
    const raw = texts[texts.length > 2 ? 1 : 0];
    if (!raw || (raw.match(/\p{L}/gu) ?? []).length < 3) return [];
    const numbers = block[end] ?? '';
    const prices = (numbers.match(/\d{1,3}[,.]\d{2}(?!\d)/g) ?? []).map(toNumber);
    const count = /€\s([\dil]{1,2})\s/i.exec(numbers)?.[1].replace(/[il]/gi, '1');
    // Without a readable count, price, discount and total have to agree on one.
    const [each = 0, discount = 0, total = 0] = prices;
    const amount = count
      ? Number(count)
      : (countFrom({ unit: 'Stück', each }, total + discount) ?? 1);
    const text = raw.replace(/\s*(?:[([]|\d{2,4}\s?m[l1]\b|\d+\s?%).*$/i, '');
    return {
      ...toItem({
        raw,
        text,
        price: prices[2],
        quantity: { amount: Math.max(1, amount), unit: 'Stück' },
      }),
      // The group and the alcohol tell more than a name like "Bratapfel".
      ...shelfLifeOf(texts.join(' ')),
    };
  });
}

/** Turns the text of a German supermarket receipt into food to check. */
export function parseReceipt(text: string): ReceiptItem[] {
  const all = text.split('\n').map(trimNoise).filter(Boolean);
  if (all.filter((line) => ARTICLE_NUMBER.test(line)).length > 1) return parseBlocks(all);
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
    if (NOT_AN_ITEM.test(raw)) {
      lines.push({ kind: 'skipped' });
      continue;
    }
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
    if (target?.kind !== 'item') return;
    const amount = line.quantity.amount ?? countFrom(line.quantity, target.price);
    if (amount) target.quantity = { ...line.quantity, amount };
  });

  return lines.flatMap((line) => (line.kind === 'item' ? toItem(line) : []));
}
