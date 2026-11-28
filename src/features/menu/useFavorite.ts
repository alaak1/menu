import { useMutation, useQueryClient } from '@tanstack/react-query';
import { client, check } from '../../lib/supabase';
import type { Catalog, FoodItem, MenuPage } from '../../types/models';

export function useFavorite() {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: async (food: FoodItem) =>
      check(
        await client()
          .from('food_items')
          .update({ is_favorite: !food.is_favorite })
          .eq('id', food.id)
          .eq('household_id', food.household_id),
      ),
    onMutate: async (food) => {
      const h = food.household_id;
      await Promise.all(
        ['catalog', 'menu', 'food'].map((key) => cache.cancelQueries({ queryKey: [key, h] })),
      );
      const catalogs = cache.getQueriesData<Catalog>({
        predicate: (q) =>
          (q.queryKey[0] === 'catalog' || q.queryKey[0] === 'food') && q.queryKey[1] === h,
      });
      const menus = cache.getQueriesData<MenuPage>({ queryKey: ['menu', h] });
      const toggle = (f: FoodItem) =>
        f.id === food.id ? { ...f, is_favorite: !f.is_favorite } : f;
      for (const [key, value] of catalogs)
        if (value) cache.setQueryData(key, { ...value, foods: value.foods.map(toggle) });
      for (const [key, value] of menus)
        if (value) cache.setQueryData(key, { ...value, foods: value.foods.map(toggle) });
      return { catalogs, menus };
    },
    onError: (_error, _food, context) => {
      for (const [key, value] of [...(context?.catalogs ?? []), ...(context?.menus ?? [])])
        if (value) cache.setQueryData(key, value);
    },
    onSettled: (_data, _error, food) =>
      Promise.all(
        ['catalog', 'menu', 'food'].map((key) =>
          cache.invalidateQueries({ queryKey: [key, food.household_id] }),
        ),
      ),
  });
}
