-- Apply once through the authenticated Supabase CLI or SQL Editor.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create type public.measurement_unit as enum ('g','kg','ml','l','piece','cup','tbsp','tsp','pack');
create type public.meal_slot as enum ('breakfast','lunch','dinner','snacks');
create type public.household_role as enum ('owner','member');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null default '' check (length(display_name) <= 100),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 1 and 80),
  owner_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.household_members (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role public.household_role not null default 'member',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (household_id,user_id)
);
create index household_members_user on public.household_members(user_id);
create table public.household_invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  token_hash text not null unique,
  invited_email text check (invited_email is null or length(invited_email) <= 254),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by uuid references auth.users(id) on delete set null,
  used_at timestamptz, revoked_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index household_invitations_household on public.household_invitations(household_id);

create table public.food_categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  name_key text generated always as (lower(btrim(name))) stored not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (household_id,name_key), unique(id,household_id)
);
create table public.grocery_categories (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 60),
  name_key text generated always as (lower(btrim(name))) stored not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique (household_id,name_key), unique(id,household_id)
);
create table public.ingredients (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 100),
  name_key text generated always as (lower(btrim(name))) stored not null,
  grocery_category_id uuid not null,
  default_unit public.measurement_unit not null default 'piece',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (grocery_category_id,household_id) references public.grocery_categories(id,household_id),
  unique(household_id,name_key), unique(id,household_id)
);
create index ingredients_category on public.ingredients(grocery_category_id,household_id);
create table public.food_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  category_id uuid not null,
  title text not null check (length(btrim(title)) between 1 and 120),
  description text not null default '' check (length(description) <= 2000),
  default_servings numeric not null default 2 check (default_servings > 0 and default_servings <= 1000),
  instructions text not null default '' check (length(instructions) <= 20000),
  prep_minutes integer check (prep_minutes between 1 and 10080),
  is_favorite boolean not null default false,
  image_path text check (image_path is null or (image_path like household_id::text || '/%' and image_path !~ '\.\.')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (category_id,household_id) references public.food_categories(id,household_id),
  unique(id,household_id)
);
create index food_items_category on public.food_items(category_id,household_id);
create index food_items_household_updated on public.food_items(household_id,updated_at desc);
create table public.food_item_ingredients (
  id uuid primary key default gen_random_uuid(), household_id uuid not null references public.households(id) on delete cascade,
  food_item_id uuid not null, ingredient_id uuid not null,
  quantity numeric not null check (quantity > 0 and quantity <= 1000000),
  unit public.measurement_unit not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (food_item_id,household_id) references public.food_items(id,household_id) on delete cascade,
  foreign key (ingredient_id,household_id) references public.ingredients(id,household_id),
  unique(food_item_id,ingredient_id,unit)
);
create index food_item_ingredients_ingredient on public.food_item_ingredients(ingredient_id,household_id);
create index food_item_ingredients_household on public.food_item_ingredients(household_id);
create table public.weekly_plans (
  id uuid primary key default gen_random_uuid(), household_id uuid not null references public.households(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(household_id,week_start), unique(id,household_id)
);
create table public.planned_meals (
  id uuid primary key default gen_random_uuid(), household_id uuid not null references public.households(id) on delete cascade,
  weekly_plan_id uuid not null, food_item_id uuid not null,
  day_index integer not null check (day_index between 0 and 6),
  slot public.meal_slot not null,
  servings numeric not null check (servings > 0 and servings <= 1000),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (weekly_plan_id,household_id) references public.weekly_plans(id,household_id) on delete cascade,
  foreign key (food_item_id,household_id) references public.food_items(id,household_id) on delete cascade
);
create index planned_meals_plan on public.planned_meals(weekly_plan_id,household_id);
create index planned_meals_food on public.planned_meals(food_item_id,household_id);
create table public.grocery_item_states (
  id uuid primary key default gen_random_uuid(), household_id uuid not null references public.households(id) on delete cascade,
  weekly_plan_id uuid not null, ingredient_id uuid not null,
  unit public.measurement_unit not null check (unit in ('g','ml','piece','pack')),
  purchased boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (weekly_plan_id,household_id) references public.weekly_plans(id,household_id) on delete cascade,
  foreign key (ingredient_id,household_id) references public.ingredients(id,household_id) on delete cascade,
  unique(weekly_plan_id,ingredient_id,unit)
);
create index grocery_item_states_household on public.grocery_item_states(household_id);
create index grocery_item_states_ingredient on public.grocery_item_states(ingredient_id,household_id);
create table public.manual_grocery_items (
  id uuid primary key default gen_random_uuid(), household_id uuid not null references public.households(id) on delete cascade,
  weekly_plan_id uuid not null, grocery_category_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 100),
  quantity numeric not null default 1 check (quantity > 0 and quantity <= 1000000),
  unit public.measurement_unit not null default 'piece', purchased boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key (weekly_plan_id,household_id) references public.weekly_plans(id,household_id) on delete cascade,
  foreign key (grocery_category_id,household_id) references public.grocery_categories(id,household_id)
);
create index manual_grocery_items_plan on public.manual_grocery_items(weekly_plan_id,household_id);
create index manual_grocery_items_category on public.manual_grocery_items(grocery_category_id,household_id);
create table public.storage_cleanup_queue (
  id uuid primary key default gen_random_uuid(), household_id uuid not null references public.households(id) on delete cascade,
  path text not null unique check (path like household_id::text || '/%' and path !~ '\.\.'),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index storage_cleanup_queue_household on public.storage_cleanup_queue(household_id);

create function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;
do $$ declare t text; begin
  foreach t in array array['profiles','households','household_members','household_invitations','food_categories','grocery_categories','ingredients','food_items','food_item_ingredients','weekly_plans','planned_meals','grocery_item_states','manual_grocery_items','storage_cleanup_queue'] loop
    execute format('create trigger touch_updated_at before update on public.%I for each row execute function public.touch_updated_at()',t);
    execute format('alter table public.%I enable row level security',t);
  end loop;
end $$;

-- Definer helpers avoid recursive membership policies. No user-provided actor IDs.
create function public.is_household_member(p_household uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.household_members where household_id=p_household and user_id=(select auth.uid()));
$$;
create function public.is_household_owner(p_household uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists(select 1 from public.households where id=p_household and owner_id=(select auth.uid()));
$$;
create policy profiles_read on public.profiles for select to authenticated using (
  id=(select auth.uid()) or exists(select 1 from public.household_members m join public.household_members mine on m.household_id=mine.household_id where m.user_id=profiles.id and mine.user_id=(select auth.uid()))
);
create policy profiles_update on public.profiles for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy households_read on public.households for select to authenticated using(public.is_household_member(id));
create policy households_update on public.households for update to authenticated using(public.is_household_owner(id)) with check(public.is_household_owner(id));
create policy members_read on public.household_members for select to authenticated using(public.is_household_member(household_id));
create policy invitations_read on public.household_invitations for select to authenticated using(public.is_household_owner(household_id));
do $$ declare t text; begin
  foreach t in array array['food_categories','grocery_categories','ingredients','food_items','food_item_ingredients','weekly_plans','planned_meals','grocery_item_states','manual_grocery_items'] loop
    execute format('create policy household_read on public.%I for select to authenticated using(public.is_household_member(household_id))',t);
    execute format('create policy household_insert on public.%I for insert to authenticated with check(public.is_household_member(household_id))',t);
    execute format('create policy household_update on public.%I for update to authenticated using(public.is_household_member(household_id)) with check(public.is_household_member(household_id))',t);
    execute format('create policy household_delete on public.%I for delete to authenticated using(public.is_household_member(household_id))',t);
  end loop;
end $$;
create policy cleanup_read on public.storage_cleanup_queue for select to authenticated using(public.is_household_member(household_id));
create policy cleanup_insert on public.storage_cleanup_queue for insert to authenticated with check(public.is_household_member(household_id));
create policy cleanup_delete on public.storage_cleanup_queue for delete to authenticated using(public.is_household_member(household_id));

create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles(id,display_name) values(new.id,left(coalesce(new.raw_user_meta_data->>'display_name',''),100));
  return new;
end $$;
create trigger home_menu_new_user after insert on auth.users for each row execute function public.handle_new_user();
insert into public.profiles(id,display_name) select id,left(coalesce(raw_user_meta_data->>'display_name',''),100) from auth.users on conflict do nothing;

create function public.create_household(p_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare h uuid; begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  insert into public.households(name,owner_id) values(btrim(p_name),auth.uid()) returning id into h;
  insert into public.household_members(household_id,user_id,role) values(h,auth.uid(),'owner');
  insert into public.food_categories(household_id,name) select h,unnest(array['Breakfast','Lunch','Dinner','Snacks','Desserts','Drinks']);
  insert into public.grocery_categories(household_id,name) select h,unnest(array['Produce','Meat & seafood','Dairy & eggs','Bakery','Pantry','Frozen','Other']);
  return h;
end $$;
create function public.create_invitation(p_household uuid,p_email text default null) returns text language plpgsql security definer set search_path = '' as $$
declare token text; begin
  if not public.is_household_owner(p_household) then raise exception 'Owner access required'; end if;
  token := encode(extensions.gen_random_bytes(32),'hex');
  insert into public.household_invitations(household_id,token_hash,invited_email) values(p_household,encode(extensions.digest(token,'sha256'),'hex'),nullif(lower(btrim(p_email)),''));
  return token;
end $$;
create function public.accept_invitation(p_token text) returns uuid language plpgsql security definer set search_path = '' as $$
declare inv public.household_invitations; email text; begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  select * into inv from public.household_invitations where token_hash=encode(extensions.digest(btrim(p_token),'sha256'),'hex') for update;
  if not found or inv.used_at is not null or inv.revoked_at is not null or inv.expires_at <= now() then raise exception 'Invitation is invalid or expired'; end if;
  select lower(u.email) into email from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null;
  if email is null then raise exception 'Confirm your email before joining'; end if;
  if inv.invited_email is not null and inv.invited_email<>email then raise exception 'Invitation is for a different email'; end if;
  insert into public.household_members(household_id,user_id) values(inv.household_id,auth.uid()) on conflict do nothing;
  update public.household_invitations set used_by=auth.uid(),used_at=now() where id=inv.id;
  return inv.household_id;
end $$;
create function public.revoke_invitation(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
begin update public.household_invitations set revoked_at=now() where id=p_id and public.is_household_owner(household_id); if not found then raise exception 'Invitation not found or forbidden'; end if; end $$;
create function public.remove_household_member(p_household uuid,p_user uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  -- Serialize with invitation acceptance for the same membership.
  perform pg_advisory_xact_lock(hashtextextended(p_household::text,0));
  if not public.is_household_owner(p_household) and auth.uid() is distinct from p_user then raise exception 'Owner access required'; end if;
  if exists(select 1 from public.households where id=p_household and owner_id=p_user) then raise exception 'The owner cannot be removed'; end if;
  delete from public.household_members where household_id=p_household and user_id=p_user;
end $$;

create function public.ensure_week(p_household uuid,p_week date) returns uuid language plpgsql set search_path = '' as $$
declare result uuid; begin
  insert into public.weekly_plans(household_id,week_start) values(p_household,p_week)
  on conflict(household_id,week_start) do update set week_start=excluded.week_start returning id into result;
  return result;
end $$;
create function public.save_recipe(p_recipe jsonb,p_ingredients jsonb) returns uuid language plpgsql set search_path = '' as $$
declare r uuid := coalesce((p_recipe->>'id')::uuid,gen_random_uuid()); h uuid := (p_recipe->>'household_id')::uuid; begin
  if not public.is_household_member(h) then raise exception 'Household access required'; end if;
  if p_ingredients is null or jsonb_typeof(p_ingredients) is distinct from 'array' then raise exception 'Add between 1 and 100 ingredients'; end if;
  if jsonb_array_length(p_ingredients) not between 1 and 100 then raise exception 'Add between 1 and 100 ingredients'; end if;
  insert into public.food_items(id,household_id,category_id,title,description,default_servings,instructions,prep_minutes,is_favorite,image_path)
  values(r,h,(p_recipe->>'category_id')::uuid,btrim(p_recipe->>'title'),coalesce(p_recipe->>'description',''),(p_recipe->>'default_servings')::numeric,coalesce(p_recipe->>'instructions',''),(p_recipe->>'prep_minutes')::integer,coalesce((p_recipe->>'is_favorite')::boolean,false),p_recipe->>'image_path')
  on conflict(id) do update set category_id=excluded.category_id,title=excluded.title,description=excluded.description,default_servings=excluded.default_servings,instructions=excluded.instructions,prep_minutes=excluded.prep_minutes,is_favorite=excluded.is_favorite,image_path=excluded.image_path
  where food_items.household_id=h;
  if not found then raise exception 'Recipe not found or forbidden'; end if;
  delete from public.food_item_ingredients where food_item_id=r;
  insert into public.food_item_ingredients(household_id,food_item_id,ingredient_id,quantity,unit)
  select h,r,(v->>'ingredient_id')::uuid,(v->>'quantity')::numeric,(v->>'unit')::public.measurement_unit from jsonb_array_elements(p_ingredients) v;
  return r;
end $$;
create function public.copy_plan(p_household uuid,p_source date,p_target date,p_source_day integer default null,p_target_day integer default null) returns void language plpgsql set search_path = '' as $$
declare target_id uuid; source_id uuid; begin
  if not public.is_household_member(p_household) then raise exception 'Household access required'; end if;
  if (p_source_day is null) <> (p_target_day is null) or (p_source_day is not null and (p_source_day not between 0 and 6 or p_target_day not between 0 and 6)) then raise exception 'Invalid day'; end if;
  if p_source=p_target and (p_source_day is null or p_source_day=p_target_day) then raise exception 'Choose a different destination'; end if;
  -- Consistent household lock orders concurrent copy operations.
  perform pg_advisory_xact_lock(hashtextextended(p_household::text,0));
  select id into source_id from public.weekly_plans where household_id=p_household and week_start=p_source;
  if source_id is null or not exists(select 1 from public.planned_meals where weekly_plan_id=source_id and (p_source_day is null or day_index=p_source_day)) then raise exception 'No meals to copy'; end if;
  target_id:=public.ensure_week(p_household,p_target);
  if p_source_day is null then delete from public.planned_meals where weekly_plan_id=target_id; end if;
  insert into public.planned_meals(household_id,weekly_plan_id,food_item_id,day_index,slot,servings)
  select p_household,target_id,food_item_id,coalesce(p_target_day,day_index),slot,servings from public.planned_meals where weekly_plan_id=source_id and (p_source_day is null or day_index=p_source_day);
  -- Manual grocery rows and purchased state deliberately survive plan replacement.
end $$;

create function public.queue_unused_image() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.image_path is not null and (tg_op='DELETE' or old.image_path is distinct from new.image_path) and exists(select 1 from public.households where id=old.household_id) then
    insert into public.storage_cleanup_queue(household_id,path) values(old.household_id,old.image_path) on conflict do nothing;
  end if;
  return null;
end $$;
create trigger food_image_cleanup after update of image_path or delete on public.food_items for each row execute function public.queue_unused_image();

-- Explicit grants: automatic Data API exposure is disabled on the target project.
grant usage on schema public to authenticated;
grant usage on type public.measurement_unit,public.meal_slot,public.household_role to authenticated;
revoke all on public.profiles,public.households,public.household_members,public.household_invitations,public.food_categories,public.grocery_categories,public.ingredients,public.food_items,public.food_item_ingredients,public.weekly_plans,public.planned_meals,public.grocery_item_states,public.manual_grocery_items,public.storage_cleanup_queue from public,anon,authenticated;
grant select on public.profiles,public.households,public.household_members,public.household_invitations to authenticated;
grant update(display_name) on public.profiles to authenticated;
grant update(name) on public.households to authenticated;
grant select,insert,update,delete on public.food_categories,public.grocery_categories,public.ingredients,public.food_items,public.food_item_ingredients,public.weekly_plans,public.planned_meals,public.grocery_item_states,public.manual_grocery_items to authenticated;
grant select,insert,delete on public.storage_cleanup_queue to authenticated;
revoke all on function public.touch_updated_at(),public.handle_new_user(),public.queue_unused_image() from public,anon,authenticated;
revoke all on function public.is_household_member(uuid),public.is_household_owner(uuid),public.create_household(text),public.create_invitation(uuid,text),public.accept_invitation(text),public.revoke_invitation(uuid),public.remove_household_member(uuid,uuid),public.ensure_week(uuid,date),public.save_recipe(jsonb,jsonb),public.copy_plan(uuid,date,date,integer,integer) from public,anon;
grant execute on function public.is_household_member(uuid),public.is_household_owner(uuid),public.create_household(text),public.create_invitation(uuid,text),public.accept_invitation(text),public.revoke_invitation(uuid),public.remove_household_member(uuid,uuid),public.ensure_week(uuid,date),public.save_recipe(jsonb,jsonb),public.copy_plan(uuid,date,date,integer,integer) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values('food-images','food-images',false,2097152,array['image/jpeg']) on conflict(id) do nothing;
-- Restrictive guards keep existing permissive policies for other buckets from
-- accidentally exposing this bucket. Other buckets retain their own behavior.
create policy home_menu_storage_guard on storage.objects as restrictive for all to authenticated
  using(bucket_id<>'food-images' or exists(select 1 from public.household_members where user_id=(select auth.uid()) and household_id::text=(storage.foldername(name))[1]))
  with check(bucket_id<>'food-images' or exists(select 1 from public.household_members where user_id=(select auth.uid()) and household_id::text=(storage.foldername(name))[1]));
create policy home_menu_storage_anon_guard on storage.objects as restrictive for all to anon
  using(bucket_id<>'food-images') with check(bucket_id<>'food-images');
create policy food_images_read on storage.objects for select to authenticated using(bucket_id='food-images' and exists(select 1 from public.household_members where user_id=(select auth.uid()) and household_id::text=(storage.foldername(name))[1]));
create policy food_images_insert on storage.objects for insert to authenticated with check(bucket_id='food-images' and exists(select 1 from public.household_members where user_id=(select auth.uid()) and household_id::text=(storage.foldername(name))[1]));
create policy food_images_delete on storage.objects for delete to authenticated using(bucket_id='food-images' and exists(select 1 from public.household_members where user_id=(select auth.uid()) and household_id::text=(storage.foldername(name))[1]));
-- Replacements use a fresh object path. No Storage UPDATE policy is needed.
