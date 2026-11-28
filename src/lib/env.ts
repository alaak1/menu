import { z } from 'zod';
const schema = z.object({
  url: z
    .url()
    .refine(
      (v) => v.startsWith('https://') || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/?$/.test(v),
      'Use HTTPS for Supabase',
    ),
  key: z.string().min(20),
});
const result = schema.safeParse({
  url: process.env.EXPO_PUBLIC_SUPABASE_URL,
  key: process.env.EXPO_PUBLIC_SUPABASE_KEY,
});
function publicKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return false;
  if (key.startsWith('sb_publishable_')) return true;
  try {
    const part = key.split('.')[1];
    const parsed = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as {
      role?: string;
    };
    return parsed.role === 'anon';
  } catch {
    return false;
  }
}
export const environment = result.success && publicKey(result.data.key) ? result.data : null;
