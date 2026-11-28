export const DEFAULT_FOOD_CATEGORIES = [
  'Breakfast',
  'Lunch',
  'Dinner',
  'Snacks',
  'Desserts',
  'Drinks',
];
export const DEFAULT_GROCERY_CATEGORIES = [
  'Produce',
  'Meat & seafood',
  'Dairy & eggs',
  'Bakery',
  'Pantry',
  'Frozen',
  'Other',
];
export function categoryOrder<T extends { name: string }>(
  categories: T[],
  defaults: string[],
): T[] {
  const rank = (name: string) => {
    const i = defaults.indexOf(name);
    return i < 0 ? defaults.length : i;
  };
  return categories.sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name));
}
