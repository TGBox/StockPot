import { useMemo, useState } from 'react';
import { AddChoice } from './components/AddChoice';
import { AppearancePicker } from './components/AppearancePicker';
import { BarcodeScan } from './components/BarcodeScan';
import { CookForm } from './components/CookForm';
import { Dialog } from './components/Dialog';
import { FoodForm } from './components/FoodForm';
import { Navigation, type Page } from './components/Navigation';
import { ReceiptReview } from './components/ReceiptReview';
import { ReceiptScan } from './components/ReceiptScan';
import { RecipeDetail } from './components/RecipeDetail';
import { RecipeForm } from './components/RecipeForm';
import { RecipeImport } from './components/RecipeImport';
import { RecipesPage } from './components/RecipesPage';
import { ReminderPanel, reminderSummary } from './components/ReminderPanel';
import { ShoppingPage } from './components/ShoppingPage';
import { StaplesPanel } from './components/StaplesPanel';
import { StockPage } from './components/StockPage';
import { SyncPanel, syncSummary } from './components/SyncPanel';
import { Toast } from './components/Toast';
import { TodayPage } from './components/TodayPage';
import { WeekSuggestion } from './components/WeekSuggestion';
import { WastePanel } from './components/WastePanel';
import type { Product } from './barcode/findProduct';
import type { IsoDate } from './domain/dates';
import { inStock, type FoodDraft, type FoodItem } from './domain/food';
import {
  checkRecipe,
  rankRecipes,
  weekFrom,
  type CheckedRecipe,
  type Recipe,
  type RecipeDraft,
} from './domain/recipes';
import { isStaple } from './domain/staples';
import { leftoverOf } from './domain/leftovers';
import { findGaps, toReceiptItems, type ShoppingItem } from './domain/shopping';
import { useAppearance } from './hooks/useAppearance';
import { useKitchen } from './hooks/useKitchen';
import { useReminders } from './hooks/useReminders';
import { useSync } from './hooks/useSync';
import { useToday } from './hooks/useToday';
import type { KitchenStore } from './storage/kitchenStore';

type OpenDialog =
  | { kind: 'add' }
  | { kind: 'receipt'; photo: File }
  | { kind: 'barcode' }
  | { kind: 'product'; product: Product }
  | { kind: 'waste' }
  | { kind: 'staples' }
  | { kind: 'bought'; entries: ShoppingItem[] }
  | { kind: 'food'; item?: FoodItem }
  | { kind: 'leftover' }
  | { kind: 'week' }
  | { kind: 'recipe'; id: string }
  | { kind: 'cook'; recipe: CheckedRecipe }
  | { kind: 'recipeForm'; recipe?: Recipe; draft?: RecipeDraft }
  | { kind: 'recipeImport' }
  | { kind: 'settings' }
  | { kind: 'sync' }
  | { kind: 'reminders' }
  | null;

const BOUGHT_INTRO =
  'Die Haltbarkeit ist geschätzt. Schau kurz drüber, bevor du alles in den Vorrat übernimmst.';

const LEFTOVER_INTRO =
  'Reste halten im Kühlschrank etwa 3 Tage. StockPot zeigt sie dir rechtzeitig unter „Heute“.';

const IMPORT_INTRO =
  'Schau kurz drüber, ob Zutaten und Mengen stimmen. Danach kannst du das Rezept speichern.';

const PRODUCT_INTROS: Record<Product['source'], string> = {
  stock: 'Das hattest du schon einmal. Trag am besten das Datum von der Packung ein.',
  database: 'Gefunden! Trag am besten noch das Datum von der Packung ein.',
  unknown:
    'Dieses Produkt steht nicht in der Datenbank. Gib den Namen ein, dann erkennt StockPot es beim nächsten Mal.',
  offline:
    'Die Produktdatenbank ist gerade nicht erreichbar. Gib den Namen ein, dann erkennt StockPot das Produkt beim nächsten Mal.',
};

export default function App({ store }: { store: KitchenStore }) {
  const [page, setPage] = useState<Page>('today');
  const [dialog, setDialog] = useState<OpenDialog>(null);
  const kitchen = useKitchen(store);
  const today = useToday();
  const { appearance, dark, change } = useAppearance();
  const { state: syncState, ...syncing } = useSync(store, kitchen.revision, kitchen.reload);
  const { state: reminderState, ...reminders } = useReminders(syncing.settings);

  const stock = useMemo(() => inStock(kitchen.food), [kitchen.food]);
  const recipes = useMemo(
    () =>
      rankRecipes(
        kitchen.recipes
          .filter((recipe) => !recipe.deleted)
          .map((recipe) => checkRecipe(recipe, stock, today)),
      ),
    [kitchen.recipes, stock, today],
  );
  const shopping = useMemo(
    () => kitchen.shopping.filter((item) => !item.deleted),
    [kitchen.shopping],
  );
  const staples = useMemo(() => kitchen.shopping.filter(isStaple), [kitchen.shopping]);
  const meals = useMemo(() => {
    const week = weekFrom(today);
    return new Map<IsoDate, CheckedRecipe>(
      kitchen.plan.flatMap(({ id, recipeId }) => {
        const meal = recipes.find(({ recipe }) => recipe.id === recipeId);
        return meal && week.includes(id) ? [[id, meal]] : [];
      }),
    );
  }, [kitchen.plan, recipes, today]);
  const cooked = useMemo(
    () => new Set(kitchen.plan.filter((meal) => meal.cooked).map((meal) => meal.id)),
    [kitchen.plan],
  );
  const weekGaps = useMemo(
    () =>
      findGaps(
        [...meals].flatMap(([date, { recipe }]) => (cooked.has(date) ? [] : recipe.ingredients)),
        stock,
        shopping,
        'deinen Wochenplan',
      ),
    [meals, cooked, stock, shopping],
  );

  const close = () => setDialog(null);
  const closeIf = (saved: boolean) => {
    if (saved) close();
    return saved;
  };
  const openRecipe = ({ recipe }: CheckedRecipe) => setDialog({ kind: 'recipe', id: recipe.id });
  const pageProps = {
    stock,
    today,
    onAdd: () => setDialog({ kind: 'add' }),
    onEdit: (item: FoodItem) => setDialog({ kind: 'food', item }),
    onSettings: () => setDialog({ kind: 'settings' }),
  };
  const openedRecipe =
    dialog?.kind === 'recipe' ? recipes.find(({ recipe }) => recipe.id === dialog.id) : undefined;

  return (
    <div className="shell">
      <Navigation
        page={page}
        onNavigate={setPage}
        onAdd={pageProps.onAdd}
        onSettings={pageProps.onSettings}
      />
      <main key={page}>
        {page === 'today' && (
          <TodayPage
            {...pageProps}
            syncProblem={syncState.needsHelp ? syncSummary(syncState) : undefined}
            onSync={() => setDialog({ kind: 'sync' })}
            meal={meals.get(today)}
            mealCooked={cooked.has(today)}
            onCook={(recipe) => setDialog({ kind: 'cook', recipe })}
            suggestions={recipes
              .filter((recipe) => recipe.rescues.length > 0 && recipe !== meals.get(today))
              .slice(0, 3)}
            shopping={shopping.filter((item) => !item.checked)}
            onRecipe={openRecipe}
            onNavigate={setPage}
            onFinish={kitchen.finishFood}
            onOpen={(item) => kitchen.openFood(item, today)}
            onFreeze={(item) => kitchen.freeze(item, today)}
            onThaw={(item) => kitchen.thaw(item, today)}
          />
        )}
        {page === 'stock' && (
          <StockPage
            {...pageProps}
            onStep={kitchen.stepFood}
            onWaste={() => setDialog({ kind: 'waste' })}
            onStaples={() => setDialog({ kind: 'staples' })}
          />
        )}
        {page === 'recipes' && (
          <RecipesPage
            today={today}
            recipes={recipes}
            meals={meals}
            cooked={cooked}
            gaps={weekGaps}
            onSuggest={() => setDialog({ kind: 'week' })}
            onImport={() => setDialog({ kind: 'recipeImport' })}
            onNew={() => setDialog({ kind: 'recipeForm' })}
            onSamples={kitchen.addSamples}
            onRecipe={openRecipe}
            onUnplan={(date) => kitchen.planMeal(date, null)}
            onShop={kitchen.shopFor}
          />
        )}
        {page === 'shopping' && (
          <ShoppingPage
            shopping={shopping}
            onStaples={() => setDialog({ kind: 'staples' })}
            onAdd={(draft) => kitchen.addShopping([draft])}
            onCheck={kitchen.checkShopping}
            onRemove={(item) =>
              kitchen.removeShopping([item], `${item.name} von der Liste genommen`)
            }
            onStockUp={(entries) => setDialog({ kind: 'bought', entries })}
          />
        )}
      </main>
      {dialog?.kind === 'add' && (
        <Dialog title="Lebensmittel eintragen" onClose={close}>
          <AddChoice
            onBarcode={() => setDialog({ kind: 'barcode' })}
            onPhoto={(photo) => setDialog({ kind: 'receipt', photo })}
            onManual={() => setDialog({ kind: 'food' })}
            onLeftover={() => setDialog({ kind: 'leftover' })}
          />
        </Dialog>
      )}
      {dialog?.kind === 'leftover' && (
        <Dialog title="Reste vom Essen" onClose={close}>
          <FoodForm
            draft={leftoverOf('', 1, 'fridge', today)}
            intro={LEFTOVER_INTRO}
            today={today}
            onSave={(draft) => closeIf(kitchen.saveFood(draft))}
          />
        </Dialog>
      )}
      {dialog?.kind === 'week' && (
        <Dialog title="Vorschlag für deine Woche" onClose={close}>
          <WeekSuggestion
            recipes={kitchen.recipes}
            stock={stock}
            plan={kitchen.plan}
            today={today}
            onSave={(meals) => closeIf(kitchen.planMeals(meals))}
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
            onSave={(drafts) => closeIf(kitchen.stockUp(drafts))}
          />
        </Dialog>
      )}
      {dialog?.kind === 'barcode' && (
        <Dialog title="Barcode scannen" onClose={close}>
          <BarcodeScan
            food={kitchen.food}
            today={today}
            onProduct={(product) => setDialog({ kind: 'product', product })}
          />
        </Dialog>
      )}
      {dialog?.kind === 'product' && (
        <Dialog title="Lebensmittel eintragen" onClose={close}>
          <FoodForm
            draft={dialog.product.draft}
            intro={PRODUCT_INTROS[dialog.product.source]}
            today={today}
            onSave={(draft) => {
              const { amount, unit } = draft;
              const scan = { barcode: dialog.product.barcode, amount, unit };
              return closeIf(kitchen.stockUp([{ ...draft, scan }]));
            }}
          />
        </Dialog>
      )}
      {dialog?.kind === 'waste' && (
        <Dialog title="Wegwerf-Statistik" onClose={close}>
          <WastePanel food={kitchen.food} today={today} />
        </Dialog>
      )}
      {dialog?.kind === 'staples' && (
        <Dialog title="Grundvorrat" onClose={close}>
          <StaplesPanel
            staples={staples}
            stock={stock}
            failure={kitchen.notice?.undo ? undefined : kitchen.notice?.text}
            onSave={kitchen.saveStaple}
            onRemove={kitchen.removeStaple}
          />
        </Dialog>
      )}
      {dialog?.kind === 'bought' && (
        <Dialog title="In den Vorrat" onClose={close}>
          <ReceiptReview
            intro={BOUGHT_INTRO}
            items={toReceiptItems(dialog.entries)}
            today={today}
            onSave={(drafts: FoodDraft[]) => closeIf(kitchen.stockUp(drafts, dialog.entries))}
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
            onSave={(draft) => closeIf(kitchen.saveFood(draft, dialog.item?.id))}
            onFinish={(outcome) => {
              if (dialog.item) kitchen.finishFood(dialog.item, outcome);
              close();
            }}
            onOpen={() => {
              if (dialog.item) kitchen.openFood(dialog.item, today);
              close();
            }}
            onFreeze={() => {
              if (dialog.item) kitchen.freeze(dialog.item, today);
              close();
            }}
            onThaw={() => {
              if (dialog.item) kitchen.thaw(dialog.item, today);
              close();
            }}
          />
        </Dialog>
      )}
      {openedRecipe && (
        <Dialog title={openedRecipe.recipe.name} onClose={close}>
          <RecipeDetail
            recipe={openedRecipe}
            today={today}
            stock={stock}
            shopping={shopping}
            meals={meals}
            failure={kitchen.notice?.undo ? undefined : kitchen.notice?.text}
            onShop={kitchen.shopFor}
            onPlan={(date, planned) => kitchen.planMeal(date, planned ? openedRecipe.recipe : null)}
            onCook={() => setDialog({ kind: 'cook', recipe: openedRecipe })}
            onEdit={() => setDialog({ kind: 'recipeForm', recipe: openedRecipe.recipe })}
            onDelete={() => {
              kitchen.deleteRecipe(openedRecipe.recipe);
              close();
            }}
          />
        </Dialog>
      )}
      {dialog?.kind === 'cook' && (
        <Dialog title={`${dialog.recipe.recipe.name} gekocht`} onClose={close}>
          <CookForm
            recipe={dialog.recipe}
            today={today}
            onSave={(usages, leftover) => {
              const { recipe } = dialog.recipe;
              // The meal of today, or else the next one planned with this recipe.
              const date = weekFrom(today).find(
                (day) => meals.get(day)?.recipe.id === recipe.id && !cooked.has(day),
              );
              const meal = kitchen.plan.find((planned) => planned.id === date);
              return closeIf(kitchen.cook(recipe, usages, meal, leftover));
            }}
          />
        </Dialog>
      )}
      {dialog?.kind === 'recipeImport' && (
        <Dialog title="Rezept aus dem Internet" onClose={close}>
          <RecipeImport onRecipe={(draft) => setDialog({ kind: 'recipeForm', draft })} />
        </Dialog>
      )}
      {dialog?.kind === 'recipeForm' && (
        <Dialog title={dialog.recipe ? 'Rezept ändern' : 'Neues Rezept'} onClose={close}>
          <RecipeForm
            recipe={dialog.recipe}
            draft={dialog.draft}
            intro={dialog.draft && IMPORT_INTRO}
            onSave={(draft) =>
              closeIf(
                dialog.recipe
                  ? kitchen.changeRecipe({ ...dialog.recipe, ...draft })
                  : kitchen.addRecipe(draft),
              )
            }
          />
        </Dialog>
      )}
      {dialog?.kind === 'sync' && (
        <Dialog title="Geräte abgleichen" onClose={close}>
          <SyncPanel
            state={syncState}
            onConnect={syncing.connect}
            onSync={() => void syncing.sync()}
            onDisconnect={() => {
              // The daily job would otherwise go on with food that this device no longer updates.
              void reminders.disable();
              syncing.disconnect();
            }}
          />
        </Dialog>
      )}
      {dialog?.kind === 'reminders' && (
        <Dialog title="Erinnerungen" onClose={close}>
          <ReminderPanel
            state={reminderState}
            hasSync={syncState.repo !== undefined}
            onOpenSync={() => setDialog({ kind: 'sync' })}
            onRefresh={reminders.refresh}
            onEnable={reminders.enable}
            onDisable={reminders.disable}
            onLeadDays={reminders.changeLeadDays}
          />
        </Dialog>
      )}
      {dialog?.kind === 'settings' && (
        <Dialog title="Einstellungen" onClose={close}>
          <button type="button" className="recipe-card" onClick={() => setDialog({ kind: 'sync' })}>
            <b>Geräte abgleichen</b>
            <span className="muted">{syncSummary(syncState)}</span>
          </button>
          <button
            type="button"
            className="recipe-card"
            onClick={() => setDialog({ kind: 'reminders' })}
          >
            <b>Erinnerungen</b>
            <span className="muted">{reminderSummary(reminderState)}</span>
          </button>
          <h3>Aussehen</h3>
          <AppearancePicker appearance={appearance} dark={dark} onChange={change} />
        </Dialog>
      )}
      <div role="status">
        {kitchen.notice && !dialog && (
          <Toast notice={kitchen.notice} onUndo={kitchen.undo} onDismiss={kitchen.dismissNotice} />
        )}
      </div>
    </div>
  );
}
