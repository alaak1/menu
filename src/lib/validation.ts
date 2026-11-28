import { z } from 'zod';
import { UNITS } from '../types/models';
const amount = z.number().finite().positive().max(1000000);
export const authSchema = z.object({
  email: z.string().trim().pipe(z.email('Enter a valid email')),
  password: z.string().min(8, 'Use at least 8 characters').max(128),
  display_name: z.string().trim().max(100),
});
export const loginSchema = authSchema.extend({
  password: z.string().min(1, 'Enter your password').max(128),
});
export const recipeSchema = z
  .object({
    title: z.string().trim().min(1, 'Give your recipe a name').max(120),
    description: z.string().trim().max(2000),
    category_id: z.uuid('Choose a category'),
    default_servings: z.number().finite().positive().max(1000),
    instructions: z.string().max(20000),
    prep_minutes: z.number().int().min(1).max(10080).nullable(),
    is_favorite: z.boolean(),
    ingredients: z
      .array(
        z.object({
          ingredient_id: z.uuid('Choose an ingredient'),
          quantity: amount,
          unit: z.enum(UNITS),
        }),
      )
      .min(1, 'Add an ingredient')
      .max(100),
  })
  .superRefine((value, context) => {
    const seen = new Set<string>();
    value.ingredients.forEach((row, i) => {
      const key = `${row.ingredient_id}:${row.unit}`;
      if (seen.has(key))
        context.addIssue({
          code: 'custom',
          message: 'Combine duplicate ingredient rows with the same unit',
          path: ['ingredients', i, 'ingredient_id'],
        });
      seen.add(key);
    });
  });
export type RecipeValues = z.infer<typeof recipeSchema>;
export const ingredientSchema = z.object({
  name: z.string().trim().min(1).max(100),
  grocery_category_id: z.uuid(),
  default_unit: z.enum(UNITS),
});
export const manualItemSchema = z.object({
  name: z.string().trim().min(1, 'Enter an item name').max(100),
  quantity: amount,
  unit: z.enum(UNITS),
  grocery_category_id: z.uuid('Choose a grocery category'),
});
export const householdSchema = z.string().trim().min(1, 'Enter a household name').max(80);
