-- Return only ten recipes per request. Search/filter before limiting results.
create index if not exists food_items_household_created_id
  on public.food_items(household_id, created_at desc, id);

create function public.get_menu_page(
  p_household uuid,
  p_page integer default 1,
  p_search text default '',
  p_category uuid default null,
  p_favorites boolean default false
) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare result jsonb; term text := lower(btrim(coalesce(p_search,'')));
begin
  if not public.is_household_member(p_household) then
    raise exception 'Household access required' using errcode='42501';
  end if;
  if p_page is null or p_page < 1 then raise exception 'Page must be a positive integer'; end if;
  if length(term)>200 then raise exception 'Search must be 200 characters or fewer'; end if;
  with filtered as materialized (
    select f.id from public.food_items f
    where f.household_id=p_household
      and (p_category is null or f.category_id=p_category)
      and (not coalesce(p_favorites,false) or f.is_favorite)
      and (term='' or position(term in lower(f.title))>0
        or position(term in lower(f.description))>0
        or exists(
          select 1 from public.food_item_ingredients r
          join public.ingredients i on i.id=r.ingredient_id and i.household_id=r.household_id
          where r.food_item_id=f.id and r.household_id=p_household
            and position(term in lower(i.name))>0
        ))
  ), summary as (
    select count(*) as total, greatest(1,ceil(count(*)/10.0)::integer) as page_count from filtered
  ), bounds as (
    select total,page_count,least(p_page,page_count) as page from summary
  ), selected as (
    select f.* from public.food_items f join filtered on filtered.id=f.id
    order by f.created_at desc,f.id
    limit 10 offset (select (page-1)*10 from bounds)
  )
  select jsonb_build_object(
    'foods',coalesce((select jsonb_agg(to_jsonb(s) order by s.created_at desc,s.id) from selected s),'[]'::jsonb),
    'total',b.total,'page',b.page,'page_count',b.page_count,'page_size',10,
    'catalog_total',(select count(*) from public.food_items where household_id=p_household)
  ) into result from bounds b;
  return result;
end $$;

revoke all on function public.get_menu_page(uuid,integer,text,uuid,boolean) from public,anon;
grant execute on function public.get_menu_page(uuid,integer,text,uuid,boolean) to authenticated;
notify pgrst,'reload schema';
