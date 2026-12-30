import { describe, expect, it } from 'vitest';
import { formatIngredient, parseIngredient } from '../src/domain/ingredients';
import {
  findLink,
  readRecipePage,
  readRecipeText,
  tidyIngredient,
} from '../src/domain/recipeImport';

const page = (data: unknown) =>
  `<html><script type="application/ld+json">{ broken</script>
   <script type="application/ld+json">${JSON.stringify(data)}</script></html>`;

describe('tidyIngredient', () => {
  it.each([
    ['1 Zwiebel(n)', '1 Stück Zwiebel'],
    ['2 Zehe/n Knoblauch', '2 Zehen Knoblauch'],
    ['1 Pck. Vanillezucker', '1 Packung Vanillezucker'],
    ['1.000 g Mehl', '1000 g Mehl'],
    ['1 1/2 TL Zucker', '1,5 TL Zucker'],
    ['1 gr. Zwiebel', '1 Stück große Zwiebel'],
    ['200 gr. Butter', '200 g Butter'],
    ['1 kleine Dose Mais', '1 Dose Mais'],
    ['2 EL, gestr. Speisestärke', '2 EL Speisestärke'],
    ['etwas Salz', 'Salz'],
    ['1 Paprikaschote(n), rote', '1 Stück Paprikaschote, rote'],
    ['0.75 Liter Gemüsebrühe', '0,75 l Gemüsebrühe'],
    ['2 Pkt. Tomaten, stückige', '2 Packungen Tomaten, stückige'],
    ['evtl. Parmesan, geriebener', 'Parmesan, geriebener'],
    ['500 g + 1 EL Mehl', '500 g Mehl'],
    ['2 Stiele  Petersilie', '2 Stiele Petersilie'],
    ['4 Stk Eier', '4 Stück Eier'],
    ['0.5 TL Paprikapulver', '0,5 TL Paprikapulver'],
    ['n. B. Pfeffer', 'Pfeffer'],
    ['Olivenöl nach Belieben', 'Olivenöl'],
    ['▢ 2 Eier', '2 Stück Eier'],
  ])('%s', (line, expected) => {
    expect(formatIngredient(parseIngredient(tidyIngredient(line))!)).toBe(expected);
  });
});

describe('readRecipePage', () => {
  it('reads a nested recipe with sections, HTML and times', () => {
    const recipe = readRecipePage(
      page({
        '@graph': [
          { '@type': 'WebPage' },
          {
            '@type': ['Recipe', 'NewsArticle'],
            name: 'K&auml;sesp&auml;tzle &amp; Salat',
            recipeYield: ['4', '4 Portionen'],
            prepTime: 'PT20M',
            cookTime: 'PT1H5M',
            recipeIngredient: ['400 g Sp&auml;tzle', '2 Zwiebel(n)', ''],
            recipeInstructions: [
              {
                '@type': 'HowToSection',
                itemListElement: [{ '@type': 'HowToStep', text: '<p>Kochen.</p><p>Reiben.</p>' }],
              },
              'Servieren.',
            ],
          },
        ],
      }),
    );
    expect(recipe).toEqual({
      name: 'Käsespätzle & Salat',
      portions: 4,
      minutes: 85,
      ingredients: [
        { name: 'Spätzle', amount: 400, unit: 'g' },
        { name: 'Zwiebel', amount: 2, unit: 'Stück' },
      ],
      steps: 'Kochen.\nReiben.\nServieren.',
    });
  });

  it('reads recipes that are marked up in the visible text', () => {
    const recipe = readRecipePage(`<div itemscope itemtype="https://schema.org/Recipe">
      <h2 itemprop="name">Waffeln</h2><time itemprop="totalTime" datetime="PT25M">25</time>
      <li itemprop="recipeIngredient">250 g <b>Mehl</b></li>
      <div itemprop="recipeInstructions">Rühren.<br>Backen.</div></div>`);
    expect(recipe).toMatchObject({ name: 'Waffeln', minutes: 25, steps: 'Rühren.\nBacken.' });
    expect(recipe?.ingredients).toEqual([{ name: 'Mehl', amount: 250, unit: 'g' }]);
  });

  it('finds nothing on other pages', () => {
    expect(readRecipePage(page({ '@type': 'NewsArticle' }))).toBeNull();
    expect(readRecipePage(page({ '@type': 'Recipe', name: 'Leer' }))).toBeNull();
  });
});

describe('readRecipeText', () => {
  it('reads text with headings, facts and a copied table', () => {
    const recipe = readRecipeText(`Omas Pfannkuchen
      Für 3 Personen
      Arbeitszeit: 10 Min. Gesamtzeit: 1 Std. 10 Min.
      Zutaten
      Für den Teig:
      250 g\tMehl
      500 ml
      Milch
      3 Eier
      etwas Salz
      Zubereitung
      Alles verrühren.
      2 Minuten je Seite backen.
      In 4 Portionen teilen.`);
    expect(recipe).toMatchObject({ name: 'Omas Pfannkuchen', portions: 3, minutes: 70 });
    expect(recipe?.ingredients.map(formatIngredient)).toEqual([
      '250 g Mehl',
      '500 ml Milch',
      '3 Stück Eier',
      'Salz',
    ]);
    expect(recipe?.steps).toMatch(/^Alles verrühren\.\n2 Minuten je Seite/);
  });

  it('manages without headings', () => {
    const recipe = readRecipeText(
      'Tomatensuppe\n500 g Tomaten\n1 Zwiebel\nBasilikum\n200 ml Brühe\nAlles 20 Minuten kochen.',
    );
    expect(recipe).toMatchObject({ name: 'Tomatensuppe', steps: 'Alles 20 Minuten kochen.' });
    expect(recipe?.ingredients).toHaveLength(3);
  });

  it('gives up on text without ingredients', () => {
    expect(readRecipeText('Das war lecker.')).toBeNull();
  });
});

it('finds the link in shared text and drops tracking and passwords', () => {
  expect(findLink('Schau mal: https://a:b@www.example.com/r/1?id=2&utm_source=x#top')).toBe(
    'https://www.example.com/r/1?id=2',
  );
  expect(findLink('www.example.com/suppe')).toBe('https://www.example.com/suppe');
  expect(findLink('200 g Mehl')).toBeNull();
  expect(findLink('Suppe\n1 Ei\n2 l Brühe\nKochen\nhttps://example.com')).toBeNull();
});
