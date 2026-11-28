// Local calendar arithmetic avoids UTC shifts and DST-related 23/25-hour days.
export function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
export function parseDate(key: string): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) throw new Error('Invalid calendar date');
  const [year, month, day] = key.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  if (dateKey(date) !== key) throw new Error('Invalid calendar date');
  return date;
}
export function addDays(key: string, days: number): string {
  const date = parseDate(key);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}
export function weekStart(date = new Date()): string {
  const key = dateKey(date);
  return addDays(key, -((date.getDay() + 6) % 7));
}
export function weekLabel(key: string): string {
  const first = parseDate(key),
    last = parseDate(addDays(key, 6));
  return `${first.toLocaleDateString('en', { month: 'short', day: 'numeric' })} – ${last.toLocaleDateString('en', { month: 'short', day: 'numeric', year: 'numeric' })}`;
}
