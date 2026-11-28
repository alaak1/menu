import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, processLock } from '@supabase/supabase-js';
import { environment } from './env';
import type { Database } from '../types/database';
export const supabase = environment
  ? createClient<Database>(environment.url, environment.key, {
      auth: {
        storage: AsyncStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        lock: processLock,
      },
    })
  : null;
export function client() {
  if (!supabase) throw new Error('Configure the public Supabase environment variables first.');
  return supabase;
}
function serviceError(error: { message: string; code?: string }): Error {
  if (error.code === '23505')
    return new Error('That item already exists. Choose a different name or use the existing item.');
  if (error.code === '23503')
    return new Error(
      'This item is used by a recipe, meal, or grocery list. Remove those references first.',
    );
  if (error.code === '42501')
    return new Error('You do not have access to this household. Refresh or sign in again.');
  if (error.code === 'PGRST202' || error.code === 'PGRST205')
    return new Error(
      'The Home Menu database migration needs to be applied. See the setup guide in README.md.',
    );
  return new Error(error.message);
}
export function unwrap<T>(result: {
  data: T;
  error: { message: string; code?: string } | null;
}): NonNullable<T> {
  if (result.error) throw serviceError(result.error);
  if (result.data === null || result.data === undefined)
    throw new Error('The requested data was not returned.');
  return result.data;
}
export function check(result: { error: { message: string; code?: string } | null }) {
  if (result.error) throw serviceError(result.error);
}
