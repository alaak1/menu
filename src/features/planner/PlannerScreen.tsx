import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import {
  Button,
  Card,
  Confirm,
  Empty,
  ErrorBox,
  IconButton,
  Loading,
  PageHeader,
  Row,
  Screen,
  Select,
  Sheet,
  T,
  useTask,
} from '../../components/ui';
import { FoodImage } from '../../components/FoodImage';
import { useAction, useCatalog, useWeek } from '../../hooks/data';
import { useHousehold } from '../household/context';
import { useTheme } from '../../theme/ThemeProvider';
import { SLOTS, type MealSlot, type PlannedMeal } from '../../types/models';
import { addDays, dateKey, parseDate, weekStart } from '../../utils/dates';
import { check, client } from '../../lib/supabase';
import { api } from '../../services/api';
import { WeekPicker } from './WeekPicker';
import { AddMealSheet } from './AddMealSheet';
export function PlannerScreen() {
  const [week, setWeek] = useState(weekStart()),
    [day, setDay] = useState((new Date().getDay() + 6) % 7),
    [add, setAdd] = useState<MealSlot | null>(null),
    [editing, setEditing] = useState<PlannedMeal | null>(null),
    [copyDay, setCopyDay] = useState(false),
    [targetDay, setTargetDay] = useState(''),
    [confirm, setConfirm] = useState<'clear' | 'copy' | null>(null);
  const query = useWeek(week),
    catalog = useCatalog();
  const { household } = useHousehold();
  const { colors } = useTheme();
  const { run, busy } = useTask();
  const action = useAction(
    async (
      command:
        { type: 'remove' | 'duplicate'; meal: PlannedMeal } | { type: 'clear' | 'copy' | 'day' },
    ) => {
      const db = client(),
        h = household!.id;
      if (command.type === 'remove')
        check(
          await db.from('planned_meals').delete().eq('id', command.meal.id).eq('household_id', h),
        );
      if (command.type === 'duplicate') {
        const m = command.meal;
        await api.addMeal(h, week, m.food_item_id, m.day_index, m.slot, m.servings);
      }
      if (command.type === 'clear' && query.data?.plan)
        check(
          await db
            .from('planned_meals')
            .delete()
            .eq('weekly_plan_id', query.data.plan.id)
            .eq('household_id', h),
        );
      if (command.type === 'copy')
        check(
          await db.rpc('copy_plan', {
            p_household: h,
            p_source: addDays(week, -7),
            p_target: week,
          }),
        );
      if (command.type === 'day') {
        if (!targetDay) throw new Error('Choose a destination day');
        check(
          await db.rpc('copy_plan', {
            p_household: h,
            p_source: week,
            p_target: week,
            p_source_day: day,
            p_target_day: Number(targetDay),
          }),
        );
      }
    },
    'week',
  );
  const meals = query.data?.meals ?? [];
  const selected = meals.filter((m) => m.day_index === day);
  const loading = query.isPending || catalog.isPending;
  const error = query.error ?? catalog.error;
  return (
    <Screen
      onRefresh={() => void Promise.all([query.refetch(), catalog.refetch()])}
      refreshing={query.isRefetching || catalog.isRefetching}
    >
      <PageHeader
        eyebrow="A calmer kind of week"
        title="Good days start here."
        subtitle="A little room for favorites. A little less “what’s for dinner?”"
      />
      <WeekPicker week={week} onChange={setWeek} />
      <Row style={{ gap: 6 }}>
        {Array.from({ length: 7 }, (_, i) => {
          const key = addDays(week, i),
            date = parseDate(key),
            active = day === i;
          return (
            <Pressable
              key={i}
              accessibilityRole="button"
              accessibilityLabel={date.toLocaleDateString('en', {
                weekday: 'long',
                month: 'short',
                day: 'numeric',
              })}
              aria-selected={active}
              onPress={() => setDay(i)}
              style={{
                flex: 1,
                minHeight: 90,
                paddingVertical: 12,
                borderRadius: 20,
                alignItems: 'center',
                gap: 7,
                backgroundColor: active ? colors.accent : colors.surface,
                borderWidth: 1,
                borderColor: key === dateKey(new Date()) ? colors.accent : colors.border,
              }}
            >
              <T kind="caption" style={{ color: active ? colors.white : colors.muted }}>
                {date.toLocaleDateString('en', { weekday: 'short' }).slice(0, 2)}
              </T>
              <T kind="label" style={{ fontSize: 20, color: active ? colors.white : colors.text }}>
                {date.getDate()}
              </T>
              <View
                style={{
                  width: 5,
                  height: 5,
                  borderRadius: 3,
                  backgroundColor: meals.some((m) => m.day_index === i)
                    ? active
                      ? colors.white
                      : colors.accent
                    : 'transparent',
                }}
              />
            </Pressable>
          );
        })}
      </Row>
      <Row style={{ justifyContent: 'space-between' }}>
        <T kind="heading">
          {parseDate(addDays(week, day)).toLocaleDateString('en', { weekday: 'long' })}&apos;s table
        </T>
        <IconButton
          name="copy-outline"
          label="Duplicate this day's meals"
          onPress={() => {
            setTargetDay('');
            setCopyDay(true);
          }}
        />
      </Row>
      {loading ? (
        <Loading />
      ) : error ? (
        <ErrorBox
          error={error}
          retry={() => void Promise.all([query.refetch(), catalog.refetch()])}
        />
      ) : !catalog.data?.foods.length ? (
        <Empty
          icon="restaurant-outline"
          title="First, a favorite recipe"
          message="Add a dish to your menu, then give it a place in your week."
          action={<Button label="Create a recipe" onPress={() => router.push('/recipe')} />}
        />
      ) : (
        SLOTS.map((slot) => (
          <View key={slot} style={{ gap: 12 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <T
                kind="label"
                style={{
                  color: colors.muted,
                  textTransform: 'uppercase',
                  letterSpacing: 1.7,
                  fontSize: 12,
                }}
              >
                {slot}
              </T>
              <IconButton name="add" label={`Add ${slot}`} onPress={() => setAdd(slot)} />
            </Row>
            {selected.filter((m) => m.slot === slot).length ? (
              selected
                .filter((m) => m.slot === slot)
                .map((meal) => {
                  const food = catalog.data?.foods.find((f) => f.id === meal.food_item_id);
                  return (
                    <Card key={meal.id} style={{ padding: 14 }}>
                      <Row>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`View ${food?.title ?? 'recipe'}`}
                          onPress={() =>
                            router.push({
                              pathname: '/food/[id]',
                              params: { id: meal.food_item_id },
                            })
                          }
                        >
                          <FoodImage
                            path={food?.image_path}
                            style={{ width: 76, height: 84, borderRadius: 16 }}
                          />
                        </Pressable>
                        <View style={{ flex: 1, gap: 6 }}>
                          <T kind="label" style={{ fontSize: 17 }}>
                            {food?.title ?? 'Recipe'}
                          </T>
                          <T style={{ color: colors.muted }}>
                            {meal.servings} servings
                            {food?.prep_minutes ? ` · ${food.prep_minutes} min` : ''}
                          </T>
                          <Button
                            label="Adjust or replace"
                            variant="ghost"
                            style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }}
                            onPress={() => setEditing(meal)}
                          />
                        </View>
                      </Row>
                      <Row style={{ justifyContent: 'flex-end' }}>
                        <Button
                          label="Duplicate"
                          icon="copy-outline"
                          variant="ghost"
                          busy={busy}
                          onPress={() =>
                            void run(
                              () => action.mutateAsync({ type: 'duplicate', meal }),
                              'Meal duplicated',
                            )
                          }
                        />
                        <IconButton
                          name="trash-outline"
                          label={`Remove ${food?.title ?? 'meal'}`}
                          onPress={() =>
                            void run(
                              () => action.mutateAsync({ type: 'remove', meal }),
                              'Meal removed',
                            )
                          }
                        />
                      </Row>
                    </Card>
                  );
                })
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Plan ${slot}`}
                onPress={() => setAdd(slot)}
                style={{
                  padding: 24,
                  borderRadius: 20,
                  borderWidth: 1,
                  borderStyle: 'dashed',
                  borderColor: colors.border,
                  alignItems: 'center',
                }}
              >
                <T style={{ color: colors.muted }}>Something good could go here. +</T>
              </Pressable>
            )}
          </View>
        ))
      )}
      <Card style={{ backgroundColor: colors.accentSoft, borderWidth: 0 }}>
        <T kind="heading">One less thing to think about.</T>
        <T>Your ingredients come together automatically in your grocery list.</T>
        <Button
          label="See my groceries"
          icon="basket-outline"
          variant="ghost"
          style={{ alignSelf: 'flex-start', paddingLeft: 0 }}
          onPress={() => router.push('/groceries')}
        />
      </Card>
      <Row style={{ flexWrap: 'wrap' }}>
        <Button
          label="Copy previous week"
          icon="copy-outline"
          variant="secondary"
          onPress={() => setConfirm('copy')}
        />
        <Button
          label="Clear week"
          variant="danger"
          disabled={!meals.length}
          onPress={() => setConfirm('clear')}
        />
      </Row>
      <T kind="caption" style={{ color: colors.muted }}>
        {meals.length} meals planned this week · Changes are saved to your household.
      </T>
      <AddMealSheet
        visible={add !== null || !!editing}
        initialWeek={week}
        initialDay={day}
        initialSlot={add ?? 'dinner'}
        replace={editing}
        onClose={() => {
          setAdd(null);
          setEditing(null);
        }}
      />
      <Sheet
        visible={copyDay}
        title="Another day, just as delicious"
        onClose={() => setCopyDay(false)}
      >
        <T>This adds a copy of {selected.length} meals to the destination day.</T>
        <Select
          label="Copy meals to"
          value={targetDay}
          onChange={setTargetDay}
          options={Array.from({ length: 7 }, (_, i) => ({
            label: parseDate(addDays(week, i)).toLocaleDateString('en', { weekday: 'long' }),
            value: String(i),
          })).filter((o) => Number(o.value) !== day)}
        />
        <Button
          label="Copy day"
          busy={busy}
          disabled={!selected.length || !targetDay}
          onPress={() =>
            void run(async () => {
              await action.mutateAsync({ type: 'day' });
              setCopyDay(false);
            }, 'Day copied')
          }
        />
      </Sheet>
      <Confirm
        visible={!!confirm}
        title={confirm === 'clear' ? 'Make a fresh start?' : 'Bring last week forward?'}
        message={
          confirm === 'clear'
            ? 'Remove all planned meals for this week? Manual grocery items and purchased status are kept.'
            : 'Replace this week’s meals with the previous week’s plan? Manual grocery items and purchased status are kept.'
        }
        onCancel={() => setConfirm(null)}
        busy={busy}
        onConfirm={() =>
          void run(
            async () => {
              await action.mutateAsync({ type: confirm! });
              setConfirm(null);
            },
            confirm === 'clear' ? 'Week cleared' : 'Previous week copied',
          )
        }
      />
    </Screen>
  );
}
