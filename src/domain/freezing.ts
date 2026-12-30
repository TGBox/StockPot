import { addDays, daysBetween, isIsoDate, type IsoDate } from './dates';
import {
  expiryLabel,
  storageOf,
  takeOne,
  type FoodDraft,
  type FoodItem,
  type Storage,
} from './food';

interface FrozenLife {
  /** How long it stays good in the freezer. */
  frozen: number;
  /** How long it keeps in the fridge once it was taken out. */
  thawed: number;
}

/** Rough times at -18 degrees, on the short side. First match wins. */
const RULES: [RegExp, frozen: number, thawed: number][] = [
  [/hackfleisch|\bhack\b|gehacktes|\bmett\b|tatar/, 60, 1],
  [/fisch|lachs|garnele/, 60, 1],
  [/leberkäse|schinken|wurst|würst|curry.?king|aufschnitt|lyoner|wiener|salami|speck/, 60, 2],
  [/hähnchen|huhn|pute|fleisch|steak|schnitzel|gulasch|braten|filet/, 180, 1],
  [/buttermilch|milch|sahne|joghurt|quark|skyr|kefir|schmand|crème|creme/, 60, 2],
  [/butter|margarine/, 180, 14],
  [/käse|gouda|emmentaler|parmesan|edamer|tilsiter|mozzarella|feta|tofu/, 60, 4],
  [/brot|r[öo]tchen|baguette|croissant|breze|toast|wrap|tortilla|kuchen/, 60, 2],
  [/beere|banane|mango|ananas|kirsche|pflaume|pfirsich/, 240, 1],
  [/spinat|kräuter|basilikum|petersilie|schnittlauch|pilze|champignon/, 180, 1],
  [/paprika|brokkoli|blumenkohl|zucchini|lauch|spargel|karotte|möhre|kohl|kürbis/, 240, 1],
];
const LEFTOVER: FrozenLife = { frozen: 90, thawed: 1 };
const UNKNOWN: FrozenLife = { frozen: 90, thawed: 1 };

/** Turns to mush, bursts or does not need it. */
const UNSUITABLE =
  /salat|rucola|gurke|radieschen|melone|\beier\b|\bei\b|kartoffel|tomate|zwiebel|knoblauch|mayo|remoulade|pudding|ketchup|senf|wasser|cola|limo|energy|eistee|saft\b|schorle|bier\b|pils\b|\b(?:rot|weiß)?wein\b|sekt|smoothie/;

const findRule = (name: string) =>
  RULES.find(([pattern]) => pattern.test(name.toLocaleLowerCase('de')));

export function frozenLifeOf({ name, leftover }: Pick<FoodDraft, 'name' | 'leftover'>): FrozenLife {
  if (leftover) return LEFTOVER;
  const rule = findRule(name);
  return rule ? { frozen: rule[1], thawed: rule[2] } : UNKNOWN;
}

/** Whether to offer freezing. Expired food does not get better, and thawed food not safer. */
export function canFreeze(item: FoodDraft, today: IsoDate): boolean {
  if (item.frozen || item.thawed || item.bestBefore < today) return false;
  if (item.leftover) return true;
  if (UNSUITABLE.test(item.name.toLocaleLowerCase('de'))) return false;
  if (!item.opened && (item.unit === 'Dose' || item.unit === 'Glas')) return false;
  return item.place === 'fridge' || !!findRule(item.name);
}

/** Freezing never makes food last shorter. The date may still be missing in a new entry. */
export function freezeFood<T extends FoodDraft>(item: T, today: IsoDate): T {
  const { bestBefore, estimated, place, opened } = item;
  const limit = addDays(today, frozenLifeOf(item).frozen);
  const isLonger = !(bestBefore > limit);
  return {
    ...item,
    bestBefore: isLonger ? limit : bestBefore,
    estimated: isLonger || estimated,
    opened: undefined,
    thawed: undefined,
    frozen: {
      on: today,
      ...(isIsoDate(bestBefore) && { before: { bestBefore, estimated, place, opened } }),
    },
  };
}

/** On the day of freezing this takes the freezing back, later the food has to be eaten soon. */
export function thawFood<T extends FoodDraft>(item: T, today: IsoDate): T {
  const { frozen } = item;
  if (!frozen) return item;
  const { on, before } = frozen;
  if (before && on === today) return { ...item, ...before, frozen: undefined };
  const { thawed } = frozenLifeOf(item);
  // What was left when it went into the freezer is all that can be left now.
  const left = before ? Math.max(1, daysBetween(on, before.bestBefore)) : thawed;
  return {
    ...item,
    place: before?.place ?? 'fridge',
    bestBefore: addDays(today, Math.min(thawed, left)),
    estimated: true,
    frozen: undefined,
    thawed: true,
  };
}

/** Takes one portion or package out of the freezer, the others stay in. */
export function thawOne<T extends FoodDraft>(item: T, today: IsoDate): { thawed: T; rest?: T } {
  const { one, rest } = takeOne(item);
  return { thawed: thawFood(one, today), rest };
}

/** Food that was just bought, in the form in which it is stored. */
export function storeIn(
  draft: Omit<FoodDraft, 'place'>,
  storage: Storage,
  today: IsoDate,
): FoodDraft {
  return storage === 'freezer'
    ? { ...draft, place: 'fridge', frozen: { on: today } }
    : { ...draft, place: storage };
}

/** For example "Milch eingefroren, noch 60 Tage". */
export function freezingText(after: FoodItem | FoodDraft, today: IsoDate): string {
  const verb = storageOf(after) === 'freezer' ? 'eingefroren' : 'aufgetaut';
  const label = expiryLabel(
    { ...after, estimated: false, opened: undefined, thawed: undefined },
    today,
  );
  return `${after.name} ${verb}, ${label}`;
}
