import { useState } from 'react';
import { Button, Field, Select, useTask } from '../../components/ui';
import { UNITS, type Ingredient, type Unit } from '../../types/models';
import { ingredientSchema } from '../../lib/validation';
import { useCatalog, useAction } from '../../hooks/data';
import { useHousehold } from '../household/context';
import { api } from '../../services/api';
import { check, client } from '../../lib/supabase';
export function IngredientForm({
  existing,
  onSaved,
}: {
  existing?: Ingredient;
  onSaved: (ingredient: Ingredient) => void;
}) {
  const [name, setName] = useState(existing?.name ?? ''),
    [category, setCategory] = useState(existing?.grocery_category_id ?? ''),
    [unit, setUnit] = useState<Unit>(existing?.default_unit ?? 'g');
  const catalog = useCatalog();
  const { household } = useHousehold();
  const { run, busy } = useTask();
  const mutation = useAction(async () => {
    const values = ingredientSchema.parse({
      name,
      grocery_category_id: category,
      default_unit: unit,
    });
    if (existing) {
      check(
        await client()
          .from('ingredients')
          .update(values)
          .eq('id', existing.id)
          .eq('household_id', household!.id),
      );
      return { ...existing, ...values };
    }
    return api.addIngredient(
      household!.id,
      values.name,
      values.grocery_category_id,
      values.default_unit,
    );
  }, 'catalog');
  return (
    <>
      <Field
        label="Ingredient name"
        value={name}
        onChangeText={setName}
        placeholder="e.g. Cherry tomatoes"
      />
      <Select
        label="Grocery aisle"
        value={category}
        onChange={setCategory}
        options={catalog.data?.groceryCategories.map((c) => ({ label: c.name, value: c.id })) ?? []}
      />
      <Select
        label="Default unit"
        value={unit}
        onChange={(v) => setUnit(v as Unit)}
        options={UNITS.map((u) => ({ label: u, value: u }))}
      />
      <Button
        label={existing ? 'Save ingredient' : 'Create ingredient'}
        busy={busy}
        onPress={() =>
          void run(async () => {
            const result = await mutation.mutateAsync();
            onSaved(result);
          })
        }
      />
    </>
  );
}
