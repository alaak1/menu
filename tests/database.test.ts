import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { migratedDatabase } from './database-harness';
const alice = '10000000-0000-4000-8000-000000000001',
  bob = '10000000-0000-4000-8000-000000000002',
  carol = '10000000-0000-4000-8000-000000000003';
let db: PGlite,
  homeA: string,
  homeB: string,
  categoryA: string,
  categoryB: string,
  groceryA: string,
  ingredientA: string,
  foodA: string,
  weekA: string;
async function user<T>(
  id: string,
  fn: (tx: Parameters<Parameters<PGlite['transaction']>[0]>[0]) => Promise<T>,
) {
  return db.transaction(async (tx) => {
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [id]);
    return fn(tx);
  });
}
beforeAll(async () => {
  db = await migratedDatabase();
  await db.query(
    `insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values ($1,'alice@test.invalid',now(),'{}'),($2,'bob@test.invalid',now(),'{}'),($3,'carol@test.invalid',now(),'{}')`,
    [alice, bob, carol],
  );
  homeA = await user(
    alice,
    async (tx) =>
      (await tx.query<{ id: string }>("select public.create_household('Alice kitchen') id")).rows[0]
        .id,
  );
  homeB = await user(
    bob,
    async (tx) =>
      (await tx.query<{ id: string }>("select public.create_household('Bob kitchen') id")).rows[0]
        .id,
  );
  categoryA = (
    await db.query<{ id: string }>(
      'select id from public.food_categories where household_id=$1 limit 1',
      [homeA],
    )
  ).rows[0].id;
  categoryB = (
    await db.query<{ id: string }>(
      'select id from public.food_categories where household_id=$1 limit 1',
      [homeB],
    )
  ).rows[0].id;
  groceryA = (
    await db.query<{ id: string }>(
      'select id from public.grocery_categories where household_id=$1 limit 1',
      [homeA],
    )
  ).rows[0].id;
  ingredientA = await user(
    alice,
    async (tx) =>
      (
        await tx.query<{ id: string }>(
          "insert into public.ingredients(household_id,name,grocery_category_id,default_unit) values($1,'Chicken',$2,'g') returning id",
          [homeA, groceryA],
        )
      ).rows[0].id,
  );
  foodA = await user(
    alice,
    async (tx) =>
      (
        await tx.query<{ id: string }>('select public.save_recipe($1::jsonb,$2::jsonb) id', [
          JSON.stringify({
            household_id: homeA,
            category_id: categoryA,
            title: 'Chicken rice',
            default_servings: 2,
          }),
          JSON.stringify([{ ingredient_id: ingredientA, quantity: 300, unit: 'g' }]),
        ])
      ).rows[0].id,
  );
  weekA = await user(
    alice,
    async (tx) =>
      (await tx.query<{ id: string }>("select public.ensure_week($1,'2026-11-23') id", [homeA]))
        .rows[0].id,
  );
});
afterAll(async () => {
  await db?.close();
});
describe('real PostgreSQL household authorization', () => {
  it('applies the full migration and explicitly grants authenticated API access', async () => {
    const rows = await user(alice, (tx) => tx.query('select * from public.food_items'));
    expect(rows.rows).toHaveLength(1);
  });
  it('does not expose another household in catalog or membership reads', async () => {
    const rows = await user(bob, (tx) => tx.query('select * from public.food_items'));
    expect(rows.rows).toHaveLength(0);
    const households = await user(bob, (tx) =>
      tx.query<{ id: string }>('select id from public.households'),
    );
    expect(households.rows.map((r) => r.id)).toEqual([homeB]);
  });
  it('rejects cross-household writes and definer RPC access', async () => {
    await expect(
      user(bob, (tx) =>
        tx.query(
          "insert into public.food_items(household_id,category_id,title) values($1,$2,'Intrusion')",
          [homeA, categoryA],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    await expect(
      user(bob, (tx) => tx.query('select public.create_invitation($1)', [homeA])),
    ).rejects.toThrow('Owner access');
  });
  it('prevents foreign key mixing even for users who belong to both homes', async () => {
    await expect(
      user(alice, (tx) =>
        tx.query(
          "insert into public.food_items(household_id,category_id,title) values($1,$2,'Cross reference')",
          [homeA, categoryB],
        ),
      ),
    ).rejects.toThrow(/foreign key/);
  });
  it('prevents role escalation and owner tampering via table grants', async () => {
    await expect(
      user(bob, (tx) =>
        tx.query("update public.household_members set role='owner' where household_id=$1", [homeA]),
      ),
    ).rejects.toThrow(/permission denied/);
    await expect(
      user(alice, (tx) =>
        tx.query('update public.households set owner_id=$1 where id=$2', [bob, homeA]),
      ),
    ).rejects.toThrow(/permission denied/);
  });
  it('hides private household images and rejects wrong storage paths', async () => {
    await user(alice, (tx) =>
      tx.query("insert into storage.objects(bucket_id,name) values('food-images',$1)", [
        `${homeA}/photo.jpg`,
      ]),
    );
    expect((await user(bob, (tx) => tx.query('select * from storage.objects'))).rows).toHaveLength(
      0,
    );
    await expect(
      user(bob, (tx) =>
        tx.query("insert into storage.objects(bucket_id,name) values('food-images',$1)", [
          `${homeA}/intrusion.jpg`,
        ]),
      ),
    ).rejects.toThrow(/row-level security/);
  });
  it('rejects anonymous table and RPC access', async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.exec('set local role anon');
        await tx.query('select * from public.food_items');
      }),
    ).rejects.toThrow(/permission denied/);
    await expect(
      db.transaction(async (tx) => {
        await tx.exec('set local role anon');
        await tx.query("select public.create_household('Intrusion')");
      }),
    ).rejects.toThrow(/permission denied/);
  });
  it('retains Storage isolation even alongside an unrelated permissive policy', async () => {
    await db.exec(
      'create policy unrelated_broad_policy on storage.objects for select to authenticated using(true)',
    );
    try {
      expect(
        (await user(bob, (tx) => tx.query('select * from storage.objects'))).rows,
      ).toHaveLength(0);
    } finally {
      await db.exec('drop policy unrelated_broad_policy on storage.objects');
    }
  });
  it('normalizes ingredient uniqueness', async () => {
    await expect(
      user(alice, (tx) =>
        tx.query(
          "insert into public.ingredients(household_id,name,grocery_category_id) values($1,' chicken ',$2)",
          [homeA, groceryA],
        ),
      ),
    ).rejects.toThrow(/unique constraint/);
  });
  it('rolls back invalid recipe edits atomically', async () => {
    await expect(
      user(alice, (tx) =>
        tx.query('select public.save_recipe($1::jsonb,$2::jsonb)', [
          JSON.stringify({
            id: foodA,
            household_id: homeA,
            category_id: categoryA,
            title: 'Must roll back',
            default_servings: 2,
          }),
          JSON.stringify([{ ingredient_id: ingredientA, quantity: -1, unit: 'g' }]),
        ]),
      ),
    ).rejects.toThrow();
    expect(
      (
        await db.query<{ title: string }>('select title from public.food_items where id=$1', [
          foodA,
        ])
      ).rows[0].title,
    ).toBe('Chicken rice');
    expect(
      (await db.query('select * from public.food_item_ingredients where food_item_id=$1', [foodA]))
        .rows,
    ).toHaveLength(1);
  });
});
describe('secure invitations and member management', () => {
  it('issues unpredictable single-use tokens, stores a hash, and enforces recipient email', async () => {
    const token = await user(
      alice,
      async (tx) =>
        (
          await tx.query<{ token: string }>(
            "select public.create_invitation($1,'carol@test.invalid') token",
            [homeA],
          )
        ).rows[0].token,
    );
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(
      (
        await db.query<{ token_hash: string }>(
          'select token_hash from public.household_invitations',
        )
      ).rows[0].token_hash,
    ).not.toBe(token);
    await expect(
      user(bob, (tx) => tx.query('select public.accept_invitation($1)', [token])),
    ).rejects.toThrow('different email');
    await user(carol, (tx) => tx.query('select public.accept_invitation($1)', [token]));
    await expect(
      user(carol, (tx) => tx.query('select public.accept_invitation($1)', [token])),
    ).rejects.toThrow('invalid or expired');
    expect(
      (await user(carol, (tx) => tx.query('select * from public.food_items'))).rows,
    ).toHaveLength(1);
  });
  it('members cannot invite or remove other members; owners cannot be removed', async () => {
    await expect(
      user(carol, (tx) => tx.query('select public.create_invitation($1)', [homeA])),
    ).rejects.toThrow('Owner access');
    await expect(
      user(carol, (tx) => tx.query('select public.remove_household_member($1,$2)', [homeA, bob])),
    ).rejects.toThrow('Owner access');
    await expect(
      user(alice, (tx) => tx.query('select public.remove_household_member($1,$2)', [homeA, alice])),
    ).rejects.toThrow('owner cannot');
  });
  it('revoked and expired invitations cannot be accepted', async () => {
    const token = await user(
      alice,
      async (tx) =>
        (await tx.query<{ token: string }>('select public.create_invitation($1) token', [homeA]))
          .rows[0].token,
    );
    await db.query(
      "update public.household_invitations set expires_at=now()-interval '1 day' where used_at is null",
    );
    await expect(
      user(bob, (tx) => tx.query('select public.accept_invitation($1)', [token])),
    ).rejects.toThrow('invalid or expired');
  });
  it('removed members immediately lose database and image access', async () => {
    await user(alice, (tx) =>
      tx.query('select public.remove_household_member($1,$2)', [homeA, carol]),
    );
    expect(
      (await user(carol, (tx) => tx.query('select * from public.food_items'))).rows,
    ).toHaveLength(0);
    expect(
      (await user(carol, (tx) => tx.query('select * from storage.objects'))).rows,
    ).toHaveLength(0);
  });
});
describe('planner and manual groceries', () => {
  it('enforces Monday week starts and idempotent week creation', async () => {
    expect(
      await user(
        alice,
        async (tx) =>
          (await tx.query<{ id: string }>("select public.ensure_week($1,'2026-11-23') id", [homeA]))
            .rows[0].id,
      ),
    ).toBe(weekA);
    await expect(
      user(alice, (tx) => tx.query("select public.ensure_week($1,'2026-11-24')", [homeA])),
    ).rejects.toThrow(/check constraint/);
  });
  it('copies a week atomically without deleting independent grocery items', async () => {
    await user(alice, (tx) =>
      tx.query(
        "insert into public.planned_meals(household_id,weekly_plan_id,food_item_id,day_index,slot,servings) values($1,$2,$3,0,'dinner',4)",
        [homeA, weekA, foodA],
      ),
    );
    const next = await user(
      alice,
      async (tx) =>
        (await tx.query<{ id: string }>("select public.ensure_week($1,'2026-11-30') id", [homeA]))
          .rows[0].id,
    );
    await user(alice, (tx) =>
      tx.query(
        "insert into public.manual_grocery_items(household_id,weekly_plan_id,grocery_category_id,name,quantity,unit,purchased) values($1,$2,$3,'Extra chicken',1,'pack',true)",
        [homeA, next, groceryA],
      ),
    );
    await user(alice, (tx) =>
      tx.query("select public.copy_plan($1,'2026-11-23','2026-11-30')", [homeA]),
    );
    expect(
      (
        await db.query<{ servings: number }>(
          'select servings from public.planned_meals where weekly_plan_id=$1',
          [next],
        )
      ).rows[0].servings,
    ).toBe('4');
    expect(
      (
        await db.query<{ purchased: boolean }>(
          'select purchased from public.manual_grocery_items where weekly_plan_id=$1',
          [next],
        )
      ).rows[0].purchased,
    ).toBe(true);
  });
  it('protects an existing plan when copying an empty week', async () => {
    await expect(
      user(alice, (tx) =>
        tx.query("select public.copy_plan($1,'2026-11-16','2026-11-30')", [homeA]),
      ),
    ).rejects.toThrow('No meals');
    expect(
      (await db.query('select * from public.planned_meals where weekly_plan_id=$1', [weekA])).rows,
    ).toHaveLength(1);
  });
  it('rejects a cross-household planned meal', async () => {
    const w = await user(
      bob,
      async (tx) =>
        (await tx.query<{ id: string }>("select public.ensure_week($1,'2026-11-23') id", [homeB]))
          .rows[0].id,
    );
    await expect(
      user(bob, (tx) =>
        tx.query(
          "insert into public.planned_meals(household_id,weekly_plan_id,food_item_id,day_index,slot,servings) values($1,$2,$3,0,'dinner',2)",
          [homeB, w, foodA],
        ),
      ),
    ).rejects.toThrow(/foreign key/);
  });
});
