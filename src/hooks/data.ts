import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { useHousehold } from '../features/household/context';
import type { MenuFilters } from '../types/models';
export function useCatalog(enabled = true) {
  const { household } = useHousehold();
  return useQuery({
    queryKey: ['catalog', household?.id],
    queryFn: () => api.catalog(household!.id),
    enabled: !!household && enabled,
  });
}
export function useMenuPage(page: number, filters: MenuFilters) {
  const { household } = useHousehold();
  return useQuery({
    queryKey: ['menu', household?.id, filters, page],
    queryFn: ({ signal }) => api.menuPage(household!.id, page, filters, signal),
    enabled: !!household,
  });
}
export function useMenuCategories() {
  const { household } = useHousehold();
  return useQuery({
    queryKey: ['menuCategories', household?.id],
    queryFn: () => api.menuCategories(household!.id),
    enabled: !!household,
  });
}
export function useFoodDetail(id: string) {
  const { household } = useHousehold();
  return useQuery({
    queryKey: ['food', household?.id, id],
    queryFn: () => api.foodDetail(household!.id, id),
    enabled: !!household && !!id,
  });
}
export function useWeek(week: string) {
  const { household } = useHousehold();
  return useQuery({
    queryKey: ['week', household?.id, week],
    queryFn: () => api.week(household!.id, week),
    enabled: !!household,
  });
}
export function useAction<T = void, TResult = unknown>(
  action: (value: T) => Promise<TResult>,
  scope: 'catalog' | 'week' | 'households' | 'members' | 'invitations',
) {
  const cache = useQueryClient();
  const { household } = useHousehold();
  return useMutation({
    mutationFn: action,
    onSuccess: async () => {
      await cache.invalidateQueries({
        queryKey: scope === 'households' ? ['households'] : [scope, household?.id],
      });
      if (scope === 'catalog')
        await Promise.all(
          ['week', 'menu', 'menuCategories', 'food'].map((key) =>
            cache.invalidateQueries({ queryKey: [key, household?.id] }),
          ),
        );
    },
  });
}
