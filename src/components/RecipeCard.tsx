import type { CheckedRecipe } from '../domain/recipes';

interface Props {
  recipe: CheckedRecipe;
  detail: string;
  onOpen: (recipe: CheckedRecipe) => void;
}

export function RecipeCard({ recipe, detail, onOpen }: Props) {
  return (
    <button type="button" className="recipe-card" onClick={() => onOpen(recipe)}>
      <b>{recipe.recipe.name}</b>
      <span className="dots" aria-hidden="true">
        {recipe.ingredients.map((_, index) => (
          <i key={index} className={index < recipe.ready ? 'there' : undefined} />
        ))}
      </span>
      <span className="muted">{detail}</span>
    </button>
  );
}
