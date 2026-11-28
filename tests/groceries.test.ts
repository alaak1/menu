import { describe, it, expect } from 'vitest';
import {
  convert,
  formatQuantity,
  generateGroceries,
  groceryText,
  scaleServings,
} from '../src/features/groceries/aggregation';
import type {
  Catalog,
  FoodItem,
  GroceryState,
  Ingredient,
  ManualGroceryItem,
  PlannedMeal,
  RecipeIngredient,
} from '../src/types/models';
const stamp = { created_at: '', updated_at: '', household_id: 'h' };
const food = (id: string, servings = 1): FoodItem => ({
  ...stamp,
  id,
  title: id,
  description: '',
  category_id: 'c',
  default_servings: servings,
  instructions: '',
  prep_minutes: null,
  is_favorite: false,
  image_path: null,
});
const ingredient = (id: string): Ingredient => ({
  ...stamp,
  id,
  name: id,
  name_key: id,
  grocery_category_id: 'produce',
  default_unit: 'g',
});
const row = (
  foodId: string,
  ingredientId: string,
  quantity: number,
  unit: RecipeIngredient['unit'] = 'g',
): RecipeIngredient => ({
  ...stamp,
  id: `${foodId}-${ingredientId}-${unit}`,
  food_item_id: foodId,
  ingredient_id: ingredientId,
  quantity,
  unit,
});
const meal = (id: string, foodId: string, servings = 1): PlannedMeal => ({
  ...stamp,
  id,
  weekly_plan_id: 'w',
  food_item_id: foodId,
  day_index: 0,
  slot: 'dinner',
  servings,
});
const catalog: Catalog = {
  foods: [food('rice'), food('salad')],
  categories: [],
  groceryCategories: [{ ...stamp, id: 'produce', name: 'Produce', name_key: 'produce' }],
  ingredients: [ingredient('chicken'), ingredient('rice'), ingredient('lettuce')],
  recipeIngredients: [
    row('rice', 'chicken', 300),
    row('rice', 'rice', 150),
    row('salad', 'chicken', 200),
    row('salad', 'lettuce', 100),
  ],
};
describe('grocery generation', () => {
  it('matches the repeated chicken/rice/salad example', () => {
    const lines = generateGroceries(
      catalog,
      [meal('1', 'rice'), meal('2', 'rice'), meal('3', 'salad')],
      [],
      [],
    );
    expect(Object.fromEntries(lines.map((l) => [l.name, l.quantity]))).toEqual({
      chicken: 800,
      rice: 300,
      lettuce: 100,
    });
  });
  it('scales each ingredient by selected versus default servings', () => {
    expect(scaleServings(300, 4, 6)).toBe(450);
    const c = { ...catalog, foods: [food('rice', 4)] };
    expect(
      generateGroceries(c, [meal('1', 'rice', 2)], [], []).find((l) => l.name === 'chicken')
        ?.quantity,
    ).toBe(150);
  });
  it('combines compatible units and keeps incompatible dimensions separate', () => {
    const c = {
      ...catalog,
      recipeIngredients: [
        row('rice', 'chicken', 0.5, 'kg'),
        row('salad', 'chicken', 250),
        row('salad', 'chicken', 1, 'piece'),
      ],
    };
    const lines = generateGroceries(c, [meal('1', 'rice'), meal('2', 'salad')], [], []);
    expect(lines.map((l) => [l.unit, l.quantity])).toEqual([
      ['g', 750],
      ['piece', 1],
    ]);
  });
  it('combines explicitly defined culinary volumes', () => {
    const c = {
      ...catalog,
      recipeIngredients: [
        row('rice', 'chicken', 1, 'cup'),
        row('salad', 'chicken', 2, 'tbsp'),
        row('salad', 'chicken', 3, 'tsp'),
      ],
    };
    expect(generateGroceries(c, [meal('1', 'rice'), meal('2', 'salad')], [], [])[0].quantity).toBe(
      285,
    );
  });
  it('never merges manual rows, even when the name matches', () => {
    const manual: ManualGroceryItem = {
      ...stamp,
      id: 'm',
      weekly_plan_id: 'w',
      name: 'chicken',
      grocery_category_id: 'produce',
      quantity: 2,
      unit: 'pack',
      purchased: true,
    };
    const lines = generateGroceries(catalog, [meal('1', 'rice')], [], [manual]);
    expect(lines.filter((l) => l.name === 'chicken')).toHaveLength(2);
    expect(lines.find((l) => l.manualId === 'm')).toMatchObject({
      quantity: 2,
      purchased: true,
      source: 'manual',
    });
    expect(generateGroceries(catalog, [], [], [manual])).toHaveLength(1);
  });
  it('restores state by ingredient and canonical unit independent of serving amount', () => {
    const state: GroceryState = {
      ...stamp,
      id: 's',
      weekly_plan_id: 'w',
      ingredient_id: 'chicken',
      unit: 'g',
      purchased: true,
    };
    expect(
      generateGroceries(catalog, [meal('1', 'rice', 3)], [state], []).find(
        (l) => l.name === 'chicken',
      ),
    ).toMatchObject({ quantity: 900, purchased: true });
  });
  it('handles an empty week', () => expect(generateGroceries(catalog, [], [], [])).toEqual([]));
  it('fails explicitly when a planned recipe is missing', () =>
    expect(() => generateGroceries(catalog, [meal('1', 'missing')], [], [])).toThrow('missing'));
  it('shares readable grouped text and formats scaled quantities', () => {
    expect(formatQuantity(1250, 'g')).toBe('1.25 kg');
    expect(formatQuantity(0.333333, 'piece')).toBe('0.333 piece');
    expect(
      groceryText(
        generateGroceries(catalog, [meal('1', 'salad')], [], []),
        catalog.groceryCategories,
        'this week',
      ),
    ).toContain('Produce\n[ ] chicken — 200 g');
  });
});
describe('units and serving calculations', () => {
  it.each([
    ['kg', 'g', 1000],
    ['l', 'ml', 1000],
    ['cup', 'ml', 240],
    ['tbsp', 'tsp', 3],
  ] as const)('converts %s to %s', (from, to, value) => expect(convert(1, from, to)).toBe(value));
  it.each([
    ['g', 'ml'],
    ['piece', 'pack'],
    ['kg', 'cup'],
  ] as const)('rejects %s to %s', (from, to) =>
    expect(() => convert(1, from, to)).toThrow('Cannot convert'),
  );
  it.each([0, -1, NaN, Infinity])('rejects invalid amount %s', (value) => {
    expect(() => scaleServings(value, 1, 1)).toThrow();
    expect(() => scaleServings(1, value, 1)).toThrow();
    expect(() => scaleServings(1, 1, value)).toThrow();
  });
});
