import { useMemo, useState } from 'react';
import { AddChoice } from './components/AddChoice';
import { AppearancePicker } from './components/AppearancePicker';
import { Dialog } from './components/Dialog';
import { FoodForm } from './components/FoodForm';
import { Navigation, type Page } from './components/Navigation';
import { ReceiptScan } from './components/ReceiptScan';
import { StockPage } from './components/StockPage';
import { Toast } from './components/Toast';
import { TodayPage } from './components/TodayPage';
import { inStock, type FoodItem } from './domain/food';
import { useAppearance } from './hooks/useAppearance';
import { useFood } from './hooks/useFood';
import { useToday } from './hooks/useToday';
import type { FoodRepository } from './storage/foodRepository';

type OpenDialog =
  | { kind: 'add' }
  | { kind: 'receipt'; photo: File }
  | { kind: 'food'; item?: FoodItem }
  | { kind: 'appearance' }
  | null;

export default function App({ repository }: { repository: FoodRepository }) {
  const [page, setPage] = useState<Page>('today');
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const food = useFood(repository);
  const today = useToday();
  const { appearance, dark, change } = useAppearance();
  const stock = useMemo(() => inStock(food.items), [food.items]);

  const close = () => setDialog(null);
  const pageProps = {
    stock,
    today,
    onAdd: () => setDialog({ kind: 'add' }),
    onEdit: (item: FoodItem) => setDialog({ kind: 'food', item }),
    onAppearance: () => setDialog({ kind: 'appearance' }),
  };

  return (
    <div className="shell">
      <Navigation
        page={page}
        onNavigate={setPage}
        onAdd={pageProps.onAdd}
        onAppearance={pageProps.onAppearance}
      />
      <main key={page}>
        {page === 'today' ? (
          <TodayPage {...pageProps} onFinish={food.finish} />
        ) : (
          <StockPage {...pageProps} onStep={food.step} />
        )}
      </main>
      {dialog?.kind === 'add' && (
        <Dialog title="Lebensmittel eintragen" onClose={close}>
          <AddChoice
            onPhoto={(photo) => setDialog({ kind: 'receipt', photo })}
            onManual={() => setDialog({ kind: 'food' })}
          />
        </Dialog>
      )}
      {dialog?.kind === 'receipt' && (
        <Dialog title="Kassenzettel" onClose={close}>
          <ReceiptScan
            key={`${dialog.photo.name}-${dialog.photo.lastModified}`}
            photo={dialog.photo}
            today={today}
            onPhoto={(photo) => setDialog({ kind: 'receipt', photo })}
            onManual={() => setDialog({ kind: 'food' })}
            onSave={(drafts) => {
              const saved = food.addAll(drafts);
              if (saved) close();
              return saved;
            }}
          />
        </Dialog>
      )}
      {dialog?.kind === 'food' && (
        <Dialog
          title={dialog.item ? 'Lebensmittel ändern' : 'Lebensmittel eintragen'}
          onClose={close}
        >
          <FoodForm
            item={dialog.item}
            today={today}
            onSave={(draft) => {
              const saved = food.save(draft, dialog.item?.id);
              if (saved) close();
              return saved;
            }}
            onFinish={(outcome) => {
              if (dialog.item) food.finish(dialog.item, outcome);
              close();
            }}
          />
        </Dialog>
      )}
      {dialog?.kind === 'appearance' && (
        <Dialog title="Aussehen" onClose={close}>
          <AppearancePicker appearance={appearance} dark={dark} onChange={change} />
        </Dialog>
      )}
      <div role="status">
        {food.notice && !dialog && (
          <Toast notice={food.notice} onUndo={food.undo} onDismiss={food.dismissNotice} />
        )}
      </div>
    </div>
  );
}
