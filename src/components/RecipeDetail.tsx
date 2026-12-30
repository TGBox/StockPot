import { dayLabel, type IsoDate } from '../domain/dates';
import { formatQuantity, isSameFood } from '../domain/ingredients';
import { sourceOf, weekFrom, type CheckedRecipe } from '../domain/recipes';
import { findGaps, type ShoppingItem } from '../domain/shopping';
import type { FoodItem } from '../domain/food';
import type { ShoppingGaps } from '../domain/shopping';

interface Props {
  recipe: CheckedRecipe;
  today: IsoDate;
  stock: FoodItem[];
  shopping: ShoppingItem[];
  /** The planned recipe of each day. */
  meals: Map<IsoDate, CheckedRecipe>;
  /** Why the last change could not be stored. */
  failure?: string;
  onShop: (gaps: ShoppingGaps) => void;
  onPlan: (date: IsoDate, planned: boolean) => void;
  onCook: () => void;
  onEdit: () => void;
  onDelete: () => void;
}

export function RecipeDetail(props: Props) {
  const { recipe: checked, today, stock, shopping, meals } = props;
  const { recipe, ingredients } = checked;
  const gaps = findGaps(recipe.ingredients, stock, shopping, recipe.name);
  const source = sourceOf(recipe);
  const missing = gaps.add.length + gaps.raise.length;

  return (
    <>
      <p className="muted">
        {recipe.minutes} Minuten,{' '}
        {recipe.portions === 1 ? '1 Portion' : `${recipe.portions} Portionen`}
      </p>
      <ul className="ingredients">
        {ingredients.map(({ ingredient, availability: { state, food } }, index) => {
          const listed = shopping.some((item) => isSameFood(ingredient.name, item.name));
          return (
            <li key={index}>
              <span>
                <b>{ingredient.name}</b> {formatQuantity(ingredient)}
                {food[0] && <small>Im Vorrat: {food.map((item) => item.name).join(', ')}</small>}
              </span>
              {state === 'there' ? (
                <span className="muted">da</span>
              ) : listed ? (
                <span className="muted">auf der Liste</span>
              ) : (
                <span className="warn">{state === 'short' ? 'zu wenig' : 'fehlt'}</span>
              )}
            </li>
          );
        })}
      </ul>
      {missing > 0 && (
        <button type="button" className="button" onClick={() => props.onShop(gaps)}>
          {missing === 1 ? '1 fehlende Zutat' : `${missing} fehlende Zutaten`} auf die Einkaufsliste
        </button>
      )}
      {props.failure && (
        <p className="error" role="alert">
          {props.failure}
        </p>
      )}
      <section>
        <h3>Für welchen Tag?</h3>
        <div className="days">
          {weekFrom(today).map((date) => {
            const other = meals.get(date);
            const planned = other?.recipe.id === recipe.id;
            const label = dayLabel(date, today);
            return (
              <button
                key={date}
                type="button"
                className="chip"
                aria-pressed={planned}
                aria-label={other && !planned ? `${label}, ersetzt ${other.recipe.name}` : label}
                onClick={() => props.onPlan(date, !planned)}
              >
                {label}
              </button>
            );
          })}
        </div>
      </section>
      {recipe.steps && <p className="steps">{recipe.steps}</p>}
      {source && (
        <a className="source-link" href={source.href} target="_blank" rel="noreferrer">
          Zum Original bei {source.hostname.replace(/^www\./, '')}
        </a>
      )}
      <button type="button" className="button" onClick={props.onCook}>
        Gekocht
      </button>
      <div className="actions">
        <button type="button" className="button secondary" onClick={props.onEdit}>
          Ändern
        </button>
        <button type="button" className="button secondary" onClick={props.onDelete}>
          Löschen
        </button>
      </div>
    </>
  );
}
