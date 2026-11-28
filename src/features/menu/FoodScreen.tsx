import { useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import * as Crypto from 'expo-crypto';
import {
  Button,
  Card,
  Confirm,
  Empty,
  ErrorBox,
  Icon,
  IconButton,
  Loading,
  NumberField,
  Row,
  Screen,
  T,
  useTask,
} from '../../components/ui';
import { FoodImage } from '../../components/FoodImage';
import { useAction, useFoodDetail } from '../../hooks/data';
import { useHousehold } from '../household/context';
import { useFavorite } from './useFavorite';
import { useTheme } from '../../theme/ThemeProvider';
import { AddMealSheet } from '../planner/AddMealSheet';
import { client, check, unwrap } from '../../lib/supabase';
import { api } from '../../services/api';
import { formatQuantity, scaleServings } from '../groceries/aggregation';
import { discardUpload } from '../../services/images';
export function FoodScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useFoodDetail(id);
  const { household } = useHousehold();
  const { colors } = useTheme();
  const { run, busy, toast } = useTask();
  const [plan, setPlan] = useState(false),
    [deleting, setDeleting] = useState(false),
    [servings, setServings] = useState<number | null>(null);
  const favorite = useFavorite();
  const food = query.data?.foods.find((f) => f.id === id);
  const remove = useAction(async () => {
    check(
      await client().from('food_items').delete().eq('id', id).eq('household_id', household!.id),
    );
    try {
      await api.cleanup(household!.id);
    } catch {
      toast('Recipe removed. Retry photo cleanup in Settings.');
    }
  }, 'catalog');
  const duplicate = useAction(async () => {
    if (!food || !query.data) return;
    let path: string | null = null;
    try {
      if (food.image_path) {
        const target = `${household!.id}/${Crypto.randomUUID()}.jpg`;
        unwrap(await client().storage.from('food-images').copy(food.image_path, target));
        path = target;
      }
      return await api.saveRecipe(
        household!.id,
        Crypto.randomUUID(),
        {
          title: `${food.title.slice(0, 113)} (copy)`,
          description: food.description,
          category_id: food.category_id,
          default_servings: food.default_servings,
          instructions: food.instructions,
          prep_minutes: food.prep_minutes,
          is_favorite: false,
          ingredients: query.data.recipeIngredients
            .filter((i) => i.food_item_id === id)
            .map((i) => ({ ingredient_id: i.ingredient_id, quantity: i.quantity, unit: i.unit })),
        },
        path,
      );
    } catch (error) {
      if (path) await discardUpload(household!.id, path);
      throw error;
    }
  }, 'catalog');
  if (query.isPending)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (query.error)
    return (
      <Screen>
        <ErrorBox error={query.error} retry={() => void query.refetch()} />
      </Screen>
    );
  if (!food)
    return (
      <Screen>
        <Empty
          title="This dish has left the menu"
          message="It may have been removed by someone in your household."
          action={<Button label="Back to menu" onPress={() => router.replace('/')} />}
        />
      </Screen>
    );
  const quantity = servings ?? food.default_servings;
  return (
    <Screen style={{ maxWidth: 800 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <IconButton
          name="arrow-back"
          label="Back to menu"
          onPress={() => {
            if (router.canGoBack()) router.back();
            else router.replace('/');
          }}
        />
        <Row>
          <IconButton
            name={food.is_favorite ? 'heart' : 'heart-outline'}
            label="Toggle favorite"
            color={colors.warm}
            onPress={() => void run(() => favorite.mutateAsync(food))}
          />
          <IconButton
            name="create-outline"
            label="Edit recipe"
            onPress={() => router.push({ pathname: '/recipe', params: { id } })}
          />
        </Row>
      </Row>
      <FoodImage path={food.image_path} style={{ height: 320, borderRadius: 28 }} />
      <View style={{ gap: 12 }}>
        <T
          kind="caption"
          style={{ color: colors.accent, letterSpacing: 2, textTransform: 'uppercase' }}
        >
          {query.data?.categories.find((c) => c.id === food.category_id)?.name}
        </T>
        <T kind="title">{food.title}</T>
        {food.description ? (
          <T style={{ color: colors.muted, fontSize: 17, lineHeight: 26 }}>{food.description}</T>
        ) : null}
        <Row>
          <Icon name="time-outline" color={colors.accent} size={18} />
          <T>
            {food.prep_minutes ? `${food.prep_minutes} minutes` : 'No rush'} · Makes{' '}
            {food.default_servings} servings
          </T>
        </Row>
      </View>
      <Button label="Add to my week" icon="calendar-outline" onPress={() => setPlan(true)} />
      <Card>
        <T kind="heading">Everything you need</T>
        <NumberField
          label="Preview servings"
          value={quantity}
          onChange={(v) => setServings(v && v > 0 && v <= 1000 ? v : food.default_servings)}
        />
        {query.data?.recipeIngredients
          .filter((i) => i.food_item_id === id)
          .map((row) => (
            <Row key={row.id} style={{ justifyContent: 'space-between' }}>
              <T style={{ flex: 1 }}>
                {query.data?.ingredients.find((i) => i.id === row.ingredient_id)?.name ??
                  'Ingredient'}
              </T>
              <T kind="label" style={{ color: colors.accent }}>
                {formatQuantity(
                  scaleServings(row.quantity, food.default_servings, quantity),
                  row.unit,
                )}
              </T>
            </Row>
          ))}
      </Card>
      {food.instructions ? (
        <Card>
          <T kind="heading">Made with a little love</T>
          <T style={{ lineHeight: 27 }}>{food.instructions}</T>
        </Card>
      ) : null}
      <Row style={{ flexWrap: 'wrap' }}>
        <Button
          label="Duplicate recipe"
          icon="copy-outline"
          variant="secondary"
          busy={busy}
          onPress={() =>
            void run(async () => {
              const newId = await duplicate.mutateAsync();
              if (typeof newId === 'string')
                router.replace({ pathname: '/food/[id]', params: { id: newId } });
            }, 'A fresh copy is ready')
          }
        />
        <Button label="Delete recipe" variant="danger" onPress={() => setDeleting(true)} />
      </Row>
      <Confirm
        visible={deleting}
        title="Remove this recipe?"
        message="This also removes its meals from all weeks and updates your grocery lists. Manually added grocery items stay on your lists."
        onCancel={() => setDeleting(false)}
        busy={busy}
        onConfirm={() =>
          void run(async () => {
            await remove.mutateAsync();
            setDeleting(false);
            router.replace('/');
          }, 'Recipe removed')
        }
      />
      <AddMealSheet visible={plan} food={food} onClose={() => setPlan(false)} />
    </Screen>
  );
}
