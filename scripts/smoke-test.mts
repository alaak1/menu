// Browser integration test: intercepts ALL configured Supabase requests, executes
// the application migration in local PostgreSQL, and never writes to the live project.
import { chromium } from 'playwright';
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { migratedDatabase } from '../tests/database-harness';

process.loadEnvFile('.env');
const apiOrigin = new URL(process.env.EXPO_PUBLIC_SUPABASE_URL!).origin;
const db = await migratedDatabase();
const userId = '10000000-0000-4000-8000-000000000001';
const user = {
  id: userId,
  email: 'cook@test.invalid',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: { provider: 'email', providers: ['email'] },
  user_metadata: { display_name: 'Alex' },
  identities: [],
  created_at: new Date().toISOString(),
  email_confirmed_at: new Date().toISOString(),
};
await db.query(
  'insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data) values($1,$2,now(),$3)',
  [userId, user.email, JSON.stringify(user.user_metadata)],
);
const session = {
  access_token: `${Buffer.from('{"alg":"HS256"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: userId, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test-signature`,
  refresh_token: 'local-test-refresh',
  token_type: 'bearer',
  expires_in: 3600,
  user,
};
const root = resolve('dist');
const mime: Record<string, string> = {
  '.js': 'application/javascript',
  '.html': 'text/html',
  '.ttf': 'font/ttf',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
};
const server = createServer(async (req, res) => {
  try {
    let file = resolve(
      root,
      '.' + decodeURIComponent(new URL(req.url!, 'http://localhost').pathname),
    );
    if (file !== root && !file.startsWith(root + sep)) throw new Error('Path');
    let data: Buffer;
    try {
      data = await readFile(file);
    } catch {
      file = resolve(root, 'index.html');
      data = await readFile(file);
    }
    res.writeHead(200, { 'Content-Type': mime[extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = (server.address() as { port: number }).port;
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
const errors: string[] = [];
const photos = new Map<string, Buffer>();
const requests: string[] = [];
page.on('pageerror', (error) => errors.push(error.message));
const identifier = (name: string) => {
  if (!/^[a-z_][a-z_0-9]*$/.test(name)) throw new Error('Invalid test API identifier');
  return `"${name}"`;
};
await page.route(`${apiOrigin}/**`, async (route) => {
  const request = route.request(),
    url = new URL(request.url()),
    method = request.method();
  requests.push(`${method}:${url.pathname}`);
  const headers = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*',
    'Access-Control-Allow-Methods': '*',
    'Content-Type': 'application/json',
  };
  if (method === 'OPTIONS') {
    await route.fulfill({ status: 200, headers, body: '' });
    return;
  }
  try {
    if (url.pathname.startsWith('/auth/v1/')) {
      await route.fulfill({
        status: 200,
        headers,
        body: JSON.stringify(url.pathname.endsWith('/user') ? user : session),
      });
      return;
    }
    if (url.pathname.startsWith('/storage/v1/')) {
      const storagePath = decodeURIComponent(url.pathname.replace('/storage/v1/', ''));
      if (method === 'POST' && storagePath.startsWith('object/sign/food-images/')) {
        await route.fulfill({
          status: 200,
          headers,
          body: JSON.stringify({ signedURL: `/${storagePath}?token=local-test` }),
        });
        return;
      }
      if (method === 'GET' && storagePath.startsWith('object/sign/food-images/')) {
        const data = photos.get(storagePath.replace('object/sign/food-images/', ''));
        if (!data) throw new Error('Test photo not found');
        await route.fulfill({
          status: 200,
          headers: { ...headers, 'Content-Type': 'image/jpeg' },
          body: data,
        });
        return;
      }
      if (method === 'POST' && storagePath.startsWith('object/food-images/')) {
        const path = storagePath.replace('object/food-images/', '');
        photos.set(path, request.postDataBuffer()!);
        await db.query("insert into storage.objects(bucket_id,name) values('food-images',$1)", [
          path,
        ]);
        await route.fulfill({
          status: 200,
          headers,
          body: JSON.stringify({ Key: `food-images/${path}` }),
        });
        return;
      }
      if (method === 'POST' && storagePath === 'object/copy') {
        const body = request.postDataJSON() as { sourceKey: string; destinationKey: string };
        photos.set(body.destinationKey, photos.get(body.sourceKey)!);
        await db.query("insert into storage.objects(bucket_id,name) values('food-images',$1)", [
          body.destinationKey,
        ]);
        await route.fulfill({
          status: 200,
          headers,
          body: JSON.stringify({ Key: `food-images/${body.destinationKey}` }),
        });
        return;
      }
      if (method === 'DELETE' && storagePath === 'object/food-images') {
        const body = request.postDataJSON() as { prefixes: string[] };
        for (const path of body.prefixes) {
          photos.delete(path);
          await db.query('delete from storage.objects where name=$1', [path]);
        }
        await route.fulfill({ status: 200, headers, body: '[]' });
        return;
      }
      throw new Error('Unexpected storage request');
    }
    if (!url.pathname.startsWith('/rest/v1/'))
      throw new Error('Unexpected service request in local browser test');
    const result = await db.transaction(async (tx) => {
      await tx.exec('set local role authenticated');
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [userId]);
      if (url.pathname.startsWith('/rest/v1/rpc/')) {
        const args = request.postDataJSON() as Record<string, unknown>,
          entries = Object.entries(args),
          name = url.pathname.split('/').at(-1)!;
        const value = await tx.query<{ result: unknown }>(
          `select public.${identifier(name)}(${entries.map(([key], i) => `${identifier(key)} => $${i + 1}`).join(',')}) result`,
          entries.map(([, value]) => (typeof value === 'object' ? JSON.stringify(value) : value)),
        );
        return value.rows[0].result;
      }
      const table = url.pathname.split('/').at(-1)!,
        params: unknown[] = [];
      const add = (value: unknown) => {
        params.push(value);
        return `$${params.length}`;
      };
      const filters = [...url.searchParams]
        .filter(([key]) => !['select', 'order', 'limit', 'offset', 'on_conflict'].includes(key))
        .map(([key, value]) => {
          if (value.startsWith('eq.')) return `${identifier(key)}=${add(value.slice(3))}`;
          if (value.startsWith('in.('))
            return `${identifier(key)} in (${value
              .slice(4, -1)
              .split(',')
              .map((v) => add(v))
              .join(',')})`;
          throw new Error(`Unimplemented test filter: ${value}`);
        });
      const where = filters.length ? ' where ' + filters.join(' and ') : '';
      let sql = '';
      if (method === 'GET') {
        const selected = (url.searchParams.get('select') ?? '*')
          .split(',')
          .map((c) => (c === '*' ? c : identifier(c)))
          .join(',');
        sql = `select ${selected} from public.${identifier(table)}${where}`;
        const order = url.searchParams.get('order');
        if (order)
          sql +=
            ' order by ' +
            order
              .split(',')
              .map((o) => {
                const [key, dir] = o.split('.');
                return `${identifier(key)} ${dir === 'desc' ? 'desc' : 'asc'}`;
              })
              .join(',');
        if (url.searchParams.has('limit'))
          sql += ` limit ${add(Number(url.searchParams.get('limit')))}`;
        if (url.searchParams.has('offset'))
          sql += ` offset ${add(Number(url.searchParams.get('offset')))}`;
      } else if (method === 'DELETE')
        sql = `delete from public.${identifier(table)}${where} returning *`;
      else {
        const body = request.postDataJSON() as Record<string, unknown>;
        const entries = Object.entries(body);
        if (method === 'PATCH')
          sql = `update public.${identifier(table)} set ${entries.map(([key, value]) => `${identifier(key)}=${add(value)}`).join(',')}${where} returning *`;
        else {
          sql = `insert into public.${identifier(table)}(${entries.map(([key]) => identifier(key)).join(',')}) values(${entries.map(([, value]) => add(value)).join(',')})`;
          if (url.searchParams.has('on_conflict'))
            sql += ` on conflict(${url.searchParams.get('on_conflict')!.split(',').map(identifier).join(',')}) do update set ${entries.map(([key]) => `${identifier(key)}=excluded.${identifier(key)}`).join(',')}`;
          sql += ' returning *';
        }
      }
      const rows = (await tx.query<Record<string, unknown>>(sql, params)).rows;
      // PostgREST encodes PostgreSQL numeric as JSON numbers.
      const numeric = new Set(['quantity', 'servings', 'default_servings']);
      rows.forEach((row) => {
        for (const key of numeric) if (typeof row[key] === 'string') row[key] = Number(row[key]);
      });
      if (request.headers().accept?.includes('application/vnd.pgrst.object+json')) {
        if (rows.length !== 1) throw new Error('Expected one row');
        return rows[0];
      }
      return rows;
    });
    await route.fulfill({ status: 200, headers, body: JSON.stringify(result ?? null) });
  } catch (error) {
    await route.fulfill({
      status: 400,
      headers,
      body: JSON.stringify({
        code: 'LOCAL_TEST',
        message: error instanceof Error ? error.message : String(error),
      }),
    });
  }
});
await mkdir('.local/screenshots', { recursive: true });
try {
  await page.goto(`http://127.0.0.1:${port}`);
  await page.getByRole('button', { name: 'Create an account', exact: true }).click();
  await page.getByLabel('Your name', { exact: true }).fill('Alex');
  await page.getByLabel('Your name', { exact: true }).press('Enter');
  await page.waitForFunction(
    (label) => document.activeElement?.getAttribute('aria-label') === label,
    'Email address',
  );
  await page.getByLabel('Email address', { exact: true }).fill(user.email);
  await page.getByLabel('Email address', { exact: true }).press('Enter');
  await page.waitForFunction(
    (label) => document.activeElement?.getAttribute('aria-label') === label,
    'Password',
  );
  await page.getByLabel('Password', { exact: true }).fill('test-only-password');
  await page.setViewportSize({ width: 390, height: 430 });
  const signupButton = page.getByRole('button', { name: 'Create account', exact: true });
  await signupButton.scrollIntoViewIfNeeded();
  for (const element of [signupButton, page.getByLabel('Password', { exact: true })]) {
    const bounds = await element.boundingBox();
    assert(bounds && bounds.y >= 0 && bounds.y + bounds.height <= 430);
  }
  await page.screenshot({ path: '.local/screenshots/signup-short-viewport.png' });
  await page.getByRole('button', { name: 'Welcome back', exact: true }).click();
  await page.getByLabel('Email address', { exact: true }).fill(user.email);
  await page.getByLabel('Email address', { exact: true }).press('Enter');
  await page.waitForFunction(
    (label) => document.activeElement?.getAttribute('aria-label') === label,
    'Password',
  );
  await page.getByLabel('Password', { exact: true }).fill('test-only-password');
  const loginButton = page.getByRole('button', { name: 'Sign in', exact: true });
  await loginButton.scrollIntoViewIfNeeded();
  for (const element of [loginButton, page.getByLabel('Password', { exact: true })]) {
    const bounds = await element.boundingBox();
    assert(bounds && bounds.y >= 0 && bounds.y + bounds.height <= 430);
  }
  await page.screenshot({ path: '.local/screenshots/login-short-viewport.png' });
  await page.getByLabel('Password', { exact: true }).press('Enter');
  await page.getByLabel('Household name', { exact: true }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel('Household name', { exact: true }).fill('The Sunday Kitchen');
  await page.getByRole('button', { name: 'Create household', exact: true }).click();
  await page.getByText('What sounds good?', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Create a recipe', exact: true }).click();
  const chooseFile = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Choose photo', exact: true }).click();
  await (await chooseFile).setFiles('assets/icon.png');
  await page.getByLabel('Recipe name', { exact: true }).fill('Sunday chicken & rice');
  await page
    .getByLabel('A few words about it', { exact: true })
    .fill('A comforting family favorite with plenty to share.');
  await page.getByLabel('Preparation time in minutes (optional)', { exact: true }).fill('30');
  await page.getByRole('button', { name: 'Add ingredient', exact: true }).click();
  await page.getByRole('button', { name: 'Create a new ingredient', exact: true }).click();
  await page.getByLabel('Ingredient name', { exact: true }).fill('Chicken');
  await page.getByRole('button', { name: 'Grocery aisle', exact: true }).click();
  await page.getByRole('button', { name: 'Meat & seafood', exact: true }).click();
  await page.getByRole('button', { name: 'Create ingredient', exact: true }).click();
  await page.getByLabel('Quantity', { exact: true }).fill('300');
  await page.getByRole('button', { name: 'Save to my menu', exact: true }).click();
  await page.getByText('What sounds good?', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Add to week', exact: true }).click();
  await page.getByLabel('Servings', { exact: true }).fill('4');
  await page.getByRole('button', { name: 'Add to planner', exact: true }).click();
  await page.getByText('Groceries', { exact: true }).click();
  await page.getByRole('checkbox', { name: 'Chicken, 600 g', exact: true }).waitFor();
  await page.getByRole('checkbox', { name: 'Chicken, 600 g', exact: true }).click();
  await page.getByText('1 of 1 items in your basket', { exact: true }).waitFor();
  await page.screenshot({ path: '.local/screenshots/groceries-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Add extra', exact: true }).click();
  await page.getByLabel('Item name', { exact: true }).fill('Chicken');
  await page.getByRole('button', { name: 'Unit', exact: true }).click();
  await page.getByRole('button', { name: 'pack', exact: true }).click();
  await page.getByRole('button', { name: 'Add to grocery list', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Chicken, 1 pack', exact: true }).waitFor();
  await page.reload();
  await page.getByRole('checkbox', { name: 'Chicken, 600 g', exact: true }).waitFor();
  assert.equal(
    await page
      .getByRole('checkbox', { name: 'Chicken, 600 g', exact: true })
      .getAttribute('aria-checked'),
    'true',
  );
  assert.equal(await page.getByRole('checkbox').count(), 2);
  await page.getByText('Menu', { exact: true }).click();
  await page.getByText('What sounds good?', { exact: true }).waitFor();
  await page.getByText('What sounds good?', { exact: true }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(400); // Let the navigation transition finish before visual QA.
  await page.screenshot({ path: '.local/screenshots/menu-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'View Sunday chicken & rice', exact: true }).click();
  await page.getByRole('button', { name: 'Duplicate recipe', exact: true }).click();
  await page.getByText('Sunday chicken & rice (copy)', { exact: true }).last().waitFor();
  await page.getByRole('button', { name: 'Back to menu', exact: true }).click();
  await page.getByText('Settings', { exact: true }).click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.getByText('Your kitchen, your way.', { exact: true }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.screenshot({ path: '.local/screenshots/settings-dark-mobile.png', fullPage: true });
  await page.getByRole('button', { name: 'Invite', exact: true }).click();
  await page.getByRole('button', { name: 'Create secure invitation', exact: true }).click();
  await page.getByRole('button', { name: 'Share invitation', exact: true }).waitFor();
  assert.equal((await db.query('select * from public.household_invitations')).rows.length, 1);
  await page.getByRole('button', { name: 'Close dialog', exact: true }).last().click();
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await page.getByText('Menu', { exact: true }).click();
  await page.setViewportSize({ width: 1100, height: 900 });
  await page.getByText('What sounds good?', { exact: true }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.screenshot({ path: '.local/screenshots/menu-desktop.png', fullPage: true });
  // Fill only the isolated fixture database, then verify paging through the real UI.
  const household = (await db.query<{ id: string }>('select id from public.households')).rows[0].id;
  const category = (
    await db.query<{ id: string }>(
      "select id from public.food_categories where household_id=$1 and name='Breakfast'",
      [household],
    )
  ).rows[0].id;
  const aisle = (
    await db.query<{ id: string }>(
      'select id from public.grocery_categories where household_id=$1 limit 1',
      [household],
    )
  ).rows[0].id;
  const ingredient = (
    await db.query<{ id: string }>(
      "insert into public.ingredients(household_id,name,grocery_category_id) values($1,'Saffron',$2) returning id",
      [household, aisle],
    )
  ).rows[0].id;
  for (let i = 1; i <= 23; i++) {
    const food = (
      await db.query<{ id: string }>(
        "insert into public.food_items(household_id,category_id,title,created_at,is_favorite) values($1,$2,$3,'2020-01-01'::timestamptz + $4 * interval '1 minute',$5) returning id",
        [household, category, `Paging dish ${i}`, i, i === 1],
      )
    ).rows[0].id;
    if (i === 1)
      await db.query(
        "insert into public.food_item_ingredients(household_id,food_item_id,ingredient_id,quantity,unit) values($1,$2,$3,1,'g')",
        [household, food, ingredient],
      );
  }
  requests.length = 0;
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`http://127.0.0.1:${port}/`);
  await page.getByText('Page 1 of 3', { exact: true }).first().waitFor();
  const cards = page.getByRole('button', { name: /^View / });
  assert.equal(await cards.count(), 10);
  const firstPage = await cards.allTextContents();
  assert.equal(
    await page.getByRole('button', { name: 'Previous', exact: true }).first().isDisabled(),
    true,
  );
  assert.equal(
    requests.some((r) =>
      /^GET:\/rest\/v1\/(food_items|ingredients|food_item_ingredients)$/.test(r),
    ),
    false,
  );
  await page.getByRole('button', { name: 'Next', exact: true }).first().click();
  await page.getByText('Page 2 of 3', { exact: true }).first().waitFor();
  assert.equal(await cards.count(), 10);
  assert.equal(
    (await cards.allTextContents()).some((text) => firstPage.includes(text)),
    false,
  );
  await page.getByRole('button', { name: 'Next', exact: true }).first().click();
  await page.getByText('Page 3 of 3', { exact: true }).first().waitFor();
  assert.equal(await cards.count(), 5);
  assert.equal(
    await page.getByRole('button', { name: 'Next', exact: true }).first().isDisabled(),
    true,
  );
  await page.screenshot({ path: '.local/screenshots/menu-pagination.png', fullPage: true });
  await page.getByLabel('Find your next favorite', { exact: true }).fill('Saffron');
  await page.getByText('Page 1 of 1', { exact: true }).waitFor();
  assert.equal(await cards.count(), 1);
  await page.getByRole('button', { name: 'View Paging dish 1', exact: true }).waitFor();
  await page.getByLabel('Find your next favorite', { exact: true }).fill('');
  await page.getByText('Page 1 of 3', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Next', exact: true }).first().click();
  await page.getByText('Page 2 of 3', { exact: true }).first().waitFor();
  await page.getByRole('button', { name: 'Show favorites', exact: true }).click();
  await page.getByText('Page 1 of 1', { exact: true }).waitFor();
  assert.equal(await cards.count(), 1);
  await page.getByRole('button', { name: 'Unfavorite Paging dish 1', exact: true }).click();
  await page.getByText('No dishes found', { exact: true }).waitFor();
  await page.getByText('Planner', { exact: true }).click();
  await page.getByRole('button', { name: 'Add breakfast', exact: true }).click();
  await page.getByRole('button', { name: 'Dish', exact: true }).click();
  const picker = page.getByRole('dialog').last();
  await picker.getByLabel('Search dishes', { exact: true }).waitFor();
  await page.getByText('Page 1 of 3', { exact: true }).waitFor();
  await picker.getByRole('button', { name: 'Next', exact: true }).click();
  await page.getByText('Page 2 of 3', { exact: true }).waitFor();
  await picker.getByRole('button', { name: 'Breakfast', exact: true }).click();
  await page.getByText('Page 1 of 3', { exact: true }).waitFor();
  await picker.getByLabel('Search dishes', { exact: true }).fill('Saffron');
  await page.getByText('1 dish found', { exact: true }).waitFor();
  await picker.getByRole('button', { name: 'Dinner', exact: true }).click();
  await page
    .getByText('No dishes found. Try another search or category.', { exact: true })
    .waitFor();
  await picker.getByRole('button', { name: 'Breakfast', exact: true }).click();
  await picker.getByRole('button', { name: 'Paging dish 1', exact: true }).waitFor();
  await page.screenshot({ path: '.local/screenshots/planner-dish-picker.png', fullPage: true });
  await picker.getByRole('button', { name: 'Paging dish 1', exact: true }).click();
  assert.match(
    await page.getByRole('button', { name: 'Dish', exact: true }).innerText(),
    /Paging dish 1/,
  );
  assert.equal(await page.getByLabel('Servings', { exact: true }).inputValue(), '2');
  await page.getByRole('button', { name: 'Add to planner', exact: true }).click();
  await page.getByText('Paging dish 1', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Adjust or replace', exact: true }).first().click();
  await page.getByRole('button', { name: 'Dish', exact: true }).click();
  await picker.getByLabel('Search dishes', { exact: true }).fill('Paging dish 23');
  await picker.getByRole('button', { name: 'Paging dish 23', exact: true }).click();
  await page.getByRole('button', { name: 'Save meal', exact: true }).click();
  await page.getByText('Paging dish 23', { exact: true }).waitFor();
  assert.equal(
    (
      await db.query(
        "select m.id from public.planned_meals m join public.food_items f on f.id=m.food_item_id where m.slot='breakfast' and f.title='Paging dish 23'",
      )
    ).rows.length,
    1,
  );
  assert.deepEqual(errors, []);
  assert.equal(photos.size, 2);
  console.log(
    'PASS: auth Next/Done navigation, login/signup short-viewport scrolling, sign-in, household creation, recipe and inline ingredient creation, photo compression/upload/private reads/copy, meal planning, serving aggregation, purchased-state persistence, independent manual items, recipe duplication, invitations, responsive layouts, dark theme, 10/10/5 meal pagination without full catalog downloads, ingredient search across pages, favorite filtering/removal, and planner dish search/category filters with adding/replacing meals.',
  );
} catch (error) {
  await page.screenshot({ path: '.local/screenshots/failure.png', fullPage: true });
  console.error('Browser errors:', errors);
  throw error;
} finally {
  await browser.close();
  await db.close();
  await new Promise<void>((resolve, reject) =>
    server.close((error) => (error ? reject(error) : resolve())),
  );
}
