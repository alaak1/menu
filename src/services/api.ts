import { client, unwrap, check } from '../lib/supabase';
import type { Catalog, WeekData, MealSlot, Unit, MenuPage, MenuFilters } from '../types/models';
import type { RecipeValues } from '../lib/validation';
import {
  categoryOrder,
  DEFAULT_FOOD_CATEGORIES,
  DEFAULT_GROCERY_CATEGORIES,
} from '../constants/categories';
// PostgREST commonly caps responses at 1,000 rows. Never silently truncate ingredients.
async function pages<T>(
  load: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const all: T[] = [];
  const size = 500;
  for (let from = 0; ; from += size) {
    const batch = unwrap(await load(from, from + size - 1));
    all.push(...batch);
    if (batch.length < size) return all;
  }
}
export const api = {
  async menuPage(
    h: string,
    page: number,
    filters: MenuFilters,
    signal?: AbortSignal,
  ): Promise<MenuPage> {
    const request = client().rpc('get_menu_page', {
      p_household: h,
      p_page: page,
      p_search: filters.search,
      p_category: filters.category === 'all' ? undefined : filters.category,
      p_favorites: filters.favorites,
    });
    return unwrap(await (signal ? request.abortSignal(signal) : request)) as unknown as MenuPage;
  },
  async menuCategories(h: string) {
    const categories = await pages((from, to) =>
      client()
        .from('food_categories')
        .select('*')
        .eq('household_id', h)
        .order('created_at')
        .order('id')
        .range(from, to),
    );
    return categoryOrder(categories, DEFAULT_FOOD_CATEGORIES);
  },
  async foodDetail(h: string, id: string): Promise<Catalog> {
    const db = client();
    const result = await db
      .from('food_items')
      .select('*')
      .eq('household_id', h)
      .eq('id', id)
      .maybeSingle();
    check(result);
    if (!result.data)
      return {
        foods: [],
        categories: [],
        groceryCategories: [],
        ingredients: [],
        recipeIngredients: [],
      };
    const food = result.data;
    const recipeIngredients = await pages((from, to) =>
      db
        .from('food_item_ingredients')
        .select('*')
        .eq('household_id', h)
        .eq('food_item_id', id)
        .order('id')
        .range(from, to),
    );
    const ingredientIds = [...new Set(recipeIngredients.map((row) => row.ingredient_id))];
    const [categories, ingredients] = await Promise.all([
      db.from('food_categories').select('*').eq('household_id', h).eq('id', food.category_id),
      ingredientIds.length
        ? db.from('ingredients').select('*').eq('household_id', h).in('id', ingredientIds)
        : Promise.resolve({ data: [], error: null }),
    ]);
    return {
      foods: [food],
      categories: unwrap(categories),
      groceryCategories: [],
      ingredients: unwrap(ingredients),
      recipeIngredients,
    };
  },
  async households() {
    return unwrap(await client().from('households').select('*').order('created_at'));
  },
  async catalog(h: string): Promise<Catalog> {
    const db = client();
    const [foods, categories, groceryCategories, ingredients, recipeIngredients] =
      await Promise.all([
        pages((from, to) =>
          db
            .from('food_items')
            .select('*')
            .eq('household_id', h)
            .order('created_at', { ascending: false })
            .order('id')
            .range(from, to),
        ),
        pages((from, to) =>
          db
            .from('food_categories')
            .select('*')
            .eq('household_id', h)
            .order('created_at')
            .order('id')
            .range(from, to),
        ),
        pages((from, to) =>
          db
            .from('grocery_categories')
            .select('*')
            .eq('household_id', h)
            .order('created_at')
            .order('id')
            .range(from, to),
        ),
        pages((from, to) =>
          db
            .from('ingredients')
            .select('*')
            .eq('household_id', h)
            .order('name')
            .order('id')
            .range(from, to),
        ),
        pages((from, to) =>
          db
            .from('food_item_ingredients')
            .select('*')
            .eq('household_id', h)
            .order('id')
            .range(from, to),
        ),
      ]);
    return {
      foods,
      categories: categoryOrder(categories, DEFAULT_FOOD_CATEGORIES),
      groceryCategories: categoryOrder(groceryCategories, DEFAULT_GROCERY_CATEGORIES),
      ingredients,
      recipeIngredients,
    };
  },
  async week(h: string, week: string): Promise<WeekData> {
    const db = client();
    const result = await db
      .from('weekly_plans')
      .select('*')
      .eq('household_id', h)
      .eq('week_start', week)
      .maybeSingle();
    check(result);
    if (!result.data) return { plan: null, meals: [], states: [], manual: [] };
    const plan = result.data;
    const [meals, states, manual] = await Promise.all([
      pages((from, to) =>
        db
          .from('planned_meals')
          .select('*')
          .eq('household_id', h)
          .eq('weekly_plan_id', plan.id)
          .order('created_at')
          .order('id')
          .range(from, to),
      ),
      pages((from, to) =>
        db
          .from('grocery_item_states')
          .select('*')
          .eq('household_id', h)
          .eq('weekly_plan_id', plan.id)
          .order('id')
          .range(from, to),
      ),
      pages((from, to) =>
        db
          .from('manual_grocery_items')
          .select('*')
          .eq('household_id', h)
          .eq('weekly_plan_id', plan.id)
          .order('id')
          .range(from, to),
      ),
    ]);
    return { plan, meals, states, manual };
  },
  async ensureWeek(h: string, week: string) {
    return unwrap(await client().rpc('ensure_week', { p_household: h, p_week: week }));
  },
  async saveRecipe(h: string, id: string, values: RecipeValues, imagePath: string | null) {
    const { ingredients, ...recipe } = values;
    return unwrap(
      await client().rpc('save_recipe', {
        p_recipe: { ...recipe, id, household_id: h, image_path: imagePath },
        p_ingredients: ingredients,
      }),
    );
  },
  async addIngredient(h: string, name: string, category: string, unit: Unit) {
    const db = client();
    const result = await db
      .from('ingredients')
      .insert({
        household_id: h,
        name: name.trim(),
        grocery_category_id: category,
        default_unit: unit,
      })
      .select()
      .single();
    if (result.error?.code === '23505')
      return unwrap(
        await db
          .from('ingredients')
          .select('*')
          .eq('household_id', h)
          .eq('name_key', name.trim().toLowerCase())
          .single(),
      );
    return unwrap(result);
  },
  async addMeal(
    h: string,
    week: string,
    foodId: string,
    day: number,
    slot: MealSlot,
    servings: number,
  ) {
    const plan = await api.ensureWeek(h, week);
    check(
      await client().from('planned_meals').insert({
        household_id: h,
        weekly_plan_id: plan,
        food_item_id: foodId,
        day_index: day,
        slot,
        servings,
      }),
    );
  },
  async members(h: string) {
    const members = unwrap(
      await client().from('household_members').select('*').eq('household_id', h),
    );
    if (!members.length) return [];
    const profiles = unwrap(
      await client()
        .from('profiles')
        .select('*')
        .in(
          'id',
          members.map((m) => m.user_id),
        ),
    );
    return members.map((m) => ({
      ...m,
      display_name: profiles.find((p) => p.id === m.user_id)?.display_name || 'Household member',
    }));
  },
  async cleanup(h: string) {
    const db = client();
    const items = unwrap(await db.from('storage_cleanup_queue').select('*').eq('household_id', h));
    for (const item of items) {
      const refs = unwrap(
        await db
          .from('food_items')
          .select('id')
          .eq('household_id', h)
          .eq('image_path', item.path)
          .limit(1),
      );
      if (!refs.length) check(await db.storage.from('food-images').remove([item.path]));
      check(
        await db.from('storage_cleanup_queue').delete().eq('id', item.id).eq('household_id', h),
      );
    }
  },
};
