import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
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
import { BrandLogo } from '../../components/BrandLogo';
import { useMenuCategories, useMenuPage } from '../../hooks/data';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useHousehold } from '../household/context';
import { useTheme } from '../../theme/ThemeProvider';
import type { FoodItem, MenuPage } from '../../types/models';
import { AddMealSheet } from '../planner/AddMealSheet';
import { useFavorite } from './useFavorite';
export function MenuScreen() {
  const { household } = useHousehold();
  return household ? <MenuContent key={household.id} /> : null;
}
function MenuContent() {
  const { household } = useHousehold();
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const [search, setSearch] = useState(''),
    [category, setCategory] = useState('all'),
    [favorites, setFavorites] = useState(false),
    [meal, setMeal] = useState<FoodItem | null>(null),
    [page, setPage] = useState(1);
  const normalized = useDebouncedValue(search.trim());
  const query = useMenuPage(page, { search: normalized, category, favorites });
  const categories = useMenuCategories();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const sectionY = useRef(0);
  const scrollAfterLoad = useRef(false);
  useEffect(() => {
    if (!query.data || !scrollAfterLoad.current) return;
    scrollAfterLoad.current = false;
    const frame = requestAnimationFrame(() =>
      scrollRef.current?.scrollTo({ y: sectionY.current, animated: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [query.data]);
  function changePage(next: number) {
    Keyboard.dismiss();
    scrollAfterLoad.current = true;
    setPage(next);
  }
  const favorite = useFavorite();
  const { run } = useTask();
  const foods = query.data?.foods ?? [];
  const error = query.error ?? categories.error;
  function refresh() {
    return Promise.all([query.refetch(), categories.refetch()]);
  }
  return (
    <Screen
      scrollRef={scrollRef}
      onRefresh={() => void refresh()}
      refreshing={query.isRefetching || categories.isRefetching}
    >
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
              {query.data?.catalog_total
                ? `${query.data.catalog_total} recipes worth gathering around.`
                : 'Build a menu that feels like home.'}
            </T>
          </View>
          <BrandLogo size={84} />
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
            onChangeText={(value) => {
              setSearch(value);
              setPage(1);
            }}
            maxLength={200}
          />
        </View>
        <View style={{ alignSelf: 'flex-end' }}>
          <IconButton
            name={favorites ? 'heart' : 'heart-outline'}
            label={favorites ? 'Show all recipes' : 'Show favorites'}
            color={favorites ? colors.warm : colors.accent}
            onPress={() => {
              setFavorites((v) => !v);
              setPage(1);
            }}
          />
        </View>
      </Row>
      {categories.data ? (
        <Chips
          options={[
            { label: 'All dishes', value: 'all' },
            ...categories.data.map((c) => ({ label: c.name, value: c.id })),
          ]}
          value={category}
          onChange={(value) => {
            setCategory(value);
            setPage(1);
          }}
        />
      ) : null}
      <View
        onLayout={(event) => {
          sectionY.current = event.nativeEvent.layout.y;
        }}
        style={{ gap: 16 }}
      >
        <Row style={{ justifyContent: 'space-between' }}>
          <T kind="heading">{favorites ? 'Your favorites' : 'Your home menu'}</T>
          <T kind="caption" style={{ color: colors.muted }}>
            {query.data
              ? `${query.data.total} ${query.data.total === 1 ? 'dish' : 'dishes'}`
              : '10 dishes per page'}
          </T>
        </Row>
        {query.data && query.data.total > 0 ? (
          <PageControls data={query.data} onChange={changePage} />
        ) : null}
        {query.isPending || categories.isPending ? (
          <Loading />
        ) : error ? (
          <ErrorBox error={error} retry={() => void refresh()} />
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
                      style={{
                        color: colors.accent,
                        letterSpacing: 1.5,
                        textTransform: 'uppercase',
                      }}
                    >
                      {categories.data?.find((c) => c.id === food.category_id)?.name}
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
              search || favorites || category !== 'all'
                ? 'No dishes found'
                : 'Your menu starts here'
            }
            message={
              search || favorites || category !== 'all'
                ? 'Try another ingredient or change your filters.'
                : 'Save a family favorite and make it part of your week.'
            }
            action={
              <Button label="Add a recipe" icon="add" onPress={() => router.push('/recipe')} />
            }
          />
        )}
        {query.data && foods.length > 0 && query.data.page_count > 1 ? (
          <PageControls data={query.data} onChange={changePage} />
        ) : null}
      </View>
      <AddMealSheet visible={!!meal} food={meal} onClose={() => setMeal(null)} />
    </Screen>
  );
}
function PageControls({ data, onChange }: { data: MenuPage; onChange: (page: number) => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Button
          label="Previous"
          icon="chevron-back"
          variant="secondary"
          disabled={data.page <= 1}
          onPress={() => onChange(data.page - 1)}
        />
        <T
          kind="caption"
          accessibilityLiveRegion="polite"
          style={{ color: colors.muted, textAlign: 'center', flex: 1 }}
        >
          Page {data.page} of {data.page_count}
        </T>
        <Button
          label="Next"
          icon="chevron-forward"
          variant="secondary"
          disabled={data.page >= data.page_count}
          onPress={() => onChange(data.page + 1)}
        />
      </Row>
      <T kind="caption" style={{ color: colors.muted, textAlign: 'center' }}>
        Showing {(data.page - 1) * data.page_size + 1}–
        {Math.min(data.page * data.page_size, data.total)} of {data.total}
      </T>
    </View>
  );
}
