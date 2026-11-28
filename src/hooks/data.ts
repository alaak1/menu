import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '../services/api';
import { useHousehold } from '../features/household/context';
export function useCatalog() {
  const { household } = useHousehold();
  return useQuery({
    queryKey: ['catalog', household?.id],
    queryFn: () => api.catalog(household!.id),
    enabled: !!household,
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
      if (scope === 'catalog') await cache.invalidateQueries({ queryKey: ['week', household?.id] });
    },
  });
}
