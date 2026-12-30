/** Drawings in a 64 by 64 box as pairs of path and color. They stand on the bottom edge. */
export const FOOD_ART = {
  milk: [
    ['M16 24h32v38H16z', '#f7fbff'],
    ['M16 24l6-13h20l6 13z', '#3f7fb8'],
    ['M22 4h20v8H22z', '#2c5f8f'],
    ['M16 40c8-6 16 6 32-2v14H16z', '#3f7fb8'],
  ],
  greens: [
    ['M31 62C8 50 8 26 20 12c13 10 17 28 11 50z', '#4f9a4a'],
    ['M33 62c23-10 25-32 13-46-14 9-19 26-13 46z', '#6fb85c'],
    ['M32 62C22 42 24 18 33 3c9 15 11 38-1 59z', '#8bcf70'],
    ['M31 62l1-44h1l1 44z', '#3b7a3a'],
  ],
  yogurt: [
    ['M13 22h38l-6 40H19z', '#fffdf6'],
    ['M10 15h44v8H10z', '#e2627c'],
    ['M16 34h32l-2 16H18z', '#f6b7c4'],
    ['M25 42a7 7 0 1 0 14 0a7 7 0 1 0-14 0z', '#c93f5e'],
  ],
  pepper: [
    [
      'M32 20c-20-8-26 6-22 22 3 13 9 20 15 20 3 0 4-2 7-2s4 2 7 2c6 0 12-7 15-20 4-16-2-30-22-22z',
      '#d9412f',
    ],
    ['M32 20c-7 10-7 28 0 40 7-12 7-30 0-40z', '#ef6a4c'],
    ['M29 20c0-8-1-11-5-15l6-3c4 5 6 10 6 18z', '#3f7d3c'],
    ['M22 20c6-5 14-5 20 0-6 4-14 4-20 0z', '#5aa04f'],
  ],
  bread: [
    ['M8 36C-2 20 14 14 32 14s34 6 24 22v22c0 3-2 4-4 4H12c-2 0-4-1-4-4z', '#b8743a'],
    ['M14 36C7 24 18 20 32 20s25 4 18 16v20H14z', '#e8b878'],
    ['M22 30l6 8h-5l-6-8z', '#c98a4c'],
    ['M36 30l6 8h-5l-6-8z', '#c98a4c'],
  ],
  carrot: [
    ['M23 22h18c5 0 5 7 3 13L35 59c-1 4-5 4-6 0l-9-24c-2-6-2-13 3-13z', '#f0852d'],
    ['M32 22C20 19 15 9 20 2c7 3 10 8 12 13 1-6 6-11 12-13 4 8-1 17-12 20z', '#5aa04f'],
    ['M21 32h10v3H22z', '#cf6a1c'],
    ['M33 42h8l-1 3h-7z', '#cf6a1c'],
  ],
  cheese: [
    ['M4 38L44 16c10 2 16 10 16 22z', '#ffe08a'],
    ['M4 38h56v24H4z', '#f6c445'],
    ['M14 50a5 5 0 1 0 10 0a5 5 0 1 0-10 0z', '#d99f22'],
    ['M38 48a6 6 0 1 0 12 0a6 6 0 1 0-12 0z', '#d99f22'],
  ],
  eggs: [
    ['M8 40c0-12 5-20 11-20s11 8 11 20z', '#f3d3ae'],
    ['M34 40c0-12 5-20 11-20s11 8 11 20z', '#e6b98a'],
    ['M21 40c0-14 5-24 11-24s11 10 11 24z', '#fbe6cd'],
    ['M3 38h58l-5 24H8z', '#8f9a86'],
  ],
  can: [
    ['M14 10h36v52H14z', '#c9d0d2'],
    ['M14 20h36v32H14z', '#d9412f'],
    ['M11 7h42v6H11z', '#9ba5a8'],
    ['M23 36a9 9 0 1 0 18 0a9 9 0 1 0-18 0z', '#ffe3b0'],
  ],
  pasta: [
    ['M15 6h34v56H15z', '#2f6fa3'],
    ['M21 20h22v34H21z', '#f6d98a'],
    ['M26 20h2v34h-2zM32 20h2v34h-2zM38 20h2v34h-2z', '#d9ac45'],
    ['M15 6h34v7H15z', '#1f4f78'],
  ],
  jar: [
    ['M14 18h36c3 3 3 5 3 8v30c0 4-2 6-6 6H17c-4 0-6-2-6-6V26c0-3 0-5 3-8z', '#dfeee8'],
    ['M11 34h42v22c0 4-2 6-6 6H17c-4 0-6-2-6-6z', '#e9c46a'],
    ['M15 8h34v10H15z', '#8a5a34'],
    ['M20 38h24v14H20z', '#fffdf6'],
  ],
  banana: [
    ['M8 18c2 24 16 38 46 36 3 0 4 4 1 5C24 68 4 48 3 20c0-3 5-5 5-2z', '#f2c230'],
    ['M14 14c4 22 18 34 42 32 3 0 4 4 1 5C30 56 10 40 8 17c0-4 5-6 6-3z', '#ffdb57'],
    ['M7 10h5v9H7z', '#7a5a24'],
    ['M54 45l6 1-1 5-5 0z', '#7a5a24'],
  ],
  meat: [
    ['M4 30h56l-5 32H9z', '#e9ecea'],
    ['M12 34c6-10 14-4 20-6s18-4 20 6-6 16-18 14-28 2-22-14z', '#f2a99b'],
    ['M18 36c6-4 12-1 16-3 4-1 10 0 8 4s-26 6-24-1z', '#f8cabf'],
    ['M4 27h56v5H4z', '#cdd3cf'],
  ],
} as const satisfies Record<string, readonly (readonly [path: string, color: string])[]>;

export type FoodArtId = keyof typeof FOOD_ART;

/** First match wins, so specific words come before general ones. */
const KEYWORDS: [FoodArtId, RegExp][] = [
  ['can', /dose|passierte|stückige|kichererbsen|kidneybohnen|thunfisch|mais|kokosmilch/],
  ['jar', /marmelade|konfitüre|honig|senf|pesto|öl$|essig|reis|mehl|zucker|erdnussbutter/],
  ['pasta', /nudel|spaghetti|penne|pasta|makkaroni|lasagne|fusilli|tortellini/],
  [
    'meat',
    /hähnchen|huhn|hack|fleisch|wurst|schinken|salami|speck|steak|lachs|fisch|pute|aufschnitt/,
  ],
  ['yogurt', /joghurt|quark|skyr|pudding|schmand|sahne|crème|creme|frischkäse|margarine/],
  ['milk', /milch|drink|saft|kefir/],
  ['cheese', /käse|feta|gouda|mozzarella|parmesan|butter|halloumi|camembert/],
  ['eggs', /^eier|^ei$|\beier\b/],
  ['bread', /brot|brötchen|toast|baguette|wrap|kuchen|croissant/],
  ['pepper', /paprika|tomate|chili|apfel|äpfel|erdbeer|radieschen/],
  ['carrot', /karotte|möhre|kürbis|süßkartoffel|orange|mandarine/],
  ['banana', /banane|zitrone|birne|ananas|mango/],
  [
    'greens',
    /salat|spinat|kohl|brokkoli|gurke|zucchini|kräuter|petersilie|basilikum|lauch|sellerie|rucola|avocado|erbsen|bohnen/,
  ],
];

export function artFor(name: string): FoodArtId {
  const lower = name.trim().toLocaleLowerCase('de');
  return KEYWORDS.find(([, pattern]) => pattern.test(lower))?.[0] ?? 'jar';
}
