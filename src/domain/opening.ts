import { addDays, type IsoDate } from './dates';
import { expiryLabel, type FoodDraft, type Place, type Unit } from './food';

interface OpenedLife {
  /** `null` when opening the package does not make the food spoil sooner. */
  days: number | null;
  /** Whether it belongs in the fridge from now on. */
  chill: boolean;
  /** False when nothing is known about the food and the days are only a cautious start. */
  known: boolean;
}

/**
 * Rough times for opened food in the fridge, on the short side. What the package says is better.
 * First match wins, so specific words come before general ones.
 */
const RULES: [RegExp, days: number | null][] = [
  [/tiefkühl|\btk\b|gefroren|\beis\b|eiscreme|pommes/, null],
  [/milchreis|pudding|grießbrei/, 3],
  [/h-milch|haltbare|hafer.?(drink|milch)|(soja|mandel|reis).?(drink|milch)/, 4],
  [/(schoko|kakao).?(milch|drink)|eiskaffee/, 3],
  [/tomatenmark|ketchup|senf|grillso|sojaso/, 60],
  [/mayo|remoulade|dressing/, 21],
  [/pesto/, 7],
  [/hummus|guacamole|\bdip\b|tzatziki|zaziki|(kartoffel|nudel|fleisch|eier).?salat/, 3],
  [/konserve|dose|passiert|stückige|kokosmilch|kichererbse|kidney|thunfisch|\w*mais\b/, 3],
  [/sauce|soße|suppe|eintopf|\bfond\b/, 4],
  [/erdnuss|nutella|nougat|honig|sirup/, null],
  [/marmelade|konfitüre|gelee|fruchtaufstrich/, 45],
  [/frischkäse/, 5],
  [/aufstrich/, 7],
  [/oliven(?!öl)|gurken.*(glas|sauer)|(gewürz|essig|saure).?gurken|cornichon|sauerkraut/, 10],
  [/rotkohl|antipasti|kapern|getrocknete tomaten/, 10],
  [/likör|wodka|whisk|\brum\b|\bgin\b|moonshine|% ?vol/, null],
  [/müsli|haferflocken|cornflakes|knäckebrot|zwieback|cracker|keks|chips|nuss|nüsse|mandeln/, null],
  [/schoko|gummi|haribo|bonbon|riegel|kaffee|espresso|\btee\b|kakao/, null],
  [/öl\b|essig|mehl|zucker|\bsalz\b|gewürz|brühe/, null],
  [/nudel|spaghetti|penne|pasta|makkaroni|fusilli|lasagne|\breis\b|basmati|linsen/, null],
  [/spätzle/, 3],
  [/smoothie/, 2],
  [/saft|nektar(?!ine)|schorle/, 7],
  [/\bwein\b|rotwein|weißwein|rosé|sekt|prosecco|bier|pils|veltins/, 3],
  [/wasser(?!melone)|cola|limo|energy|eistee|lipton/, 3],
  [/räucherlachs/, 2],
  [/hackfleisch|\bhack\b|gehacktes|\bmett\b|tatar|fisch|lachs|garnele|hähnchen|huhn|pute|filet/, 1],
  [/salami|speck|landjäger/, 7],
  [/leberkäse|schinken|wurst|würst|curry.?king|aufschnitt|lyoner|wiener/, 3],
  [/fleisch|steak|schnitzel|gulasch|braten/, 1],
  [/buttermilch|kefir|joghurt|quark|skyr|schmand|sahne|crème|creme/, 3],
  [/butter|margarine/, 30],
  [/mozzarella/, 2],
  [/feta|hirtenkäse|halloumi|camembert|\bbrie\b|tofu/, 4],
  [/reibekäse|gerieben/, 5],
  [/käse|gouda|emmentaler|parmesan|edamer|tilsiter/, 10],
  [/milch/, 3],
  [/salat|spinat|rucola|kräuter/, 2],
  [/toast|wrap|tortilla|brot|r[öo]tchen|baguette|croissant|breze|kuchen/, null],
];

/** Food without a package that could be opened. */
const LOOSE =
  /\beier\b|\bei\b|kartoffel|zwiebel|knoblauch|kürbis|banane|avocado|mango|ananas|beere|pilze|champignon|gurke|tomate|zucchini|paprika|brokkoli|blumenkohl|aubergine|trauben|lauch|spargel|karotte|möhre|kohl|sellerie|radieschen|apfel|äpfel|zitrone|orange|mandarine|birne|kiwi|pfirsich|nektarine|pflaume|melone/;
const PACKAGES: readonly Unit[] = ['Packung', 'Becher', 'Dose', 'Flasche', 'Glas'];
const COUNTED: readonly Unit[] = [...PACKAGES, 'Stück'];

const findRule = (name: string) => RULES.find(([pattern]) => pattern.test(name));

export function openedLifeOf({
  name,
  place,
  unit,
}: Pick<FoodDraft, 'name' | 'place' | 'unit'>): OpenedLife {
  const lower = name.toLocaleLowerCase('de');
  const rule = findRule(lower);
  if (rule) return { days: rule[1], chill: rule[1] !== null, known: true };
  // Peaches in a tin are no longer the fruit that keeps for weeks.
  if (unit === 'Dose' || unit === 'Glas') return { days: 3, chill: true, known: true };
  return { days: place === 'fridge' ? 3 : 7, chill: false, known: false };
}

export function canOpen({ name, unit, opened }: FoodDraft): boolean {
  if (opened) return false;
  const lower = name.toLocaleLowerCase('de');
  return PACKAGES.includes(unit) || !!findRule(lower) || !LOOSE.test(lower);
}

/** Opening never makes food last longer than the date on the package. */
export function openFood<T extends FoodDraft>(item: T, on: IsoDate): T {
  const { bestBefore, estimated, place } = item.opened?.sealed ?? item;
  const { days, chill } = openedLifeOf(item);
  const limit = days === null ? bestBefore : addDays(on, days);
  const isShorter = limit < bestBefore;
  return {
    ...item,
    opened: { on, sealed: { bestBefore, estimated, place } },
    bestBefore: isShorter ? limit : bestBefore,
    estimated: isShorter || estimated,
    place: chill ? ('fridge' satisfies Place) : item.place,
  };
}

/** Takes one package out of an entry with several, so the others keep their date. */
export function openOne<T extends FoodDraft>(item: T, on: IsoDate): { opened: T; rest?: T } {
  if (!COUNTED.includes(item.unit) || item.amount <= 1) return { opened: openFood(item, on) };
  const rest = Math.round((item.amount - 1) * 1000) / 1000;
  return { opened: openFood({ ...item, amount: 1 }, on), rest: { ...item, amount: rest } };
}

export function openedText(before: FoodDraft, after: FoodDraft, today: IsoDate): string {
  const label = expiryLabel({ ...after, estimated: false, opened: undefined }, today);
  const isShorter = after.bestBefore !== before.bestBefore;
  const guess = isShorter && !openedLifeOf(before).known ? ', grob geschätzt' : '';
  const moved = after.place !== before.place ? '. Gehört jetzt in den Kühlschrank' : '';
  return `${before.name} geöffnet, ${label}${guess}${moved}`;
}
