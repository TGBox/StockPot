import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import App from '../src/App';
import { createLocalFoodRepository } from '../src/storage/foodRepository';

const start = () => render(<App repository={createLocalFoodRepository(localStorage)} />);
const button = (name: string | RegExp) => screen.getByRole('button', { name });

async function addFood(name: string, estimate = '3 Tage') {
  const user = userEvent.setup();
  await user.click(button('Eintragen'));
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
    await user.click(button('Aussehen'));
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
        repository={{
          load: () => [],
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
});
