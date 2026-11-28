import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { migratedDatabase } from './database-harness';
import type { MenuPage } from '../src/types/models';
const actor = '10000000-0000-4000-8000-000000000001',
  outsider = '10000000-0000-4000-8000-000000000002';
let db: PGlite, household: string, other: string, breakfast: string;
async function page(
  number = 1,
  search = '',
  category: string | null = null,
  favorites = false,
  user = actor,
  h = household,
): Promise<MenuPage> {
  return db.transaction(async (tx) => {
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [user]);
    return (
      await tx.query<{ result: MenuPage }>('select public.get_menu_page($1,$2,$3,$4,$5) result', [
        h,
        number,
        search,
        category,
        favorites,
      ])
    ).rows[0].result;
  });
}
beforeAll(async () => {
  db = await migratedDatabase();
  await db.query(
    "insert into auth.users(id,email,email_confirmed_at) values($1,'owner@test.invalid',now()),($2,'other@test.invalid',now())",
    [actor, outsider],
  );
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor]);
  household = (await db.query<{ id: string }>("select public.create_household('Paged kitchen') id"))
    .rows[0].id;
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [outsider]);
  other = (await db.query<{ id: string }>("select public.create_household('Other kitchen') id"))
    .rows[0].id;
  const cats = (
    await db.query<{ id: string; name: string }>(
      'select id,name from public.food_categories where household_id=$1',
      [household],
    )
  ).rows;
  breakfast = cats.find((c) => c.name === 'Breakfast')!.id;
  const dinner = cats.find((c) => c.name === 'Dinner')!.id;
  const aisle = (
    await db.query<{ id: string }>(
      'select id from public.grocery_categories where household_id=$1 limit 1',
      [household],
    )
  ).rows[0].id;
  const garlic = (
    await db.query<{ id: string }>(
      "insert into public.ingredients(household_id,name,grocery_category_id) values($1,'Garlic',$2) returning id",
      [household, aisle],
    )
  ).rows[0].id;
  for (let i = 1; i <= 25; i++) {
    const id = `20000000-0000-4000-8000-${String(i).padStart(12, '0')}`;
    await db.query(
      "insert into public.food_items(id,household_id,category_id,title,description,is_favorite,created_at) values($1,$2,$3,$4,$5,$6,'2026-11-28T12:00:00Z')",
      [
        id,
        household,
        i % 2 ? breakfast : dinner,
        i === 25 ? '100% stew' : `Dish ${String(i).padStart(2, '0')}`,
        i === 20 ? 'A tomato favorite' : '',
        i % 3 === 0,
      ],
    );
    if (i === 25)
      await db.query(
        "insert into public.food_item_ingredients(household_id,food_item_id,ingredient_id,quantity,unit) values($1,$2,$3,10,'g')",
        [household, id, garlic],
      );
  }
});
afterAll(async () => {
  await db?.close();
});
describe('server-side menu pagination', () => {
  it('returns at most ten meals and a complete matching count', async () => {
    const first = await page();
    expect(first).toMatchObject({
      page: 1,
      page_size: 10,
      page_count: 3,
      total: 25,
      catalog_total: 25,
    });
    expect(first.foods).toHaveLength(10);
    expect(first.foods[0].title).toBe('Dish 01');
  });
  it('does not overlap pages, even when creation timestamps are equal', async () => {
    const a = await page(1),
      b = await page(2),
      c = await page(3);
    expect(c.foods).toHaveLength(5);
    expect(new Set([...a.foods, ...b.foods, ...c.foods].map((f) => f.id)).size).toBe(25);
  });
  it('clamps pages after records disappear or requests exceed the last page', async () => {
    const result = await page(99);
    expect(result.page).toBe(3);
    expect(result.foods).toHaveLength(5);
  });
  it('searches all meals by ingredient, title and description before slicing', async () => {
    expect((await page(1, 'GARLIC')).foods.map((f) => f.title)).toEqual(['100% stew']);
    expect((await page(1, 'tomato')).foods.map((f) => f.title)).toEqual(['Dish 20']);
    expect((await page(1, 'dish 24')).foods.map((f) => f.title)).toEqual(['Dish 24']);
  });
  it('treats wildcard-looking searches as literal text', async () => {
    expect((await page(1, '%')).total).toBe(1);
    expect((await page(1, '_')).total).toBe(0);
  });
  it('combines category and favorite filters across every page', async () => {
    const filtered = await page(1, '', breakfast, true);
    expect(filtered.total).toBe(4);
    expect(filtered.catalog_total).toBe(25);
    expect(filtered.foods.every((f) => f.category_id === breakfast && f.is_favorite)).toBe(true);
  });
  it('has an unambiguous empty-page result', async () => {
    expect(await page(10, 'nothing-matches')).toMatchObject({
      foods: [],
      page: 1,
      page_count: 1,
      total: 0,
    });
  });
  it('keeps household counts and recipes isolated', async () => {
    await expect(page(1, '', null, false, outsider)).rejects.toThrow(
      /permission denied|Household access/,
    );
    expect(await page(1, '', null, false, outsider, other)).toMatchObject({
      foods: [],
      total: 0,
      catalog_total: 0,
    });
  });
  it('denies anonymous calls and invalid page arguments', async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.exec('set local role anon');
        await tx.query('select public.get_menu_page($1)', [household]);
      }),
    ).rejects.toThrow(/permission denied/);
    await expect(page(0)).rejects.toThrow('positive integer');
  });
});
