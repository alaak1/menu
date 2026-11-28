import type {
  Catalog,
  GroceryState,
  ManualGroceryItem,
  PlannedMeal,
  Unit,
} from '../../types/models';
export type BaseUnit = 'g' | 'ml' | 'piece' | 'pack';
const conversions: Record<Unit, { unit: BaseUnit; factor: number }> = {
  g: { unit: 'g', factor: 1 },
  kg: { unit: 'g', factor: 1000 },
  ml: { unit: 'ml', factor: 1 },
  l: { unit: 'ml', factor: 1000 },
  cup: { unit: 'ml', factor: 240 },
  tbsp: { unit: 'ml', factor: 15 },
  tsp: { unit: 'ml', factor: 5 },
  piece: { unit: 'piece', factor: 1 },
  pack: { unit: 'pack', factor: 1 },
};
export function positive(value: number): number {
  if (!Number.isFinite(value) || value <= 0)
    throw new Error('Quantity and servings must be finite and positive');
  return value;
}
export function convert(quantity: number, from: Unit, to: Unit): number {
  positive(quantity);
  const a = conversions[from],
    b = conversions[to];
  if (a.unit !== b.unit) throw new Error(`Cannot convert ${from} to ${to}`);
  return (quantity * a.factor) / b.factor;
}
export function scaleServings(quantity: number, defaults: number, selected: number): number {
  return (positive(quantity) * positive(selected)) / positive(defaults);
}
export interface GroceryLine {
  key: string;
  name: string;
  categoryId: string;
  quantity: number;
  unit: Unit;
  purchased: boolean;
  source: 'recipe' | 'manual';
  ingredientId?: string;
  manualId?: string;
}
export const stateKey = (ingredientId: string, unit: Unit) => `${ingredientId}:${unit}`;
export function generateGroceries(
  catalog: Catalog,
  meals: PlannedMeal[],
  states: GroceryState[],
  manual: ManualGroceryItem[],
): GroceryLine[] {
  const foods = new Map(catalog.foods.map((f) => [f.id, f]));
  const ingredients = new Map(catalog.ingredients.map((i) => [i.id, i]));
  const purchased = new Map(states.map((s) => [stateKey(s.ingredient_id, s.unit), s.purchased]));
  const byFood = new Map<string, Catalog['recipeIngredients']>();
  for (const row of catalog.recipeIngredients)
    byFood.set(row.food_item_id, [...(byFood.get(row.food_item_id) ?? []), row]);
  const result = new Map<string, GroceryLine>();
  for (const meal of meals) {
    const food = foods.get(meal.food_item_id);
    if (!food) throw new Error('A planned recipe is missing. Refresh the household.');
    for (const row of byFood.get(food.id) ?? []) {
      const ingredient = ingredients.get(row.ingredient_id);
      if (!ingredient) throw new Error('A recipe ingredient is missing. Refresh the household.');
      const conversion = conversions[row.unit];
      const quantity =
        scaleServings(row.quantity, food.default_servings, meal.servings) * conversion.factor;
      const key = stateKey(ingredient.id, conversion.unit);
      const old = result.get(key);
      if (old) old.quantity += quantity;
      else
        result.set(key, {
          key,
          name: ingredient.name,
          categoryId: ingredient.grocery_category_id,
          quantity,
          unit: conversion.unit,
          purchased: purchased.get(key) ?? false,
          source: 'recipe',
          ingredientId: ingredient.id,
        });
    }
  }
  // Never fold manual items into generated items, even when their names match.
  const lines: GroceryLine[] = [
    ...result.values(),
    ...manual.map((m) => ({
      key: `manual:${m.id}`,
      manualId: m.id,
      name: m.name,
      categoryId: m.grocery_category_id,
      quantity: positive(m.quantity),
      unit: m.unit,
      purchased: m.purchased,
      source: 'manual' as const,
    })),
  ];
  return lines.sort(
    (a, b) => a.categoryId.localeCompare(b.categoryId) || a.name.localeCompare(b.name),
  );
}
export function formatQuantity(quantity: number, unit: Unit): string {
  if (unit === 'g' && quantity >= 1000) return `${Number((quantity / 1000).toFixed(3))} kg`;
  if (unit === 'ml' && quantity >= 1000) return `${Number((quantity / 1000).toFixed(3))} l`;
  return `${Number(quantity.toFixed(3))} ${unit}`;
}
export function groceryText(
  lines: GroceryLine[],
  categories: Catalog['groceryCategories'],
  label: string,
): string {
  const groups = categories
    .map((c) => ({ name: c.name, lines: lines.filter((l) => l.categoryId === c.id) }))
    .filter((g) => g.lines.length);
  return `Home Menu · ${label}\n\n${groups.map((g) => `${g.name}\n${g.lines.map((l) => `${l.purchased ? '[x]' : '[ ]'} ${l.name} — ${formatQuantity(l.quantity, l.unit)}`).join('\n')}`).join('\n\n')}`;
}
