import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Field, NumberField, Select, useTask } from '../../components/ui';
import { manualItemSchema } from '../../lib/validation';
import { UNITS, type Catalog, type ManualGroceryItem } from '../../types/models';
import { useAction } from '../../hooks/data';
import { useHousehold } from '../household/context';
import { api } from '../../services/api';
import { check, client } from '../../lib/supabase';
export function ManualItemForm({
  catalog,
  week,
  item,
  onDone,
}: {
  catalog: Catalog;
  week: string;
  item?: ManualGroceryItem;
  onDone: () => void;
}) {
  const { household } = useHousehold();
  const { run, busy } = useTask();
  const {
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<z.infer<typeof manualItemSchema>>({
    resolver: zodResolver(manualItemSchema),
    defaultValues: {
      name: item?.name ?? '',
      quantity: item?.quantity ?? 1,
      unit: item?.unit ?? 'piece',
      grocery_category_id: item?.grocery_category_id ?? catalog.groceryCategories.at(-1)?.id ?? '',
    },
  });
  const save = useAction(async (values: z.infer<typeof manualItemSchema>) => {
    if (item)
      check(
        await client()
          .from('manual_grocery_items')
          .update(values)
          .eq('id', item.id)
          .eq('household_id', household!.id),
      );
    else {
      const plan = await api.ensureWeek(household!.id, week);
      check(
        await client()
          .from('manual_grocery_items')
          .insert({ ...values, household_id: household!.id, weekly_plan_id: plan }),
      );
    }
  }, 'week');
  return (
    <>
      <Controller
        control={control}
        name="name"
        render={({ field }) => (
          <Field
            label="Item name"
            value={field.value}
            onChangeText={field.onChange}
            error={errors.name?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="quantity"
        render={({ field }) => (
          <NumberField
            label="Quantity"
            value={field.value}
            onChange={(v) => field.onChange(v ?? 0)}
            error={errors.quantity?.message}
          />
        )}
      />
      <Controller
        control={control}
        name="unit"
        render={({ field }) => (
          <Select
            label="Unit"
            value={field.value}
            onChange={field.onChange}
            options={UNITS.map((u) => ({ label: u, value: u }))}
          />
        )}
      />
      <Controller
        control={control}
        name="grocery_category_id"
        render={({ field }) => (
          <Select
            label="Grocery aisle"
            value={field.value}
            onChange={field.onChange}
            options={catalog.groceryCategories.map((c) => ({ label: c.name, value: c.id }))}
          />
        )}
      />
      <Button
        label={item ? 'Save extra item' : 'Add to grocery list'}
        busy={busy}
        onPress={() =>
          void handleSubmit((values) =>
            run(async () => {
              await save.mutateAsync(values);
              onDone();
            }, 'Grocery item saved'),
          )()
        }
      />
    </>
  );
}
