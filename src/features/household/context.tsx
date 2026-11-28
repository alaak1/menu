import { createContext, useContext, useEffect, useState, type PropsWithChildren } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../auth/context';
import { api } from '../../services/api';
import type { Household } from '../../types/models';
const Context = createContext<{
  household: Household | null;
  households: Household[];
  loading: boolean;
  error: Error | null;
  select: (id: string) => void;
  refresh: () => void;
}>({
  household: null,
  households: [],
  loading: false,
  error: null,
  select: () => {},
  refresh: () => {},
});
export function HouseholdProvider({ children }: PropsWithChildren) {
  const { session } = useAuth();
  const user = session?.user.id;
  const [selection, setSelection] = useState<{ user: string; id: string | null } | null>(null);
  const cache = useQueryClient();
  const selected = selection?.user === user ? selection?.id : null;
  const query = useQuery({
    queryKey: ['households', user],
    queryFn: api.households,
    enabled: !!user,
  });
  useEffect(() => {
    let active = true;
    if (user)
      void AsyncStorage.getItem(`home-menu:household:${user}`)
        .then((v) => {
          if (active) setSelection({ user, id: v });
        })
        .catch(() => {});
    return () => {
      active = false;
    };
  }, [user]);
  const households = query.data ?? [];
  const household = households.find((h) => h.id === selected) ?? households[0] ?? null;
  function select(id: string) {
    if (user) {
      setSelection({ user, id });
      void AsyncStorage.setItem(`home-menu:household:${user}`, id).catch(() => {});
    }
    cache.removeQueries({ predicate: (q) => q.queryKey[0] !== 'households' });
  }
  return (
    <Context.Provider
      value={{
        household,
        households,
        loading: !!user && query.isPending,
        error: query.error,
        select,
        refresh: () => {
          void query.refetch();
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useHousehold = () => useContext(Context);
