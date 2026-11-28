import { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { Controller, useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as Crypto from 'expo-crypto';
import {
  Button,
  Card,
  ErrorBox,
  Field,
  IconButton,
  Loading,
  NumberField,
  PageHeader,
  Row,
  Screen,
  Select,
  Sheet,
  T,
  useTask,
} from '../../components/ui';
import { FoodImage } from '../../components/FoodImage';
import { useAction, useCatalog } from '../../hooks/data';
import { useHousehold } from '../household/context';
import { recipeSchema, type RecipeValues } from '../../lib/validation';
import type { Catalog, FoodItem, Unit } from '../../types/models';
import { UNITS } from '../../types/models';
import { api } from '../../services/api';
import {
  discardUpload,
  pickFoodImage,
  uploadFoodImage,
  type PickedImage,
} from '../../services/images';
import { IngredientForm } from '../ingredients/IngredientForm';
import { useTheme } from '../../theme/ThemeProvider';
import { client, check } from '../../lib/supabase';
export function RecipeScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const query = useCatalog();
  if (query.isPending)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (query.error || !query.data)
    return (
      <Screen>
        <ErrorBox error={query.error} retry={() => void query.refetch()} />
      </Screen>
    );
  const food = query.data.foods.find((f) => f.id === id);
  if (id && !food)
    return (
      <Screen>
        <ErrorBox error={new Error('Recipe no longer exists in this household.')} />
        <Button label="Back to menu" onPress={() => router.replace('/')} />
      </Screen>
    );
  return <RecipeForm key={id ?? 'new'} catalog={query.data} food={food} />;
}
function RecipeForm({ catalog, food }: { catalog: Catalog; food?: FoodItem }) {
  const { household } = useHousehold();
  const { colors } = useTheme();
  const { run, busy, toast } = useTask();
  const [recipeId] = useState(() => food?.id ?? Crypto.randomUUID());
  const [picked, setPicked] = useState<PickedImage | null>(null),
    [imagePath, setImagePath] = useState(food?.image_path ?? null),
    [progress, setProgress] = useState<number | null>(null),
    [newIngredient, setNewIngredient] = useState<number | null>(null),
    [categoryOpen, setCategoryOpen] = useState(false),
    [categoryName, setCategoryName] = useState('');
  const {
    control,
    handleSubmit,
    formState: { errors },
    setValue,
  } = useForm<RecipeValues>({
    resolver: zodResolver(recipeSchema),
    defaultValues: {
      title: food?.title ?? '',
      description: food?.description ?? '',
      category_id: food?.category_id ?? catalog.categories[0]?.id ?? '',
      default_servings: food?.default_servings ?? 2,
      instructions: food?.instructions ?? '',
      prep_minutes: food?.prep_minutes ?? null,
      is_favorite: food?.is_favorite ?? false,
      ingredients: food
        ? catalog.recipeIngredients
            .filter((i) => i.food_item_id === food.id)
            .map((i) => ({ ingredient_id: i.ingredient_id, quantity: i.quantity, unit: i.unit }))
        : [],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'ingredients' });
  const save = useAction(async (values: RecipeValues) => {
    let uploaded: string | null = null;
    try {
      if (picked) {
        setProgress(0);
        uploaded = await uploadFoodImage(household!.id, picked, setProgress);
      }
      await api.saveRecipe(household!.id, recipeId, values, uploaded ?? imagePath);
    } catch (error) {
      if (uploaded)
        await discardUpload(household!.id, uploaded).catch(() =>
          toast(
            'The recipe was not saved. A photo cleanup could not finish; retry cleanup in Settings.',
          ),
        );
      throw error;
    } finally {
      setProgress(null);
    }
    try {
      await api.cleanup(household!.id);
    } catch {
      toast('Recipe saved. Old photo cleanup will be retried from Settings.');
    }
  }, 'catalog');
  const addCategory = useAction(async () => {
    const name = categoryName.trim();
    if (!name || name.length > 60) throw new Error('Use 1–60 characters for a category.');
    const result = await client()
      .from('food_categories')
      .insert({ household_id: household!.id, name })
      .select()
      .single();
    check(result);
    if (result.data) setValue('category_id', result.data.id);
  }, 'catalog');
  const submit = handleSubmit((values) =>
    run(async () => {
      await save.mutateAsync(values);
      if (router.canGoBack()) router.back();
      else router.replace('/');
    }, 'Recipe saved to your menu'),
  );
  return (
    <Screen style={{ maxWidth: 720 }}>
      <PageHeader
        eyebrow="Made by you"
        title={food ? 'A little refinement.' : 'Something delicious.'}
        action={
          <IconButton
            name="close"
            label="Close recipe editor"
            onPress={() => {
              if (!busy) {
                if (router.canGoBack()) router.back();
                else router.replace('/');
              }
            }}
          />
        }
      />
      <View style={{ borderRadius: 24, overflow: 'hidden' }}>
        <FoodImage
          key={picked?.uri ?? imagePath}
          uri={picked?.uri}
          path={imagePath}
          style={{ height: 240 }}
        />
      </View>
      <Row style={{ flexWrap: 'wrap' }}>
        <Button
          label="Choose photo"
          icon="image-outline"
          variant="secondary"
          busy={busy}
          onPress={() =>
            void run(async () => {
              const image = await pickFoodImage(false);
              if (image) setPicked(image);
            })
          }
        />
        <Button
          label="Camera"
          icon="camera-outline"
          variant="ghost"
          busy={busy}
          onPress={() =>
            void run(async () => {
              const image = await pickFoodImage(true);
              if (image) setPicked(image);
            })
          }
        />
        {picked || imagePath ? (
          <Button
            label="Remove photo"
            variant="danger"
            onPress={() => {
              setPicked(null);
              setImagePath(null);
            }}
          />
        ) : null}
      </Row>
      <T kind="caption" style={{ color: colors.muted }}>
        Photos are resized to 1200px and compressed before upload.
      </T>
      <Card>
        <Controller
          control={control}
          name="title"
          render={({ field }) => (
            <Field
              label="Recipe name"
              placeholder="Sunday roast, grandma's way"
              value={field.value}
              onChangeText={field.onChange}
              error={errors.title?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="description"
          render={({ field }) => (
            <Field
              label="A few words about it"
              placeholder="What makes this one a favorite?"
              value={field.value}
              onChangeText={field.onChange}
              multiline
              style={{ minHeight: 90 }}
              error={errors.description?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="category_id"
          render={({ field }) => (
            <Select
              label="Category"
              options={catalog.categories.map((c) => ({ label: c.name, value: c.id }))}
              value={field.value}
              onChange={field.onChange}
            />
          )}
        />
        {errors.category_id ? (
          <T style={{ color: colors.danger }}>{errors.category_id.message}</T>
        ) : null}
        <Button
          label="Create a category"
          variant="ghost"
          icon="add"
          onPress={() => setCategoryOpen(true)}
        />
        <Controller
          control={control}
          name="default_servings"
          render={({ field }) => (
            <NumberField
              label="Recipe servings"
              value={field.value}
              onChange={(v) => field.onChange(v ?? 0)}
              error={errors.default_servings?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="prep_minutes"
          render={({ field }) => (
            <NumberField
              label="Preparation time in minutes (optional)"
              value={field.value}
              onChange={field.onChange}
              error={errors.prep_minutes?.message}
            />
          )}
        />
      </Card>
      <View style={{ gap: 14 }}>
        <T kind="heading">The good ingredients</T>
        <T style={{ color: colors.muted }}>
          Quantities are for the full recipe. Your grocery list adjusts them to the servings in your
          planner.
        </T>
        {fields.map((row, index) => (
          <Card key={row.id}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T kind="label">Ingredient {index + 1}</T>
              <IconButton
                name="close"
                label={`Remove ingredient ${index + 1}`}
                onPress={() => remove(index)}
              />
            </Row>
            <Controller
              control={control}
              name={`ingredients.${index}.ingredient_id`}
              render={({ field }) => (
                <Select
                  label={`Ingredient ${index + 1} name`}
                  value={field.value}
                  options={catalog.ingredients.map((i) => ({ label: i.name, value: i.id }))}
                  onChange={(id) => {
                    field.onChange(id);
                    setValue(
                      `ingredients.${index}.unit`,
                      catalog.ingredients.find((i) => i.id === id)?.default_unit ?? 'g',
                    );
                  }}
                />
              )}
            />
            {errors.ingredients?.[index]?.ingredient_id ? (
              <T style={{ color: colors.danger }}>
                {errors.ingredients[index]?.ingredient_id?.message}
              </T>
            ) : null}
            <Button
              label="Create a new ingredient"
              variant="ghost"
              onPress={() => setNewIngredient(index)}
            />
            <Controller
              control={control}
              name={`ingredients.${index}.quantity`}
              render={({ field }) => (
                <NumberField
                  label="Quantity"
                  value={field.value}
                  onChange={(v) => field.onChange(v ?? 0)}
                  error={errors.ingredients?.[index]?.quantity?.message}
                />
              )}
            />
            <Controller
              control={control}
              name={`ingredients.${index}.unit`}
              render={({ field }) => (
                <Select
                  label="Unit"
                  value={field.value}
                  options={UNITS.map((u) => ({ label: u, value: u }))}
                  onChange={(v) => field.onChange(v as Unit)}
                />
              )}
            />
          </Card>
        ))}
        {errors.ingredients?.message || errors.ingredients?.root?.message ? (
          <T style={{ color: colors.danger }}>
            {errors.ingredients.message ?? errors.ingredients.root?.message}
          </T>
        ) : null}
        <Button
          label="Add ingredient"
          icon="add"
          variant="secondary"
          onPress={() => append({ ingredient_id: '', quantity: 1, unit: 'g' })}
        />
      </View>
      <Card>
        <T kind="heading">How it comes together</T>
        <Controller
          control={control}
          name="instructions"
          render={({ field }) => (
            <Field
              label="Preparation instructions (optional)"
              multiline
              style={{ minHeight: 180 }}
              placeholder="1. Start with something fresh…"
              value={field.value}
              onChangeText={field.onChange}
              error={errors.instructions?.message}
            />
          )}
        />
      </Card>
      {progress !== null ? (
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress * 100)}
          style={{ gap: 8 }}
        >
          <T>
            {progress === 1
              ? 'Saving your recipe…'
              : `Uploading photo · ${Math.round(progress * 100)}%`}
          </T>
          <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.border }}>
            <View
              style={{
                height: 6,
                borderRadius: 3,
                width: `${progress * 100}%`,
                backgroundColor: colors.accent,
              }}
            />
          </View>
        </View>
      ) : null}
      <Button label="Save to my menu" icon="checkmark" busy={busy} onPress={() => void submit()} />
      <Sheet
        visible={newIngredient !== null}
        title="Meet a new ingredient"
        onClose={() => setNewIngredient(null)}
      >
        {newIngredient !== null ? (
          <IngredientForm
            onSaved={(ingredient) => {
              setValue(`ingredients.${newIngredient}.ingredient_id`, ingredient.id);
              setValue(`ingredients.${newIngredient}.unit`, ingredient.default_unit);
              setNewIngredient(null);
            }}
          />
        ) : null}
      </Sheet>
      <Sheet
        visible={categoryOpen}
        title="A new kind of delicious"
        onClose={() => setCategoryOpen(false)}
      >
        <Field label="Category name" value={categoryName} onChangeText={setCategoryName} />
        <Button
          label="Create category"
          busy={busy}
          onPress={() =>
            void run(async () => {
              await addCategory.mutateAsync();
              setCategoryOpen(false);
              setCategoryName('');
            })
          }
        />
      </Sheet>
    </Screen>
  );
}
