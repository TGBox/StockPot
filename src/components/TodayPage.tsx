import { useState } from 'react';
import { daysBetween, type IsoDate } from '../domain/dates';
import {
  expiryLabel,
  formatAmount,
  PLACE_LABELS,
  shortDaysLabel,
  splitByUrgency,
  urgencyOf,
  type FoodItem,
  type Outcome,
} from '../domain/food';
import { artFor } from '../domain/foodArt';
import { canOpen } from '../domain/opening';
import { readyLabel, type CheckedRecipe } from '../domain/recipes';
import type { ShoppingItem } from '../domain/shopping';
import { FoodArt } from './FoodArt';
import { FoodRow } from './FoodRow';
import { Icon } from './Icon';
import { RecipeCard } from './RecipeCard';

interface Props {
  stock: FoodItem[];
  today: IsoDate;
  /** Why syncing has stopped until someone helps. */
  syncProblem?: string;
  onSync: () => void;
  meal?: CheckedRecipe;
  mealCooked: boolean;
  /** Recipes that use up food which expires soon. */
  suggestions: CheckedRecipe[];
  shopping: ShoppingItem[];
  onAdd: () => void;
  onRecipe: (recipe: CheckedRecipe) => void;
  onCook: (recipe: CheckedRecipe) => void;
  onNavigate: (page: 'recipes' | 'shopping') => void;
  onEdit: (item: FoodItem) => void;
  onFinish: (item: FoodItem, outcome: Outcome) => void;
  onOpen: (item: FoodItem) => void;
  onSettings: () => void;
}

export function TodayPage({
  stock,
  today,
  syncProblem,
  onSync,
  meal,
  mealCooked,
  suggestions,
  shopping,
  onAdd,
  onRecipe,
  onCook,
  onNavigate,
  onEdit,
  onFinish,
  onOpen,
  onSettings,
}: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const { shelf, next } = splitByUrgency(stock, today);
  const selected = shelf.find((item) => item.id === selectedId) ?? shelf.at(0);

  return (
    <>
      <section className="wall">
        <div className="page-head">
          <h1>Das solltest du zuerst essen</h1>
          <button
            type="button"
            className="icon-button phone-only"
            aria-label="Einstellungen"
            onClick={onSettings}
          >
            <Icon name="settings" />
          </button>
        </div>
        {selected ? (
          <>
            <ul className="shelf">
              {shelf.map((item) => {
                const days = daysBetween(today, item.bestBefore);
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-pressed={item === selected}
                      aria-label={`${item.name}, ${expiryLabel(item, today)}`}
                      onClick={() => setSelectedId(item.id)}
                    >
                      <FoodArt art={artFor(item.name)} />
                      <span className={urgencyOf(days) === 'now' ? 'tag hot' : 'tag'}>
                        {shortDaysLabel(days)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <div className="pick">
              <div>
                <h2>{selected.name}</h2>
                <p className="muted">
                  {formatAmount(selected)} im {PLACE_LABELS[selected.place]},{' '}
                  {expiryLabel(selected, today)}
                </p>
              </div>
              <div className="actions">
                {canOpen(selected) && (
                  <button
                    type="button"
                    className="button secondary wide-action"
                    onClick={() => onOpen(selected)}
                  >
                    Geöffnet
                  </button>
                )}
                <button type="button" className="button" onClick={() => onFinish(selected, 'used')}>
                  Aufgebraucht
                </button>
                <button
                  type="button"
                  className="button secondary"
                  onClick={() => onFinish(selected, 'wasted')}
                >
                  Weggeworfen
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="pick">
            <p>
              {stock.length
                ? 'In den nächsten zwei Wochen läuft nichts ab.'
                : 'Dein Vorrat ist noch leer. Trag ein, was in Kühlschrank und Vorratsschrank liegt.'}
            </p>
            <button type="button" className="button" onClick={onAdd}>
              Lebensmittel eintragen
            </button>
          </div>
        )}
      </section>
      <div className="content today-sections">
        {syncProblem && (
          <section className="error sync-problem" role="alert">
            <p>{syncProblem}</p>
            <button type="button" className="button secondary start" onClick={onSync}>
              Abgleich öffnen
            </button>
          </section>
        )}
        <section>
          <h2>Heute geplant</h2>
          {meal ? (
            <>
              <RecipeCard
                recipe={meal}
                detail={mealCooked ? 'Schon gekocht' : readyLabel(meal)}
                onOpen={onRecipe}
              />
              {!mealCooked && (
                <button type="button" className="button start" onClick={() => onCook(meal)}>
                  Gekocht
                </button>
              )}
            </>
          ) : (
            <>
              <p className="muted">Für heute ist noch nichts geplant.</p>
              <button
                type="button"
                className="button secondary start"
                onClick={() => onNavigate('recipes')}
              >
                Rezept aussuchen
              </button>
            </>
          )}
        </section>
        {suggestions.length > 0 && (
          <section>
            <h2>Damit nichts schlecht wird</h2>
            <ul className="recipe-list">
              {suggestions.map((recipe) => (
                <li key={recipe.recipe.id}>
                  <RecipeCard
                    recipe={recipe}
                    detail={`Verbraucht ${recipe.rescues.join(', ')}. ${readyLabel(recipe)}`}
                    onOpen={onRecipe}
                  />
                </li>
              ))}
            </ul>
          </section>
        )}
        {shopping.length > 0 && (
          <section>
            <h2>Beim nächsten Einkauf</h2>
            <p>{shopping.map((item) => item.name).join(', ')}</p>
            <button
              type="button"
              className="button secondary start"
              onClick={() => onNavigate('shopping')}
            >
              Einkaufsliste öffnen
            </button>
          </section>
        )}
        {next.length > 0 && (
          <section>
            <h2>Danach an der Reihe</h2>
            <ul className="food-list">
              {next.map((item) => (
                <FoodRow key={item.id} item={item} today={today} onEdit={onEdit} />
              ))}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}
