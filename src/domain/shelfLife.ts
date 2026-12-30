import type { Storage } from './food';

export interface ShelfLife {
  days: number;
  place: Storage;
  /** False when nothing is known about the food and the values are only a cautious start. */
  known: boolean;
}

/**
 * Rough times for unopened food, on the short side so nothing is found too late.
 * First match wins, so specific words come before general ones.
 */
const RULES: [RegExp, days: number, Storage][] = [
  [/tiefkühl|\btk\b|gefroren|\beis\b|eiscreme|pommes/, 90, 'freezer'],
  [/r[öo]tchen|baguette|croissant|breze|pizza.?snack/, 2, 'pantry'],
  [/likör|wodka|whisk|\brum\b|\bgin\b|moonshine|% ?vol/, 730, 'pantry'],
  [/h-milch|haltbare|hafer.?(drink|milch)|(soja|mandel|reis).?(drink|milch)/, 60, 'pantry'],
  [
    /kokosmilch|dose|passiert|stückige|kichererbse|kidney|thunfisch|\bmais\b|konserve/,
    365,
    'pantry',
  ],
  [/tomatenmark|ketchup|senf|mayo|pesto|sauce|soße|brühe/, 180, 'pantry'],
  [/marmelade|konfitüre|honig|erdnuss|nuss|nüsse|mandeln|nutella|aufstrich/, 180, 'pantry'],
  [/nudel|spaghetti|penne|pasta|makkaroni|fusilli|lasagne|\breis\b|basmati|linsen/, 365, 'pantry'],
  [/mehl|zucker|\bsalz\b|gewürz|essig|speiseöl|olivenöl|sonnenblumenöl|rapsöl/, 365, 'pantry'],
  [/müsli|haferflocken|cornflakes|knäckebrot|zwieback|cracker|keks|chips/, 120, 'pantry'],
  [/schoko|gummi|haribo|bonbon|riegel/, 180, 'pantry'],
  [/kaffee|espresso|\btee\b|kakao/, 270, 'pantry'],
  [
    /wasser|cola|limo|energy|eistee|lipton|pils|veltins|schorle|bier|wein|sekt|saft|nektar|smoothie/,
    120,
    'pantry',
  ],
  [/hackfleisch|\bhack\b|gehacktes|mett|tatar/, 1, 'fridge'],
  [/räucherlachs/, 10, 'fridge'],
  [/hähnchen|huhn|pute|fisch|lachs|filet|garnele/, 2, 'fridge'],
  [/salami|speck|landjäger/, 14, 'fridge'],
  [/leberkäse|schinken|wurst|würst|curry.?king|aufschnitt|lyoner|wiener/, 7, 'fridge'],
  [/fleisch|steak|schnitzel|gulasch|braten/, 3, 'fridge'],
  [
    /buttermilch|kefir|joghurt|quark|skyr|pudding|schmand|sahne|crème|creme|frischkäse/,
    14,
    'fridge',
  ],
  [/spätzle/, 14, 'fridge'],
  [/butter|margarine/, 30, 'fridge'],
  [/mozzarella|feta|hirtenkäse|halloumi|camembert|brie|tofu|hummus/, 14, 'fridge'],
  [/käse|gouda|emmentaler|parmesan|edamer|tilsiter/, 21, 'fridge'],
  [/milch/, 7, 'fridge'],
  [/\beier\b|\bei\b/, 21, 'fridge'],
  [/toast|wrap|tortilla/, 7, 'pantry'],
  [/brot|kuchen/, 5, 'pantry'],
  [/süßkartoffel|kartoffel|zwiebel|knoblauch|kürbis/, 21, 'pantry'],
  [/banane|avocado|mango|ananas/, 5, 'pantry'],
  [/erdbeer|himbeer|heidelbeer|beeren|pilze|champignon/, 3, 'fridge'],
  [/gurke/, 7, 'fridge'],
  [/salat|spinat|rucola|kräuter|basilikum|petersilie|schnittlauch/, 4, 'fridge'],
  [/tomate/, 7, 'pantry'],
  [/zucchini|paprika|brokkoli|blumenkohl|aubergine|trauben|lauch|spargel/, 7, 'fridge'],
  [/karotte|möhre|kohl|sellerie|radieschen|apfel|äpfel|zitrone|orange|mandarine/, 21, 'fridge'],
  [/birne|kiwi|pfirsich|nektarine|pflaume/, 7, 'fridge'],
];

export function shelfLifeOf(name: string): ShelfLife {
  const lower = name.toLocaleLowerCase('de');
  const rule = RULES.find(([pattern]) => pattern.test(lower));
  return rule
    ? { days: rule[1], place: rule[2], known: true }
    : { days: 7, place: 'fridge', known: false };
}
