import { parseIngredient } from './ingredients';
import type { RecipeDraft } from './recipes';

/** Used where a page or text does not say it; the form shows them for checking. */
const DEFAULT_MINUTES = 30;
const DEFAULT_PORTIONS = 2;

/** Brings the ways in which recipe pages write ingredients into the form people type them in. */
export function tidyIngredient(line: string): string {
  return (
    line
      .replace(/\s+/g, ' ')
      .replace(/^\s*(?:[-*•▢☐·–]\s*)+/, '')
      .trim()
      // "Zwiebel(n)", "Zehe/n"
      .replace(/(\p{L})(?:\((?:e?n|er?|s)\)|\/(?:e?n|er?|s)(?!\p{L}))/gu, '$1')
      .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2')
      // "500 g + 1 EL Mehl": the second amount is only a bit for the work surface.
      .replace(/^([\d.,]+ ?\p{L}+\.?) (?:\+|und) [\d.,/½¼¾]+ (?:EL|TL|g|ml) /u, '$1 ')
      .replace(/^(\d+)\s+(\d)\s*[/⁄]\s*(\d)/, (_, whole: string, top: string, bottom: string) =>
        String(Math.round((Number(whole) + Number(top) / Number(bottom)) * 100) / 100),
      )
      .replace(/(\d)\s*⁄\s*(\d)/, '$1/$2')
      // Here "gr." means a size, but "200 gr." is a weight.
      .replace(/^(\d(?:[.,]\d)?\s+)gr\.\s*/, '$1große ')
      .replace(/^(\d(?:[.,]\d)?\s+)kl\.\s*/, '$1kleine ')
      .replace(
        /^([\d.,/½¼¾⅓⅔ ]+)(?:große?r?|kleine?r?)\s+(?=(?:Dose|Packung|Pck|Bund|Glas|Becher|Flasche|Würfel|Zehe)n?\b)/i,
        '$1',
      )
      .replace(/,?\s*\b(?:gestr|geh)(?:\.|\p{L}*)(?=\s|$)/u, '')
      .replace(/^(?:n\. ?B\.|nach (?:Belieben|Bedarf|Geschmack)|etwas|evtl\.|ggf\.)\s+/i, '')
      .replace(/,?\s+(?:n\. ?B\.|nach (?:Belieben|Bedarf|Geschmack))$/i, '')
      .trim()
  );
}

const toIngredient = (line: string) => parseIngredient(tidyIngredient(line));

type Fields = Record<string, unknown>;
const isFields = (value: unknown): value is Fields => typeof value === 'object' && value !== null;
const asList = (value: unknown): unknown[] => (Array.isArray(value) ? value : [value]);

/** Texts in the data of a page may themselves contain HTML, such as `&amp;` or `<br>`. */
function toPlainText(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const html = String(value).replace(/<(?:br|\/p|\/li|\/div)\b[^>]*>/gi, '\n');
  // A parsed document runs no scripts and loads nothing.
  const text = new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '';
  return text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

const toLine = (value: unknown) => toPlainText(value).replace(/\n/g, ' ');

function findRecipe(data: unknown, depth = 0): Fields | null {
  if (!isFields(data) || depth > 6) return null;
  if (asList(data['@type']).some((type) => /(?:^|[/:])Recipe$/.test(String(type)))) return data;
  for (const value of Object.values(data)) {
    const found = findRecipe(value, depth + 1);
    if (found) return found;
  }
  return null;
}

/** "PT1H30M" as 90. */
function toMinutes(duration: unknown): number {
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:[\d.]+S)?)?$/i.exec(toLine(duration));
  if (!match) return 0;
  const [, days, hours, minutes] = match.map((part) => Number(part ?? 0));
  return days * 1440 + hours * 60 + minutes;
}

function toPortions(recipeYield: unknown): number {
  const numbers = asList(recipeYield).map((entry) => Number(/\d+/.exec(toLine(entry))?.[0]));
  return numbers.find((number) => number > 0 && number < 100) ?? DEFAULT_PORTIONS;
}

/** Steps are a text, a list of texts, or steps that may be grouped into sections. */
function toSteps(instructions: unknown): string[] {
  return asList(instructions).flatMap((step) => {
    if (!isFields(step)) return toPlainText(step) || [];
    if (step.itemListElement) return toSteps(step.itemListElement);
    return toPlainText(step.text ?? step.name) || [];
  });
}

function fromStructuredData(page: Document): RecipeDraft | null {
  for (const script of page.querySelectorAll('script[type="application/ld+json" i]')) {
    let data: unknown;
    try {
      // Some pages leave line breaks inside of texts, which JSON does not allow.
      data = JSON.parse((script.textContent ?? '').replace(/\s+/g, ' '));
    } catch {
      continue;
    }
    const recipe = findRecipe(data);
    if (!recipe) continue;
    const ingredients = asList(recipe.recipeIngredient ?? recipe.ingredients).flatMap(
      (line) => toIngredient(toLine(line)) ?? [],
    );
    if (!ingredients.length) continue;
    return {
      name: toLine(recipe.name),
      ingredients,
      steps: toSteps(recipe.recipeInstructions).join('\n'),
      minutes:
        toMinutes(recipe.totalTime) ||
        toMinutes(recipe.prepTime) + toMinutes(recipe.cookTime) ||
        DEFAULT_MINUTES,
      portions: toPortions(recipe.recipeYield),
    };
  }
  return null;
}

/** The older way to mark up recipes, with attributes on the visible text. */
function fromMicrodata(page: Document): RecipeDraft | null {
  const all = (property: string) => [...page.querySelectorAll(`[itemprop~="${property}"]`)];
  const valueOf = (element?: Element) =>
    element?.getAttribute('content') ??
    element?.getAttribute('datetime') ??
    toLine(element?.innerHTML);
  const ingredients = [...all('recipeIngredient'), ...all('ingredients')].flatMap(
    (element) => toIngredient(valueOf(element)) ?? [],
  );
  if (!ingredients.length) return null;
  const recipe = page.querySelector('[itemtype$="/Recipe"]');
  return {
    name:
      valueOf(recipe?.querySelector('[itemprop~="name"]') ?? undefined) ||
      toLine(page.querySelector('h1')?.innerHTML),
    ingredients,
    steps: all('recipeInstructions')
      .map((element) => toPlainText(element.innerHTML))
      .filter(Boolean)
      .join('\n'),
    minutes: toMinutes(valueOf(all('totalTime')[0])) || DEFAULT_MINUTES,
    portions: toPortions(valueOf(all('recipeYield')[0])),
  };
}

/** Reads the recipe that a web page describes for search engines; `null` when there is none. */
export function readRecipePage(html: string): RecipeDraft | null {
  const page = new DOMParser().parseFromString(html, 'text/html');
  return fromStructuredData(page) ?? fromMicrodata(page);
}

const INGREDIENTS_HEAD = /^(?:die |alle )?zutaten(?:liste)?\b(?!.*[.!?]$)/i;
const STEPS_HEAD =
  /^(?:zubereitung|anleitung|so (?:geht|wird)\b|arbeitsschritte|zubereitungsschritte|schritte)\b.{0,30}$/i;
const PORTIONS = /(\d+)\s*(?:portion|person|port\.|pers\.)/i;
/** Facts about the recipe that are neither an ingredient nor a step. */
const FACTS =
  /^(?:für\s+)?(?:ca\.?\s*)?\d+\s*(?:portion|person|port\.|pers\.|min|std|stunde|kcal|kj)|^(?:arbeits|gesamt|koch|back|zubereitungs|vorbereitungs|ruhe)\S*zeit\b|^(?:schwierigkeit|kalorien|portionen)\b/i;

function readDuration(text: string): number {
  const [, hours] = /(\d+(?:[.,]\d+)?)\s*(?:std|stunden?|h)\b/i.exec(text) ?? [];
  const [, minutes] = /(\d+)\s*min/i.exec(text) ?? [];
  return Math.round(Number((hours ?? '0').replace(',', '.')) * 60) + Number(minutes ?? 0);
}

/** Total time if it is named, otherwise the first time among the facts. */
function findMinutes(facts: string[]): number {
  const total = facts.find((line) => /gesamt|insgesamt/i.test(line) && readDuration(line));
  return readDuration(total ?? facts.find((line) => readDuration(line)) ?? '') || DEFAULT_MINUTES;
}

/** "500 g" and "Mehl" are separate lines when a table was copied. */
function joinAmounts(lines: string[]): string[] {
  const joined: string[] = [];
  let amount = '';
  for (const line of lines) {
    const text = `${amount} ${line}`.trim();
    const isAmountOnly =
      /^[\d.,/½¼¾⅓⅔⁄ -]+\s*(?:\p{L}{1,3}\.?|Stück|Dose|Packung|Bund|Becher|Prise|Zehe)?n?$/u;
    amount = !amount && isAmountOnly.test(line) ? line : '';
    if (!amount) joined.push(text);
  }
  return amount ? [...joined, amount] : joined;
}

const hasAmount = (line: string) =>
  line.length <= 70 && !/[.!?]$/.test(line) && toIngredient(line)?.amount !== undefined;

/** Reads a recipe from copied text; `null` when no ingredients can be made out. */
export function readRecipeText(text: string): RecipeDraft | null {
  const lines = text
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const ingredientsAt = lines.findIndex((line) => INGREDIENTS_HEAD.test(line));
  const stepsAt = lines.findIndex((line, index) => index > ingredientsAt && STEPS_HEAD.test(line));

  let listed: string[];
  let steps: string[];
  let others: string[];
  if (ingredientsAt >= 0) {
    // Without a second heading, the first full sentence starts the steps.
    const sentenceAt = lines.findIndex(
      (line, index) => index > ingredientsAt && line.length > 70 && /[.!?]$/.test(line),
    );
    const end = stepsAt >= 0 ? stepsAt : sentenceAt >= 0 ? sentenceAt : lines.length;
    listed = lines.slice(ingredientsAt + 1, end);
    steps = lines.slice(stepsAt >= 0 ? end + 1 : end);
    others = lines.slice(0, ingredientsAt);
  } else {
    const until = stepsAt >= 0 ? stepsAt : lines.length;
    const isListed = (line: string, index: number) =>
      index < until && !FACTS.test(line) && hasAmount(line);
    listed = lines.filter(isListed);
    const last = lines.reduce((at, line, index) => (isListed(line, index) ? index : at), -1);
    steps = lines.slice(stepsAt >= 0 ? stepsAt + 1 : last + 1);
    others = lines.slice(0, lines.findIndex(isListed));
  }

  const ingredients = joinAmounts(
    // A line that ends with a colon names a part, such as "Für den Teig:".
    listed.filter((line) => !FACTS.test(line) && !line.endsWith(':')),
  ).flatMap((line) => toIngredient(line) ?? []);
  if (!ingredients.length) return null;
  const facts = lines.filter((line) => line.length <= 90 && !steps.includes(line));
  return {
    name: others.find((line) => !FACTS.test(line) && line.length <= 90) ?? '',
    ingredients,
    steps: steps.join('\n'),
    minutes: findMinutes(facts),
    portions: Number(PORTIONS.exec(facts.join('\n'))?.[1]) || DEFAULT_PORTIONS,
  };
}

/** The address in what someone pasted, unless it is a whole recipe that happens to contain one. */
export function findLink(text: string): string | null {
  if (text.trim().split(/\n+/).length > 3) return null;
  const match = /(?:https?:\/\/|www\.)\S+/i.exec(text)?.[0];
  try {
    const url = new URL(match?.replace(/^www\./i, 'https://www.') ?? '');
    url.username = '';
    url.password = '';
    url.hash = '';
    // Says where a link was shared, which is nobody's business.
    for (const key of [...url.searchParams.keys()]) {
      if (/^(?:utm_|fbclid|gclid|igsh)/.test(key)) url.searchParams.delete(key);
    }
    return url.href;
  } catch {
    return null;
  }
}
