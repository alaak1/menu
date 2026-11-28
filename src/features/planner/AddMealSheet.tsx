import { useState } from 'react';
import { Button, Field, Select, Sheet, T, useTask } from '../../components/ui';
import type { FoodItem, MealSlot, PlannedMeal } from '../../types/models';
import { SLOTS } from '../../types/models';
import { useFoodDetail, useAction } from '../../hooks/data';
import { useHousehold } from '../household/context';
import { api } from '../../services/api';
import { client, check } from '../../lib/supabase';
import { addDays, parseDate, weekStart } from '../../utils/dates';
import { WeekPicker } from './WeekPicker';
import { DishPicker } from './DishPicker';
type Props = {
  visible: boolean;
  onClose: () => void;
  food?: FoodItem | null;
  initialWeek?: string;
  initialDay?: number;
  initialSlot?: MealSlot;
  replace?: PlannedMeal | null;
};
export function AddMealSheet(props: Props) {
  return props.visible ? <AddMealForm {...props} /> : null;
}
function AddMealForm({
  visible,
  onClose,
  food,
  initialWeek,
  initialDay = 0,
  initialSlot = 'dinner',
  replace,
}: Props) {
  const original = useFoodDetail(replace?.food_item_id ?? '');
  const [chosen, setChosen] = useState<FoodItem>();
  const { household } = useHousehold();
  const { run, busy } = useTask();
  const [week, setWeek] = useState(initialWeek ?? weekStart()),
    [day, setDay] = useState(replace?.day_index ?? initialDay),
    [slot, setSlot] = useState<MealSlot>(replace?.slot ?? initialSlot),
    [foodId, setFoodId] = useState(food?.id ?? replace?.food_item_id ?? ''),
    [servings, setServings] = useState(String(replace?.servings ?? food?.default_servings ?? 2));
  const action = useAction(async () => {
    if (!household) throw new Error('Choose a household');
    const n = Number(servings);
    if (!foodId || !Number.isFinite(n) || n <= 0 || n > 1000)
      throw new Error('Choose a dish and between 0 and 1000 servings.');
    if (replace) {
      check(
        await client()
          .from('planned_meals')
          .update({ food_item_id: foodId, servings: n, day_index: day, slot })
          .eq('id', replace.id)
          .eq('household_id', household.id),
      );
    } else await api.addMeal(household.id, week, foodId, day, slot, n);
  }, 'week');
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={replace ? 'Make a little change' : 'Make room for something good'}
    >
      {!replace ? <WeekPicker week={week} onChange={setWeek} /> : null}
      {food ? (
        <T kind="heading">{food.title}</T>
      ) : (
        <DishPicker
          value={chosen ?? original.data?.foods[0]}
          onChange={(dish) => {
            setChosen(dish);
            setFoodId(dish.id);
            setServings(String(dish.default_servings));
          }}
        />
      )}
      <Select
        label="Day"
        value={String(day)}
        options={Array.from({ length: 7 }, (_, i) => ({
          label: parseDate(addDays(week, i)).toLocaleDateString('en', {
            weekday: 'long',
            month: 'short',
            day: 'numeric',
          }),
          value: String(i),
        }))}
        onChange={(v) => setDay(Number(v))}
      />
      <Select
        label="Meal"
        value={slot}
        onChange={(v) => setSlot(v as MealSlot)}
        options={SLOTS.map((s) => ({ label: s[0].toUpperCase() + s.slice(1), value: s }))}
      />
      <Field
        label="Servings"
        keyboardType="decimal-pad"
        value={servings}
        onChangeText={setServings}
      />
      <Button
        label={replace ? 'Save meal' : 'Add to planner'}
        busy={busy}
        onPress={() =>
          void run(
            async () => {
              await action.mutateAsync();
              onClose();
            },
            replace ? 'Meal updated' : 'Added to your week',
          )
        }
      />
    </Sheet>
  );
}
