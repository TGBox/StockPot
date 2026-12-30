import type { FoodItem } from './food';

export interface Ingredient {
  name: string;
  /** Missing for things like "Salz" that are used as needed. */
  amount?: number;
  unit?: string;
}

/** Units people write in recipes, with the spelling that is shown. */
const UNIT_WORDS: [RegExp, string][] = [
  [/^(?:g|gr|gramm)$/i, 'g'],
  [/^(?:kg|kilo)$/i, 'kg'],
  [/^ml$/i, 'ml'],
  [/^(?:l|liter)$/i, 'l'],
  [/^el$/i, 'EL'],
  [/^tl$/i, 'TL'],
  [/^(?:stk|stück|st)$/i, 'Stück'],
  [/^(?:pck|pkg|pkt|packung|packungen|päckchen)$/i, 'Packung'],
  [/^dosen?$/i, 'Dose'],
  [/^becher$/i, 'Becher'],
  [/^flaschen?$/i, 'Flasche'],
  [/^(?:glas|gläser)$/i, 'Glas'],
  [/^zehen?$/i, 'Zehe'],
  [/^bund$/i, 'Bund'],
  [/^prisen?$/i, 'Prise'],
  [/^scheiben?$/i, 'Scheibe'],
  [/^würfel$/i, 'Würfel'],
  [/^stangen?$/i, 'Stange'],
  [/^(?:tassen?|ta)$/i, 'Tasse'],
  [/^(?:msp|messerspitzen?)$/i, 'Messerspitze'],
  [/^zweige?$/i, 'Zweig'],
  [/^stiele?$/i, 'Stiel'],
];
const PLURALS: Record<string, string> = {
  Packung: 'Packungen',
  Dose: 'Dosen',
  Flasche: 'Flaschen',
  Glas: 'Gläser',
  Zehe: 'Zehen',
  Prise: 'Prisen',
  Scheibe: 'Scheiben',
  Stange: 'Stangen',
  Tasse: 'Tassen',
  Messerspitze: 'Messerspitzen',
  Zweig: 'Zweige',
  Stiel: 'Stiele',
};
const FRACTIONS: Record<string, number> = {
  '½': 0.5,
  '¼': 0.25,
  '¾': 0.75,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
};

/** "200", "1,5", "1/2", "1 ½" or "2-3" followed by the rest of the line. */
const AMOUNT =
  /^(?:ca\.?\s*)?(?:(\d+)\s*\/\s*(\d+)|(?:\d+(?:[.,]\d+)?\s*[-–]\s*)?(\d+(?:[.,]\d+)?)?\s*([½¼¾⅓⅔])?)\s*(?=\D|$)/i;

function readAmount(text: string): { amount: number; rest: string } | null {
  const match = AMOUNT.exec(text);
  if (!match) return null;
  const [all, top, bottom, number, fraction] = match;
  const amount = top
    ? Number(top) / Number(bottom)
    : Number((number ?? '0').replace(',', '.')) + (fraction ? FRACTIONS[fraction] : 0);
  return amount > 0 && Number.isFinite(amount) ? { amount, rest: text.slice(all.length) } : null;
}

const unitOf = (word: string) =>
  UNIT_WORDS.find(([pattern]) => pattern.test(word.replace(/\.$/, '')))?.[1];

/** Reads "200 g Spinat", "2 Eier", "Spinat, 200 g" or just "Salz". */
export function parseIngredient(line: string): Ingredient | null {
  const text = line
    .replace(/^\s*[-*•]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!text) return null;

  const leading = readAmount(text);
  if (leading?.rest) {
    const [first, ...others] = leading.rest.trim().split(' ');
    const unit = unitOf(first);
    if (unit && others.length) return { name: others.join(' '), amount: leading.amount, unit };
    if (!unit) return { name: leading.rest.trim(), amount: leading.amount, unit: 'Stück' };
  }

  const comma = text.lastIndexOf(', ');
  const trailing = comma > 0 ? readAmount(text.slice(comma + 2)) : null;
  if (trailing) {
    const word = trailing.rest.trim();
    const unit = word ? unitOf(word) : 'Stück';
    if (unit) return { name: text.slice(0, comma), amount: trailing.amount, unit };
  }
  return { name: text };
}

export const parseIngredients = (text: string): Ingredient[] =>
  text.split('\n').flatMap((line) => parseIngredient(line) ?? []);

export function formatQuantity({ amount, unit }: Pick<Ingredient, 'amount' | 'unit'>): string {
  if (amount === undefined || !unit) return '';
  const number = amount.toLocaleString('de-DE', { maximumFractionDigits: 2, useGrouping: false });
  return `${number} ${amount > 1 ? (PLURALS[unit] ?? unit) : unit}`;
}

/** The line as someone would type it, readable by `parseIngredient` again. */
export const formatIngredient = (ingredient: Ingredient) =>
  `${formatQuantity(ingredient)} ${ingredient.name}`.trim();

/** Words that say how food is, not what it is. */
const DESCRIPTIONS = new Set(
  'bio tk frisch frische frischer frisches große großer kleine kleiner kleines rote roter rotes gelbe gelber grüne grüner weiße weißer reife reifer natur mild jung junger gehackt gehackte gehackter gerieben geriebene geriebener und oder etwas nach bedarf'.split(
    ' ',
  ),
);
const SYNONYMS: Record<string, string> = {
  hackfleisch: 'hack',
  eier: 'ei',
  mohr: 'karott',
  mohrrub: 'karott',
  porr: 'lauch',
  paprikaschot: 'paprika',
};
/** Compound words that end like another food but cannot replace it. */
const DIFFERENT = new Set(
  'buttermilch kokosmilch hafermilch sojamilch mandelmilch reismilch erdnussbutter kräuterbutter süßkartoffel frischkäse hüttenkäse leberkäse schmelzkäse puderzucker vanillezucker paniermehl knoblauch kichererbse sauerkraut gewürzgurke'
    .split(' ')
    .map(stem),
);
/** Nobody buys these for a single recipe. */
const ALWAYS_THERE =
  /^(?:(?:etwas )?(?:salz|pfeffer|wasser)(?: und (?:salz|pfeffer))?|nudelwasser)$/i;

/** Rough German word stem, so "Tomaten" and "Tomate" are equal. */
function stem(word: string): string {
  const folded = word
    .toLocaleLowerCase('de')
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/ß/g, 'ss');
  const short = folded.replace(/(?:en|er|n|e|s)$/, '');
  const result = short.length >= 3 ? short : folded;
  return SYNONYMS[folded] ?? SYNONYMS[result] ?? result;
}

function wordsOf(name: string): string[] {
  const words = name
    .replace(/\(.*?\)/g, ' ')
    .replace(/,\s.*$/, '')
    .split(/[^\p{L}]+/u)
    .filter((word) => word.length > 1);
  const telling = words.filter((word) => !DESCRIPTIONS.has(word.toLocaleLowerCase('de')));
  return (telling.length ? telling : words).map(stem);
}

function sameWord(a: string, b: string): boolean {
  if (a === b) return true;
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  // "Blattspinat" is spinach, and "Olivenöl" is oil.
  return (short.length >= 3 || short === 'ol') && long.endsWith(short) && !DIFFERENT.has(long);
}

/** Whether food called `name` can be used where a recipe or a list says `wanted`. */
export function isSameFood(wanted: string, name: string): boolean {
  const offered = wordsOf(name);
  const needed = wordsOf(wanted);
  return (
    needed.length > 0 && needed.every((word) => offered.some((other) => sameWord(word, other)))
  );
}

const BASE_UNITS: Record<string, [base: string, factor: number]> = {
  g: ['g', 1],
  kg: ['g', 1000],
  ml: ['ml', 1],
  l: ['ml', 1000],
};

/** Amount in a unit that can be compared and added up. */
export function toBase(amount: number, unit: string): { amount: number; unit: string } {
  const [base, factor] = BASE_UNITS[unit] ?? [unit, 1];
  return { amount: amount * factor, unit: base };
}

export function fromBase(amount: number, unit: string): Pick<Ingredient, 'amount' | 'unit'> {
  const rounded = Math.round(amount * 100) / 100;
  if (rounded >= 1000 && (unit === 'g' || unit === 'ml')) {
    return { amount: rounded / 1000, unit: unit === 'g' ? 'kg' : 'l' };
  }
  return { amount: rounded, unit };
}

/** Adds up what several recipes need of the same food; unlike units stay separate. */
export function sumIngredients(ingredients: Ingredient[]): Ingredient[] {
  const sums: Ingredient[] = [];
  for (const next of ingredients) {
    const key = wordsOf(next.name).join(' ');
    const index = sums.findIndex(
      (sum) =>
        wordsOf(sum.name).join(' ') === key &&
        toBase(1, sum.unit ?? '').unit === toBase(1, next.unit ?? '').unit,
    );
    const sum = sums[index];
    if (!sum) sums.push(next);
    else if (sum.amount !== undefined && next.amount !== undefined) {
      const a = toBase(sum.amount, sum.unit!);
      const b = toBase(next.amount, next.unit!);
      sums[index] = { name: sum.name, ...fromBase(a.amount + b.amount, a.unit) };
    }
  }
  return sums;
}

export interface Availability {
  state: 'there' | 'short' | 'missing';
  /** Matching food, the one to use first in front. */
  food: FoodItem[];
  /** What has to be bought; missing when there is enough. */
  buy?: Ingredient;
}

/** Looks an ingredient up in the stock, which is sorted by date. */
export function availabilityOf(ingredient: Ingredient, stock: FoodItem[]): Availability {
  // A cooked spinach pasta is no spinach.
  const food = stock.filter((item) => !item.leftover && isSameFood(ingredient.name, item.name));
  if (food.length === 0) {
    return ALWAYS_THERE.test(ingredient.name)
      ? { state: 'there', food }
      : { state: 'missing', food, buy: ingredient };
  }
  if (ingredient.amount === undefined || !ingredient.unit) return { state: 'there', food };
  const need = toBase(ingredient.amount, ingredient.unit);
  const amounts = food.map((item) => toBase(item.amount, item.unit));
  // "2 EL" against "1 Flasche" cannot be compared, so the food counts as there.
  if (amounts.some(({ unit }) => unit !== need.unit)) return { state: 'there', food };
  const gap = need.amount - amounts.reduce((sum, { amount }) => sum + amount, 0);
  if (gap <= 0.001) return { state: 'there', food };
  return { state: 'short', food, buy: { name: ingredient.name, ...fromBase(gap, need.unit) } };
}

/** Whether `a` asks for more than `b`; false when the units cannot be compared. */
export function isMore(a: Ingredient, b: Ingredient): boolean {
  if (a.amount === undefined || !a.unit) return false;
  if (b.amount === undefined || !b.unit) return true;
  const first = toBase(a.amount, a.unit);
  const second = toBase(b.amount, b.unit);
  return first.unit === second.unit && first.amount > second.amount;
}
