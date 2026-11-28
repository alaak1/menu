import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState, Platform } from 'react-native';
import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';
const Context = createContext<{
  session: Session | null;
  loading: boolean;
  error: Error | null;
  retry: () => void;
}>({ session: null, loading: true, error: null, retry: () => {} });
export function AuthProvider({ children }: PropsWithChildren) {
  const [session, setSession] = useState<Session | null>(null),
    [loading, setLoading] = useState(!!supabase),
    [error, setError] = useState<Error | null>(null),
    [attempt, setAttempt] = useState(0);
  const currentUser = useRef<string | null>(null);
  const cache = useQueryClient();
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    void supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (alive) {
          setSession(data.session);
          setError(error);
          setLoading(false);
        }
      })
      .catch((e: Error) => {
        if (alive) {
          setError(e);
          setLoading(false);
        }
      });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, next) => {
      if (alive) {
        if (currentUser.current !== (next?.user.id ?? null)) cache.clear();
        currentUser.current = next?.user.id ?? null;
        setSession(next);
        setError(null);
        setLoading(false);
      }
    });
    if (Platform.OS !== 'web' && AppState.currentState === 'active')
      supabase.auth.startAutoRefresh();
    const listener = AppState.addEventListener('change', (state) => {
      if (Platform.OS !== 'web') {
        if (state === 'active') supabase?.auth.startAutoRefresh();
        else supabase?.auth.stopAutoRefresh();
      }
      if (state === 'active') void cache.invalidateQueries();
    });
    return () => {
      alive = false;
      subscription.unsubscribe();
      listener.remove();
      supabase?.auth.stopAutoRefresh();
    };
  }, [cache, attempt]);
  return (
    <Context.Provider
      value={{
        session,
        loading,
        error,
        retry: () => {
          setLoading(true);
          setAttempt((v) => v + 1);
        },
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useAuth = () => useContext(Context);
