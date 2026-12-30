import { Icon } from './Icon';

export type Page = 'today' | 'stock';

interface Props {
  page: Page;
  onNavigate: (page: Page) => void;
  onAdd: () => void;
  onAppearance: () => void;
}

export function Navigation({ page, onNavigate, onAdd, onAppearance }: Props) {
  const current = (target: Page) => (page === target ? 'page' : undefined);
  return (
    <nav className="nav" aria-label="Bereiche">
      <span className="logo">StockPot</span>
      <button type="button" aria-current={current('today')} onClick={() => onNavigate('today')}>
        <Icon name="today" />
        Heute
      </button>
      <button type="button" className="nav-add" onClick={onAdd}>
        <Icon name="plus" />
        <span>Eintragen</span>
      </button>
      <button type="button" aria-current={current('stock')} onClick={() => onNavigate('stock')}>
        <Icon name="stock" />
        Vorrat
      </button>
      <button type="button" className="nav-appearance" onClick={onAppearance}>
        <Icon name="palette" />
        Aussehen
      </button>
    </nav>
  );
}
