import { Icon } from './Icon';

export type Page = 'today' | 'stock' | 'recipes' | 'shopping';

interface Props {
  page: Page;
  onNavigate: (page: Page) => void;
  onAdd: () => void;
  onAppearance: () => void;
}

export function Navigation({ page, onNavigate, onAdd, onAppearance }: Props) {
  const link = (target: Page, name: string) => (
    <button
      type="button"
      aria-current={page === target ? 'page' : undefined}
      onClick={() => onNavigate(target)}
    >
      <Icon name={target} />
      {name}
    </button>
  );
  return (
    <nav className="nav" aria-label="Bereiche">
      <span className="logo">StockPot</span>
      {link('today', 'Heute')}
      {link('stock', 'Vorrat')}
      <button type="button" className="nav-add" onClick={onAdd}>
        <Icon name="plus" />
        <span>Eintragen</span>
      </button>
      {link('recipes', 'Rezepte')}
      {link('shopping', 'Einkauf')}
      <button type="button" className="nav-appearance" onClick={onAppearance}>
        <Icon name="palette" />
        Aussehen
      </button>
    </nav>
  );
}
