import { FOOD_ART, type FoodArtId } from '../domain/foodArt';

export function FoodArt({ art }: { art: FoodArtId }) {
  return (
    <svg className="food-art" viewBox="0 0 64 64" aria-hidden="true">
      {FOOD_ART[art].map(([path, color]) => (
        <path key={path} d={path} fill={color} />
      ))}
    </svg>
  );
}
