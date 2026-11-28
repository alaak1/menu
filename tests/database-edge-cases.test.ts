import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { migratedDatabase } from './database-harness';
let db: PGlite, home: string, category: string, ingredient: string, recipe: string;
const actor = '10000000-0000-4000-8000-000000000001';
beforeAll(async () => {
  db = await migratedDatabase();
  await db.query(
    "insert into auth.users(id,email,email_confirmed_at) values($1,'owner@test.invalid',now())",
    [actor],
  );
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [actor]);
  home = (await db.query<{ id: string }>("select public.create_household('Kitchen') id")).rows[0]
    .id;
  category = (
    await db.query<{ id: string }>(
      'select id from public.food_categories where household_id=$1 limit 1',
      [home],
    )
  ).rows[0].id;
  const aisle = (
    await db.query<{ id: string }>(
      'select id from public.grocery_categories where household_id=$1 limit 1',
      [home],
    )
  ).rows[0].id;
  ingredient = (
    await db.query<{ id: string }>(
      "insert into public.ingredients(household_id,grocery_category_id,name) values($1,$2,'Rice') returning id",
      [home, aisle],
    )
  ).rows[0].id;
  recipe = (
    await db.query<{ id: string }>('select public.save_recipe($1::jsonb,$2::jsonb) id', [
      JSON.stringify({
        household_id: home,
        category_id: category,
        title: 'Rice',
        default_servings: 1,
        image_path: `${home}/first.jpg`,
      }),
      JSON.stringify([{ ingredient_id: ingredient, quantity: 1, unit: 'cup' }]),
    ])
  ).rows[0].id;
});
afterAll(async () => {
  await db?.close();
});
describe('database input and cleanup boundaries', () => {
  it.each([null, {}, 'invalid', []])(
    'rejects an invalid ingredient payload %j',
    async (payload) => {
      await expect(
        db.query('select public.save_recipe($1::jsonb,$2::jsonb)', [
          JSON.stringify({
            id: recipe,
            household_id: home,
            category_id: category,
            title: 'Must not save',
            default_servings: 1,
          }),
          JSON.stringify(payload),
        ]),
      ).rejects.toThrow('Add between');
      expect(
        (
          await db.query<{ title: string }>('select title from public.food_items where id=$1', [
            recipe,
          ])
        ).rows[0].title,
      ).toBe('Rice');
    },
  );
  it('queues replaced and deleted images with household-scoped paths', async () => {
    await db.query('update public.food_items set image_path=$1 where id=$2', [
      `${home}/second.jpg`,
      recipe,
    ]);
    expect(
      (await db.query<{ path: string }>('select path from public.storage_cleanup_queue')).rows.map(
        (r) => r.path,
      ),
    ).toContain(`${home}/first.jpg`);
    await db.query('delete from public.food_items where id=$1', [recipe]);
    expect(
      (await db.query<{ path: string }>('select path from public.storage_cleanup_queue')).rows.map(
        (r) => r.path,
      ),
    ).toContain(`${home}/second.jpg`);
  });
  it('allows owner account cascading deletion without a cleanup foreign-key failure', async () => {
    await db.query('select public.save_recipe($1::jsonb,$2::jsonb)', [
      JSON.stringify({
        household_id: home,
        category_id: category,
        title: 'Another dish',
        default_servings: 1,
        image_path: `${home}/third.jpg`,
      }),
      JSON.stringify([{ ingredient_id: ingredient, quantity: 1, unit: 'cup' }]),
    ]);
    await expect(db.query('delete from auth.users where id=$1', [actor])).resolves.toBeDefined();
    expect((await db.query('select * from public.households')).rows).toHaveLength(0);
  });
});
