import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import App from '../src/App';
import { SYNC_KEY } from '../src/hooks/useSync';
import { ReadError, readReceipt } from '../src/ocr/readReceipt';
import { createLocalKitchenStore, STORAGE_KEYS } from '../src/storage/kitchenStore';
import { createFakeGithub } from './fakeGithub';

vi.mock('../src/barcode/readBarcode', () => ({ readBarcode: vi.fn() }));
// Text recognition needs a real browser; these tests cover what happens around it.
vi.mock('../src/ocr/readReceipt', async (original) => ({
  ...(await original<typeof import('../src/ocr/readReceipt')>()),
  readReceipt: vi.fn(),
}));

const start = () => render(<App store={createLocalKitchenStore(localStorage)} />);
/** On phones it is at the top, on wide screens in the navigation; jsdom shows both. */
const settings = () => screen.getAllByRole('button', { name: 'Einstellungen' })[0];
const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function addFood(name: string, estimate = '3 Tage') {
  const user = userEvent.setup();
  await user.click(button('Eintragen'));
  await user.click(button('Von Hand eintragen'));
  await user.type(screen.getByLabelText('Lebensmittel'), name);
  await user.click(button(estimate));
  await user.click(button('Speichern'));
  return user;
}

describe('App', () => {
  it('invites to add food while the stock is empty', () => {
    start();
    expect(screen.getByText(/Dein Vorrat ist noch leer/)).toBeDefined();
  });

  it('adds food and still has it after a restart', async () => {
    const { unmount } = start();
    await addFood('Milch');
    expect(screen.getByRole('heading', { name: 'Milch' })).toBeDefined();
    unmount();
    start();
    expect(screen.getByRole('heading', { name: 'Milch' })).toBeDefined();
  });

  it('asks for a date instead of saving without one', async () => {
    start();
    const user = userEvent.setup();
    await user.click(button('Eintragen'));
    await user.click(button('Von Hand eintragen'));
    await user.type(screen.getByLabelText('Lebensmittel'), 'Milch');
    await user.click(button('Speichern'));
    expect(screen.getByRole('alert').textContent).toMatch(/wie lange/);
  });

  it('removes used food and brings it back with undo', async () => {
    start();
    const user = await addFood('Milch');
    await user.click(button('Aufgebraucht'));
    expect(screen.queryByRole('heading', { name: 'Milch' })).toBeNull();
    await user.click(button('Rückgängig'));
    expect(screen.getByRole('heading', { name: 'Milch' })).toBeDefined();
  });

  it('undoes adding food', async () => {
    start();
    const user = await addFood('Milch');
    await user.click(button('Rückgängig'));
    expect(screen.getByText(/Dein Vorrat ist noch leer/)).toBeDefined();
  });

  it('edits, searches and counts down food in the stock', async () => {
    start();
    await addFood('Milch');
    const user = await addFood('Nudeln', '1 Jahr');
    await user.click(button('Vorrat'));
    await user.click(button(/^Milch/));
    const name = screen.getByLabelText('Lebensmittel');
    await user.clear(name);
    await user.type(name, 'Hafermilch');
    await user.click(button('Speichern'));
    await user.type(screen.getByRole('searchbox'), 'hafer');
    expect(screen.queryByText('Nudeln')).toBeNull();
    await user.click(button('Mehr Hafermilch'));
    expect(screen.getByText('2 Stück')).toBeDefined();
    await user.click(button('Weniger Hafermilch'));
    await user.click(button('Weniger Hafermilch'));
    expect(screen.getByText('Hafermilch aufgebraucht')).toBeDefined();
  });

  it('remembers the chosen theme', async () => {
    const { unmount } = start();
    const user = userEvent.setup();
    await user.click(settings());
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: /Meersalz/ }));
    await user.click(dialog.getByRole('button', { name: 'Dunkel' }));
    unmount();
    delete document.documentElement.dataset.theme;
    start();
    expect(document.documentElement.dataset.theme).toBe('meersalz');
    expect(document.documentElement.dataset.scheme).toBe('dark');
  });

  it('says so when the browser cannot store the entry', async () => {
    render(
      <App
        store={{
          load: () => ({ food: [], recipes: [], plan: [], shopping: [] }),
          save: () => {
            throw new Error('full');
          },
          subscribe: () => () => {},
        }}
      />,
    );
    await addFood('Milch');
    expect(screen.getByRole('alert').textContent).toMatch(/nicht speichern/);
  });

  it('opens one of several packages, corrects the day and undoes it', async () => {
    start();
    const user = await addFood('Milch', '1 Monat');
    await user.click(button('Vorrat'));
    await user.click(button('Mehr Milch'));
    await user.click(button(/^Milch/));
    await user.click(button('Geöffnet'));
    expect(screen.getByText('Milch geöffnet, noch 3 Tage')).toBeDefined();
    expect(screen.getAllByText('1 Stück')).toHaveLength(2);
    await user.click(button(/^Milch.*geöffnet/));
    await user.click(button('Doch nicht geöffnet'));
    await user.click(button('Speichern'));
    expect(screen.queryByText(/, geöffnet/)).toBeNull();
    await user.click(button('Rückgängig'));
    expect(screen.getByText('noch 3 Tage, geschätzt, geöffnet')).toBeDefined();
  });

  it('freezes food, thaws one of several and undoes it', async () => {
    start();
    const user = await addFood('Hackfleisch');
    await user.click(button('Vorrat'));
    await user.click(button('Mehr Hackfleisch'));
    await user.click(button(/^Hackfleisch/));
    await user.click(button('Einfrieren'));
    expect(screen.getByRole('heading', { name: 'Gefrierfach' })).toBeDefined();
    expect(screen.queryByRole('heading', { name: 'Kühlschrank' })).toBeNull();
    await user.click(button(/^Hackfleisch/));
    await user.click(button('Auftauen'));
    // Thawing on the same day takes the freezing back.
    expect(screen.getByText('noch 3 Tage, geschätzt')).toBeDefined();
    expect(screen.getAllByText('1 Stück')).toHaveLength(2);
    await user.click(button('Rückgängig'));
    expect(screen.queryByRole('heading', { name: 'Kühlschrank' })).toBeNull();
    expect(screen.getByText('2 Stück')).toBeDefined();
  });

  it('asks for a date again when new food goes back from the freezer', async () => {
    start();
    const user = userEvent.setup();
    await user.click(button('Eintragen'));
    await user.click(button('Von Hand eintragen'));
    await user.type(screen.getByLabelText('Lebensmittel'), 'Erbsen');
    const date = screen.getByLabelText<HTMLInputElement>('Haltbar bis');
    await user.click(button('Gefrierfach'));
    expect(date.value).not.toBe('');
    await user.click(button('Vorratsschrank'));
    expect(date.value).toBe('');
  });

  it('keeps an exact price, follows the amount and takes a new one', async () => {
    localStorage.setItem(
      STORAGE_KEYS.food,
      JSON.stringify([
        {
          id: '1',
          name: 'Reis',
          amount: 3,
          unit: 'Packung',
          place: 'pantry',
          bestBefore: '2999-01-01',
          estimated: false,
          updatedAt: '2026-12-30T12:00:00.000Z',
          price: { each: 1 / 3, unit: 'Packung' },
        },
      ]),
    );
    const store = createLocalKitchenStore(localStorage);
    start();
    const user = userEvent.setup();
    const edit = async (label: string | RegExp, value: string) => {
      await user.click(button('Vorrat'));
      await user.click(button(/^Reis/));
      const field = screen.getByLabelText(label);
      await user.clear(field);
      await user.type(field, value);
    };
    await edit('Menge', '6');
    expect(screen.getByLabelText<HTMLInputElement>(/^Preis/).value).toBe('2.00');
    await user.click(button('Speichern'));
    expect(store.load().food[0].price).toEqual({ each: 1 / 3, unit: 'Packung' });
    await edit(/^Preis/, '12');
    await user.click(button('Speichern'));
    expect(store.load().food[0].price).toEqual({ each: 2, unit: 'Packung' });
  });

  it('shows what was thrown away', async () => {
    start();
    const user = await addFood('Salat');
    await user.click(button('Weggeworfen'));
    await addFood('Milch');
    await user.click(button('Aufgebraucht'));
    await user.click(button('Vorrat'));
    await user.click(button('Statistik'));
    expect(screen.getByText('50 %')).toBeDefined();
    expect(screen.getByText('1 von 1 weggeworfen')).toBeDefined();
  });

  it('adds an unknown product by its barcode and recognises it the next time', async () => {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('{}', { status: 404 })));
    start();
    const user = userEvent.setup();
    const scan = async (code: string) => {
      await user.click(button('Eintragen'));
      await user.click(button('Barcode scannen'));
      await user.type(screen.getByLabelText('Nummer unter dem Strichcode'), `${code}{Enter}`);
    };
    await scan('4006381333932');
    expect(screen.getByRole('alert').textContent).toMatch(/stimmt nicht/);
    await user.click(button('Schließen'));
    await scan('4006381333931');
    await user.type(await screen.findByLabelText('Lebensmittel'), 'Dorfkäse');
    await user.click(button('1 Woche'));
    await user.click(button('Speichern'));
    await scan('4006381333931');
    expect((await screen.findByLabelText<HTMLInputElement>('Lebensmittel')).value).toBe('Dorfkäse');
    vi.unstubAllGlobals();
  });

  describe('recipes and shopping', () => {
    async function writeRecipe(name: string, ingredients: string) {
      const user = userEvent.setup();
      await user.click(button('Rezepte'));
      await user.click(button('Neues Rezept'));
      await user.type(screen.getByLabelText('Name'), name);
      await user.type(screen.getByLabelText(/^Zutaten/), ingredients);
      await user.click(button('Rezept speichern'));
      return user;
    }
    const names = () =>
      screen.queryAllByRole('checkbox').map((box) => box.closest('label')?.textContent);

    it('puts what a recipe lacks on the list once and plans it for today', async () => {
      start();
      await addFood('Bio Milch 3,8%');
      const user = await writeRecipe(
        'Pfannkuchen',
        '300 ml Milch{Enter}2 Eier{Enter}200 g Mehl{Enter}Salz',
      );
      await user.click(button(/^Pfannkuchen/));
      expect(screen.getByText('Im Vorrat: Bio Milch 3,8%')).toBeDefined();
      await user.click(button('2 fehlende Zutaten auf die Einkaufsliste'));
      expect(screen.queryByRole('button', { name: /fehlende/ })).toBeNull();
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Heute' }));
      await user.click(button('Schließen'));
      expect(screen.getByText(/Alles dafür ist da/)).toBeDefined();
      await user.click(button('Einkauf'));
      expect(names()).toEqual(['Eier2 Stück, für Pfannkuchen', 'Mehl200 g, für Pfannkuchen']);
      await user.click(button('Heute'));
      expect(screen.getByText('Eier, Mehl')).toBeDefined();
      expect(screen.getAllByRole('button', { name: /^Pfannkuchen/ })).toHaveLength(1);
    });

    it('suggests recipes that use up food which expires soon', async () => {
      start();
      await addFood('Blattspinat');
      const user = await writeRecipe('Spinatsuppe', '200 g Spinat');
      await user.click(button('Heute'));
      expect(button(/^Spinatsuppe.*Verbraucht Blattspinat/)).toBeDefined();
    });

    it('moves bought food into the stock and undoes both together', async () => {
      start();
      const user = userEvent.setup();
      await user.click(button('Einkauf'));
      for (const entry of ['2 l Milch', 'Küchenrolle']) {
        await user.type(screen.getByLabelText('Neuer Eintrag'), `${entry}{Enter}`);
      }
      for (const box of screen.getAllByRole('checkbox')) await user.click(box);
      await user.click(button('2 Gekaufte in den Vorrat übernehmen'));
      await user.click(button('1 Lebensmittel übernehmen'));
      expect(screen.getByText(/Die Liste ist leer/)).toBeDefined();
      await user.click(button('Rückgängig'));
      expect(names()).toEqual(['Milch2 l', 'Küchenrolle']);
      await user.click(button('Vorrat'));
      expect(screen.getByText(/Dein Vorrat ist noch leer/)).toBeDefined();
    });

    it('takes food from a receipt off the list', async () => {
      vi.mocked(readReceipt).mockResolvedValue('BIO MILCH 1,19');
      start();
      const user = userEvent.setup();
      await user.click(button('Einkauf'));
      await user.type(screen.getByLabelText('Neuer Eintrag'), 'Milch{Enter}');
      await user.click(button('Eintragen'));
      await user.upload(
        screen.getByLabelText('Foto vom Kassenzettel auswählen'),
        new File(['x'], 'zettel.jpg', { type: 'image/jpeg' }),
      );
      await user.click(await screen.findByRole('button', { name: '1 Lebensmittel übernehmen' }));
      expect(screen.getByText(/1 von der Einkaufsliste gestrichen/)).toBeDefined();
      expect(names()).toEqual([]);
    });

    it('changes a recipe, and undoing its deletion restores the plan', async () => {
      start();
      const user = await writeRecipe('Suppe', '2 Karotten');
      await user.click(button(/^Suppe/));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Heute' }));
      await user.click(button('Ändern'));
      expect(screen.getByLabelText<HTMLTextAreaElement>(/^Zutaten/).value).toBe('2 Stück Karotten');
      await user.type(screen.getByLabelText('Name'), ' rot');
      await user.click(button('Rezept speichern'));
      const planned = () => screen.queryByRole('button', { name: 'Suppe rot' });
      await user.click(planned()!);
      await user.click(button('Löschen'));
      expect(planned()).toBeNull();
      await user.click(button('Rückgängig'));
      expect(planned()).not.toBeNull();
    });

    it('takes cooked food and thrown away rests out of the stock, and undoes it', async () => {
      start();
      await addFood('Blattspinat');
      await addFood('Eier');
      const user = await writeRecipe('Omelett', '200 g Spinat{Enter}1 Ei');
      await user.click(button(/^Omelett/));
      await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Heute' }));
      await user.click(button('Schließen'));
      await user.click(button('Vorrat'));
      for (let i = 0; i < 5; i++) await user.click(button('Mehr Eier'));
      await user.click(button('Heute'));
      await user.click(button('Gekocht'));
      await user.click(button('Eier: Rest weggeworfen'));
      const used = screen.getByLabelText('Verbraucht von Eier in Stück');
      await user.clear(used);
      await user.type(used, '9');
      await user.click(button('Austragen'));
      expect(screen.getByRole('alert').textContent).toMatch(/0 bis 6 Stück/);
      await user.clear(used);
      await user.type(used, '2');
      await user.click(button('Austragen'));
      expect(screen.getByText('Omelett gekocht')).toBeDefined();
      expect(screen.getByText('Schon gekocht')).toBeDefined();
      expect(screen.queryByRole('button', { name: 'Gekocht' })).toBeNull();
      expect(screen.getByText(/Dein Vorrat ist noch leer/)).toBeDefined();
      await user.click(button('Rückgängig'));
      expect(button('Gekocht')).toBeDefined();
      await user.click(button('Vorrat'));
      expect(screen.getByText('6 Stück')).toBeDefined();
    });

    it('stores what is left after cooking as portions, not as an ingredient', async () => {
      start();
      await addFood('Blattspinat');
      const user = await writeRecipe('Spinatsuppe', '200 g Spinat');
      await user.click(button(/^Spinatsuppe/));
      await user.click(button('Gekocht'));
      await user.type(screen.getByLabelText(/^Reste/), '2');
      await user.click(button('Austragen'));
      expect(screen.getByText('Spinatsuppe gekocht, 2 Portionen übrig')).toBeDefined();
      expect(button(/^Spinatsuppe.*0 von 1 Zutaten da/)).toBeDefined();
      await user.click(button('Vorrat'));
      expect(screen.getByText('2 Portionen')).toBeDefined();
      expect(screen.getByText('noch 3 Tage, geschätzt')).toBeDefined();
      await user.click(button('Rückgängig'));
      expect(screen.queryByText(/Portionen/)).toBeNull();
      expect(button(/^Blattspinat/)).toBeDefined();
    });

    it('fills the free days of the week and undoes it', async () => {
      start();
      await addFood('Blattspinat');
      await writeRecipe('Nudelauflauf', '200 g Nudeln');
      const user = await writeRecipe('Spinatsuppe', '200 g Spinat');
      await user.click(button('Woche vorschlagen'));
      expect(screen.getByLabelText<HTMLSelectElement>('Heute').selectedOptions[0].text).toBe(
        'Spinatsuppe',
      );
      expect(screen.getByText(/^Verbraucht Blattspinat/)).toBeDefined();
      const second = screen.getAllByRole('combobox')[1];
      await user.selectOptions(second, '');
      await user.click(button('1 Essen einplanen'));
      expect(button('Heute: Spinatsuppe aus dem Plan nehmen')).toBeDefined();
      await user.click(button('Rückgängig'));
      expect(button('Woche vorschlagen')).toBeDefined();
    });

    it('puts staples on the list when they run out, and undoes both together', async () => {
      start();
      await addFood('Bio Milch 3,8%');
      const user = userEvent.setup();
      await user.click(button('Einkauf'));
      await user.click(button('Grundvorrat'));
      const field = screen.getByLabelText('Was immer da sein soll');
      await user.type(field, 'Milch{Enter}');
      await user.type(field, '2 Packungen Nudeln{Enter}');
      expect(screen.getByText('mindestens 2 Packungen, nichts da')).toBeDefined();
      await user.click(button('Schließen'));
      expect(names()).toEqual(['Nudeln2 Packungen, für deinen Grundvorrat']);
      await user.click(button('Heute'));
      await user.click(button('Aufgebraucht'));
      expect(screen.getByText(/Neu auf der Einkaufsliste: Milch/)).toBeDefined();
      await user.click(button('Einkauf'));
      expect(names()).toHaveLength(2);
      await user.click(button('Rückgängig'));
      expect(names()).toEqual(['Nudeln2 Packungen, für deinen Grundvorrat']);
    });

    it('forgets a new staple when adding it is undone', async () => {
      start();
      const user = userEvent.setup();
      await user.click(button('Einkauf'));
      await user.click(button('Grundvorrat'));
      await user.type(screen.getByLabelText('Was immer da sein soll'), 'Milch{Enter}');
      await user.click(button('Schließen'));
      await user.click(button('Rückgängig'));
      expect(names()).toEqual([]);
      await user.click(button('Grundvorrat'));
      expect(screen.queryByText(/immer etwas da/)).toBeNull();
    });

    it('imports a recipe from a link, or from text when the page has none', async () => {
      const page = `<script type="application/ld+json">${JSON.stringify({
        '@type': 'Recipe',
        name: 'Linsensuppe',
        recipeIngredient: ['200 g Linsen'],
      })}</script>`;
      const fetchPage = vi
        .fn<(url: string) => Promise<Response>>()
        .mockResolvedValueOnce(new Response('<p>Nichts</p>'))
        .mockResolvedValueOnce(new Response(page));
      vi.stubGlobal('fetch', fetchPage);
      start();
      const user = userEvent.setup();
      await user.click(button('Rezepte'));
      await user.click(button('Rezept aus dem Internet'));
      const field = screen.getByLabelText('Link oder Text');
      await user.type(field, 'https://example.com/suppe?utm_source=app');
      await user.click(button('Rezept übernehmen'));
      expect((await screen.findByRole('alert')).textContent).toMatch(/kein Rezept gefunden/);
      await user.click(button('Rezept übernehmen'));
      expect((await screen.findByLabelText<HTMLInputElement>('Name')).value).toBe('Linsensuppe');
      expect(fetchPage.mock.calls[1][0]).toBe('https://r.jina.ai/https://example.com/suppe');
      await user.click(button('Rezept speichern'));
      await user.click(button(/^Linsensuppe/));
      expect(screen.getByRole('link', { name: 'Zum Original bei example.com' })).toBeDefined();
      vi.unstubAllGlobals();
    });

    it('offers sample recipes to start with', async () => {
      start();
      const user = userEvent.setup();
      await user.click(button('Rezepte'));
      await user.click(button(/Beispielrezepte hinzufügen/));
      expect(button(/^Shakshuka/)).toBeDefined();
    });
  });

  describe('sync', () => {
    const github = createFakeGithub();
    beforeEach(() => {
      vi.stubGlobal('fetch', github.fetch);
    });
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    async function connect(token: string) {
      const user = userEvent.setup();
      await user.type(screen.getByLabelText('Repo'), 'me/data');
      await user.type(screen.getByLabelText('Zugangsschlüssel'), token);
      await user.click(button('Verbinden'));
      return user;
    }
    async function openSync() {
      const user = userEvent.setup();
      await user.click(settings());
      await user.click(button(/^Geräte abgleichen/));
    }

    it('shares food with a second device, including a removal that was made there', async () => {
      const phone = start();
      await addFood('Milch');
      await openSync();
      await connect('ghp_everything');
      expect(screen.getByRole('alert').textContent).toMatch(/alle deine Repos/);
      const field = screen.getByLabelText('Zugangsschlüssel');
      await userEvent.clear(field);
      await userEvent.type(field, 'github_pat_ok');
      await userEvent.click(button('Verbinden'));
      expect(await screen.findByText(/Zuletzt abgeglichen/)).toBeDefined();
      const phoneData = { ...localStorage } as Record<string, string>;
      phone.unmount();
      localStorage.clear();

      const pc = start();
      await openSync();
      const user = await connect('github_pat_ok');
      await screen.findByText(/Zuletzt abgeglichen/);
      await user.click(button('Schließen'));
      await user.click(button('Aufgebraucht'));
      await waitFor(() => expect(github.file?.text).toContain('"outcome":"used"'), {
        timeout: 4000,
      });
      pc.unmount();

      localStorage.clear();
      Object.entries(phoneData).forEach(([key, value]) => localStorage.setItem(key, value));
      start();
      expect(await screen.findByText(/Dein Vorrat ist noch leer/)).toBeDefined();
    });

    it('says on the first page when the token no longer works', async () => {
      localStorage.setItem(SYNC_KEY, JSON.stringify({ repo: 'me/data', token: 'github_pat_old' }));
      start();
      expect((await screen.findByRole('alert')).textContent).toMatch(/abgelaufen/);
      const user = userEvent.setup();
      await user.click(button('Abgleich öffnen'));
      await user.click(button('Trennen'));
      expect(localStorage.getItem(SYNC_KEY)).toBeNull();
    });
  });

  describe('receipt', () => {
    async function choosePhoto() {
      const user = userEvent.setup();
      await user.click(button('Eintragen'));
      await user.upload(
        screen.getByLabelText('Foto vom Kassenzettel auswählen'),
        new File(['x'], 'zettel.jpg', { type: 'image/jpeg' }),
      );
      return user;
    }

    it('adds the checked food of a receipt and takes all of it back with undo', async () => {
      vi.mocked(readReceipt).mockResolvedValue(
        'MILCH 1,19\nJOGHURT 0,55 x 4 2,20\nSPÜLMITTEL 0,95',
      );
      start();
      const user = await choosePhoto();
      const days = (await screen.findAllByLabelText(/^Hält/))[0];
      await user.clear(days);
      await user.type(days, '3');
      await user.click(button('2 Lebensmittel übernehmen'));
      expect(screen.getByText('2 Lebensmittel gespeichert')).toBeDefined();
      expect(screen.getByRole('button', { name: 'Milch, noch 3 Tage, geschätzt' })).toBeDefined();
      expect(screen.queryByText(/Spülmittel/)).toBeNull();
      await user.click(button('Rückgängig'));
      expect(screen.getByText(/Dein Vorrat ist noch leer/)).toBeDefined();
    });

    it('remembers prices and shows what the waste cost', async () => {
      vi.mocked(readReceipt).mockResolvedValue('MILCH 1,19\nJOGHURT 0,55 x 4 2,20');
      start();
      const user = await choosePhoto();
      await user.click(await screen.findByRole('button', { name: '2 Lebensmittel übernehmen' }));
      await user.click(button('Vorrat'));
      await user.click(button('Weniger Joghurt'));
      await user.click(button(/^Joghurt/));
      await user.click(button('Weggeworfen'));
      await user.click(button('Statistik'));
      expect(screen.getByText('1,65 €')).toBeDefined();
    });

    it('does not save an item without an amount', async () => {
      vi.mocked(readReceipt).mockResolvedValue('MILCH 1,19');
      start();
      const user = await choosePhoto();
      await user.clear(await screen.findByLabelText(/^Menge/));
      await user.click(button('1 Lebensmittel übernehmen'));
      expect(screen.getByRole('alert').textContent).toMatch(/Milch/);
    });

    it('offers another way when nothing can be read', async () => {
      vi.mocked(readReceipt).mockRejectedValue(new ReadError('load'));
      start();
      const user = await choosePhoto();
      expect((await screen.findByRole('alert')).textContent).toMatch(/Internetverbindung/);
      await user.click(button('Von Hand eintragen'));
      expect(screen.getByLabelText('Lebensmittel')).toBeDefined();
    });
  });
});
