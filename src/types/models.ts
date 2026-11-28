export const UNITS = ['g', 'kg', 'ml', 'l', 'piece', 'cup', 'tbsp', 'tsp', 'pack'] as const;
export type Unit = (typeof UNITS)[number];
export const SLOTS = ['breakfast', 'lunch', 'dinner', 'snacks'] as const;
export type MealSlot = (typeof SLOTS)[number];
export type Role = 'owner' | 'member';
export interface Stamp {
  id: string;
  created_at: string;
  updated_at: string;
}
export interface Scoped extends Stamp {
  household_id: string;
}
export interface Profile extends Stamp {
  display_name: string;
}
export interface Household extends Stamp {
  name: string;
  owner_id: string;
}
export interface Member extends Scoped {
  user_id: string;
  role: Role;
}
export interface Invitation extends Scoped {
  token_hash: string;
  invited_email: string | null;
  expires_at: string;
  used_by: string | null;
  used_at: string | null;
  revoked_at: string | null;
}
export interface Category extends Scoped {
  name: string;
  name_key: string;
}
export interface Ingredient extends Category {
  grocery_category_id: string;
  default_unit: Unit;
}
export interface FoodItem extends Scoped {
  category_id: string;
  title: string;
  description: string;
  default_servings: number;
  instructions: string;
  prep_minutes: number | null;
  is_favorite: boolean;
  image_path: string | null;
}
export interface RecipeIngredient extends Scoped {
  food_item_id: string;
  ingredient_id: string;
  quantity: number;
  unit: Unit;
}
export interface WeeklyPlan extends Scoped {
  week_start: string;
}
export interface PlannedMeal extends Scoped {
  weekly_plan_id: string;
  food_item_id: string;
  day_index: number;
  slot: MealSlot;
  servings: number;
}
export interface GroceryState extends Scoped {
  weekly_plan_id: string;
  ingredient_id: string;
  unit: Unit;
  purchased: boolean;
}
export interface ManualGroceryItem extends Scoped {
  weekly_plan_id: string;
  grocery_category_id: string;
  name: string;
  quantity: number;
  unit: Unit;
  purchased: boolean;
}
export interface CleanupItem extends Scoped {
  path: string;
}
export interface Catalog {
  foods: FoodItem[];
  categories: Category[];
  groceryCategories: Category[];
  ingredients: Ingredient[];
  recipeIngredients: RecipeIngredient[];
}
export interface MenuPage {
  foods: FoodItem[];
  total: number;
  catalog_total: number;
  page: number;
  page_size: number;
  page_count: number;
}
export interface MenuFilters {
  search: string;
  category: string;
  favorites: boolean;
}
export interface WeekData {
  plan: WeeklyPlan | null;
  meals: PlannedMeal[];
  states: GroceryState[];
  manual: ManualGroceryItem[];
}
