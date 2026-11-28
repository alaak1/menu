import { QueryClient } from '@tanstack/react-query';

// Query's default online/focus managers guard browser APIs on native runtimes.
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 60000, gcTime: 15 * 60000, retry: 1, refetchOnWindowFocus: true },
    mutations: { retry: 0 },
  },
});
