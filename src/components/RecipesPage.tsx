import { dayLabel, type IsoDate } from '../domain/dates';
import { readyLabel, SAMPLE_RECIPES, weekFrom, type CheckedRecipe } from '../domain/recipes';
import type { ShoppingGaps } from '../domain/shopping';
import { Icon } from './Icon';
import { RecipeCard } from './RecipeCard';

interface Props {
  today: IsoDate;
  /** Sorted, the most useful first. */
  recipes: CheckedRecipe[];
  meals: Map<IsoDate, CheckedRecipe>;
  /** Days whose meal was already cooked. */
  cooked: Set<IsoDate>;
  /** What the planned meals still need. */
  gaps: ShoppingGaps;
  /** Opens the suggestion for the days that are still free. */
  onSuggest: () => void;
  onNew: () => void;
  onImport: () => void;
  onSamples: () => void;
  onRecipe: (recipe: CheckedRecipe) => void;
  onUnplan: (date: IsoDate) => void;
  onShop: (gaps: ShoppingGaps) => void;
}

export function RecipesPage(props: Props) {
  const { today, recipes, meals, gaps, onRecipe } = props;
  const missing = gaps.add.length + gaps.raise.length;
  return (
    <div className="content">
      <div className="page-head">
        <h1>Rezepte</h1>
        <button type="button" className="button" onClick={props.onNew}>
          Neues Rezept
        </button>
      </div>
      <button type="button" className="button secondary start" onClick={props.onImport}>
        Rezept aus dem Internet
      </button>
      {recipes.length === 0 ? (
        <section className="section">
          <p>
            Hier sammelst du deine Rezepte. StockPot zeigt dir, was davon schon im Vorrat ist, und
            setzt den Rest auf die Einkaufsliste.
          </p>
          <button type="button" className="button secondary" onClick={props.onSamples}>
            {SAMPLE_RECIPES.length} Beispielrezepte hinzufügen
          </button>
        </section>
      ) : (
        <>
          <section className="section">
            <h2>Deine nächsten sieben Tage</h2>
            <ul className="week">
              {weekFrom(today).map((date) => {
                const meal = meals.get(date);
                const day = dayLabel(date, today);
                return (
                  <li key={date}>
                    <span>{day}</span>
                    {meal ? (
                      <>
                        <button type="button" onClick={() => onRecipe(meal)}>
                          {meal.recipe.name}
                          {props.cooked.has(date) && <span className="muted"> gekocht</span>}
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label={`${day}: ${meal.recipe.name} aus dem Plan nehmen`}
                          onClick={() => props.onUnplan(date)}
                        >
                          <Icon name="close" />
                        </button>
                      </>
                    ) : (
                      <span className="muted">frei</span>
                    )}
                  </li>
                );
              })}
            </ul>
            {meals.size < 7 && (
              <button type="button" className="button secondary" onClick={props.onSuggest}>
                {meals.size === 0 ? 'Woche vorschlagen' : 'Freie Tage füllen'}
              </button>
            )}
            {meals.size === 0 ? (
              <p className="muted">Oder öffne ein Rezept und wähl selbst einen Tag dafür aus.</p>
            ) : missing > 0 ? (
              <button type="button" className="button" onClick={() => props.onShop(gaps)}>
                {missing === 1 ? '1 fehlende Zutat' : `${missing} fehlende Zutaten`} auf die
                Einkaufsliste
              </button>
            ) : (
              <p className="muted">Alles dafür ist da oder steht auf der Einkaufsliste.</p>
            )}
          </section>
          <section className="section">
            <h2>Gespeichert</h2>
            <ul className="recipe-list">
              {recipes.map((recipe) => (
                <li key={recipe.recipe.id}>
                  <RecipeCard
                    recipe={recipe}
                    detail={`${readyLabel(recipe)}, ${recipe.recipe.minutes} Minuten`}
                    onOpen={onRecipe}
                  />
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
