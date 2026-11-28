import { describe, it, expect } from 'vitest';
import { addDays, dateKey, parseDate, weekStart } from '../src/utils/dates';
import {
  authSchema,
  householdSchema,
  ingredientSchema,
  manualItemSchema,
  recipeSchema,
} from '../src/lib/validation';
const id = 'c40fe405-6d16-448c-9aa2-4205292d437b';
describe('local calendar weeks', () => {
  it('starts weeks on Monday including Sundays', () => {
    expect(weekStart(new Date(2026, 10, 29, 0))).toBe('2026-11-23');
    expect(weekStart(new Date(2026, 10, 30, 23))).toBe('2026-11-30');
  });
  it('crosses month/year/leap boundaries', () => {
    expect(addDays('2026-12-28', 7)).toBe('2027-01-04');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-03-29', 1)).toBe('2026-03-30');
  });
  it('round trips local dates and rejects invalid calendar input', () => {
    expect(dateKey(parseDate('2026-11-28'))).toBe('2026-11-28');
    expect(() => parseDate('2026-02-30')).toThrow();
    expect(() => parseDate('garbage')).toThrow();
  });
});
describe('form validation', () => {
  const valid = {
    title: 'Soup',
    description: '',
    category_id: id,
    default_servings: 2,
    instructions: '',
    prep_minutes: null,
    is_favorite: false,
    ingredients: [{ ingredient_id: id, quantity: 1, unit: 'cup' }],
  };
  it('accepts normalized recipes', () =>
    expect(recipeSchema.parse({ ...valid, title: ' Soup ' }).title).toBe('Soup'));
  it('rejects empty ingredients, bad numbers and unknown units', () => {
    expect(recipeSchema.safeParse({ ...valid, ingredients: [] }).success).toBe(false);
    expect(recipeSchema.safeParse({ ...valid, default_servings: 0 }).success).toBe(false);
    expect(
      recipeSchema.safeParse({
        ...valid,
        ingredients: [{ ingredient_id: id, quantity: Infinity, unit: 'oz' }],
      }).success,
    ).toBe(false);
  });
  it('rejects duplicate ingredient/unit rows', () =>
    expect(
      recipeSchema.safeParse({
        ...valid,
        ingredients: [valid.ingredients[0], valid.ingredients[0]],
      }).success,
    ).toBe(false));
  it('validates auth, household, reusable ingredients and manual items', () => {
    expect(authSchema.safeParse({ email: 'bad', password: '123', display_name: '' }).success).toBe(
      false,
    );
    expect(householdSchema.safeParse('  ').success).toBe(false);
    expect(
      ingredientSchema.safeParse({ name: 'Rice', grocery_category_id: id, default_unit: 'g' })
        .success,
    ).toBe(true);
    expect(
      manualItemSchema.safeParse({ name: 'Milk', quantity: -1, unit: 'l', grocery_category_id: id })
        .success,
    ).toBe(false);
  });
});
