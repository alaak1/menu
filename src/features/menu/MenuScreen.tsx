import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Card,
  Chips,
  Empty,
  ErrorBox,
  Field,
  Icon,
  IconButton,
  Loading,
  PageHeader,
  Row,
  Screen,
  T,
  useTask,
} from '../../components/ui';
import { FoodImage } from '../../components/FoodImage';
import { useCatalog } from '../../hooks/data';
import { useHousehold } from '../household/context';
import { useTheme } from '../../theme/ThemeProvider';
import { client, check } from '../../lib/supabase';
import type { Catalog, FoodItem } from '../../types/models';
import { AddMealSheet } from '../planner/AddMealSheet';
export function useFavorite() {
  const cache = useQueryClient();
  const { household } = useHousehold();
  const key = ['catalog', household?.id];
  return useMutation({
    mutationFn: async (food: FoodItem) => {
      check(
        await client()
          .from('food_items')
          .update({ is_favorite: !food.is_favorite })
          .eq('id', food.id)
          .eq('household_id', food.household_id),
      );
    },
    onMutate: async (food) => {
      await cache.cancelQueries({ queryKey: key });
      const previous = cache.getQueryData<Catalog>(key);
      cache.setQueryData<Catalog>(key, (old) =>
        old
          ? {
              ...old,
              foods: old.foods.map((f) =>
                f.id === food.id ? { ...f, is_favorite: !f.is_favorite } : f,
              ),
            }
          : old,
      );
      return { previous };
    },
    onError: (_error, _food, context) => {
      if (context?.previous) cache.setQueryData(key, context.previous);
    },
    onSettled: () => cache.invalidateQueries({ queryKey: key }),
  });
}
export function MenuScreen() {
  const query = useCatalog();
  const { household } = useHousehold();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [search, setSearch] = useState(''),
    [category, setCategory] = useState('all'),
    [favorites, setFavorites] = useState(false),
    [meal, setMeal] = useState<FoodItem | null>(null);
  const favorite = useFavorite();
  const { run } = useTask();
  const catalog = query.data;
  const normalized = search.trim().toLowerCase();
  const ingredientMatches = new Set(
    catalog?.ingredients.filter((i) => i.name.toLowerCase().includes(normalized)).map((i) => i.id),
  );
  const foodMatches = new Set(
    catalog?.recipeIngredients
      .filter((i) => ingredientMatches.has(i.ingredient_id))
      .map((i) => i.food_item_id),
  );
  const foods =
    catalog?.foods.filter(
      (f) =>
        (category === 'all' || f.category_id === category) &&
        (!favorites || f.is_favorite) &&
        (!normalized ||
          `${f.title} ${f.description}`.toLowerCase().includes(normalized) ||
          foodMatches.has(f.id)),
    ) ?? [];
  return (
    <Screen onRefresh={() => void query.refetch()} refreshing={query.isRefetching}>
      <PageHeader
        eyebrow={household?.name ?? 'Your kitchen'}
        title="What sounds good?"
        subtitle="The dishes you love. All in one happy place."
        action={
          <IconButton name="add" label="Create a recipe" onPress={() => router.push('/recipe')} />
        }
      />
      <Card style={{ backgroundColor: colors.accentSoft, borderWidth: 0, padding: 24 }}>
        <Row>
          <View style={{ flex: 1, gap: 8 }}>
            <T kind="caption" style={{ color: colors.accent, letterSpacing: 2 }}>
              FROM YOUR KITCHEN, WITH LOVE
            </T>
            <T kind="heading">Less wondering.{`\n`}More home cooking.</T>
            <T style={{ color: colors.muted }}>
              {catalog?.foods.length
                ? `${catalog.foods.length} recipes worth gathering around.`
                : 'Build a menu that feels like home.'}
            </T>
          </View>
          <Icon name="leaf-outline" size={64} color={colors.accent} />
        </Row>
        <Button
          label="Plan something delicious"
          variant="ghost"
          icon="arrow-forward"
          style={{ alignSelf: 'flex-start', paddingLeft: 0 }}
          onPress={() => router.push('/planner')}
        />
      </Card>
      <Row>
        <View style={{ flex: 1 }}>
          <Field
            label="Find your next favorite"
            placeholder="Search dishes or ingredients…"
            value={search}
            onChangeText={setSearch}
          />
        </View>
        <View style={{ alignSelf: 'flex-end' }}>
          <IconButton
            name={favorites ? 'heart' : 'heart-outline'}
            label={favorites ? 'Show all recipes' : 'Show favorites'}
            color={favorites ? colors.warm : colors.accent}
            onPress={() => setFavorites((v) => !v)}
          />
        </View>
      </Row>
      {catalog ? (
        <Chips
          options={[
            { label: 'All dishes', value: 'all' },
            ...catalog.categories.map((c) => ({ label: c.name, value: c.id })),
          ]}
          value={category}
          onChange={setCategory}
        />
      ) : null}
      <Row style={{ justifyContent: 'space-between' }}>
        <T kind="heading">{favorites ? 'Your favorites' : 'Your home menu'}</T>
        <T kind="caption" style={{ color: colors.muted }}>
          {foods.length} {foods.length === 1 ? 'dish' : 'dishes'}
        </T>
      </Row>
      {query.isPending ? (
        <Loading />
      ) : query.error ? (
        <ErrorBox error={query.error} retry={() => void query.refetch()} />
      ) : foods.length ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
          {foods.map((food) => (
            <View
              key={food.id}
              style={{
                width: width >= 800 ? '48%' : '100%',
                backgroundColor: colors.surface,
                borderRadius: 24,
                borderWidth: 1,
                borderColor: colors.border,
                overflow: 'hidden',
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`View ${food.title}`}
                onPress={() => router.push({ pathname: '/food/[id]', params: { id: food.id } })}
              >
                <FoodImage path={food.image_path} />
                <View style={{ padding: 20, paddingBottom: 8, gap: 8 }}>
                  <T
                    kind="caption"
                    style={{ color: colors.accent, letterSpacing: 1.5, textTransform: 'uppercase' }}
                  >
                    {catalog?.categories.find((c) => c.id === food.category_id)?.name}
                  </T>
                  <T kind="heading">{food.title}</T>
                  <T numberOfLines={2} style={{ color: colors.muted }}>
                    {food.description || 'A little homemade happiness.'}
                  </T>
                  <Row>
                    <Icon name="time-outline" size={15} color={colors.muted} />
                    <T kind="caption" style={{ color: colors.muted }}>
                      {food.prep_minutes ? `${food.prep_minutes} min` : 'Take your time'} ·{' '}
                      {food.default_servings} servings
                    </T>
                  </Row>
                </View>
              </Pressable>
              <Row style={{ padding: 16, paddingTop: 8, justifyContent: 'space-between' }}>
                <Button
                  label="Add to week"
                  variant="secondary"
                  icon="add"
                  onPress={() => setMeal(food)}
                />
                <IconButton
                  name={food.is_favorite ? 'heart' : 'heart-outline'}
                  label={`${food.is_favorite ? 'Unfavorite' : 'Favorite'} ${food.title}`}
                  color={food.is_favorite ? colors.warm : colors.muted}
                  onPress={() => void run(() => favorite.mutateAsync(food))}
                />
              </Row>
            </View>
          ))}
        </View>
      ) : (
        <Empty
          title={
            search || favorites || category !== 'all' ? 'No dishes found' : 'Your menu starts here'
          }
          message={
            search || favorites || category !== 'all'
              ? 'Try another ingredient or change your filters.'
              : 'Save a family favorite and make it part of your week.'
          }
          action={<Button label="Add a recipe" icon="add" onPress={() => router.push('/recipe')} />}
        />
      )}
      <AddMealSheet visible={!!meal} food={meal} onClose={() => setMeal(null)} />
    </Screen>
  );
}
