import { useMemo, useState } from 'react';
import { Pressable, Share, View } from 'react-native';
import { router } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Button,
  Card,
  Empty,
  ErrorBox,
  Icon,
  IconButton,
  Loading,
  PageHeader,
  Row,
  Screen,
  Sheet,
  T,
  useTask,
} from '../../components/ui';
import { useAction, useCatalog, useWeek } from '../../hooks/data';
import { useHousehold } from '../household/context';
import { useTheme } from '../../theme/ThemeProvider';
import { weekLabel, weekStart } from '../../utils/dates';
import { check, client } from '../../lib/supabase';
import { WeekPicker } from '../planner/WeekPicker';
import { formatQuantity, generateGroceries, groceryText, type GroceryLine } from './aggregation';
import { ManualItemForm } from './ManualItemForm';
import type { ManualGroceryItem, WeekData } from '../../types/models';
export function GroceriesScreen() {
  const [week, setWeek] = useState(weekStart()),
    [manual, setManual] = useState<ManualGroceryItem | 'new' | null>(null),
    [share, setShare] = useState('');
  const query = useWeek(week),
    catalog = useCatalog();
  const { household } = useHousehold();
  const { colors } = useTheme();
  const cache = useQueryClient();
  const { run, busy } = useTask();
  const generated = useMemo(() => {
    try {
      return {
        lines:
          catalog.data && query.data
            ? generateGroceries(
                catalog.data,
                query.data.meals,
                query.data.states,
                query.data.manual,
              )
            : [],
        error: null,
      };
    } catch (error) {
      return { lines: [], error };
    }
  }, [catalog.data, query.data]);
  const key = ['week', household?.id, week];
  const toggle = useMutation({
    mutationFn: async (line: GroceryLine) => {
      if (!query.data?.plan) return;
      if (line.source === 'manual')
        check(
          await client()
            .from('manual_grocery_items')
            .update({ purchased: !line.purchased })
            .eq('id', line.manualId!)
            .eq('household_id', household!.id),
        );
      else
        check(
          await client().from('grocery_item_states').upsert(
            {
              household_id: household!.id,
              weekly_plan_id: query.data.plan.id,
              ingredient_id: line.ingredientId!,
              unit: line.unit,
              purchased: !line.purchased,
            },
            { onConflict: 'weekly_plan_id,ingredient_id,unit' },
          ),
        );
    },
    onMutate: async (line) => {
      await cache.cancelQueries({ queryKey: key });
      const previous = cache.getQueryData<WeekData>(key);
      cache.setQueryData<WeekData>(key, (old) => {
        if (!old || !old.plan) return old;
        if (line.source === 'manual')
          return {
            ...old,
            manual: old.manual.map((m) =>
              m.id === line.manualId ? { ...m, purchased: !line.purchased } : m,
            ),
          };
        const existing = old.states.find(
          (s) => s.ingredient_id === line.ingredientId && s.unit === line.unit,
        );
        return {
          ...old,
          states: existing
            ? old.states.map((s) =>
                s.id === existing.id ? { ...s, purchased: !line.purchased } : s,
              )
            : [
                ...old.states,
                {
                  id: `optimistic:${line.key}`,
                  household_id: household!.id,
                  weekly_plan_id: old.plan.id,
                  ingredient_id: line.ingredientId!,
                  unit: line.unit,
                  purchased: !line.purchased,
                  created_at: '',
                  updated_at: '',
                },
              ],
        };
      });
      return { previous };
    },
    onError: (_error, _line, context) => {
      if (context?.previous) cache.setQueryData(key, context.previous);
    },
    onSettled: () => cache.invalidateQueries({ queryKey: key }),
  });
  const remove = useAction(
    async (id: string) =>
      check(
        await client()
          .from('manual_grocery_items')
          .delete()
          .eq('id', id)
          .eq('household_id', household!.id),
      ),
    'week',
  );
  const lines = generated.lines;
  const done = lines.filter((l) => l.purchased).length;
  const percent = lines.length ? Math.round((done / lines.length) * 100) : 0;
  const error = query.error ?? catalog.error ?? generated.error;
  return (
    <Screen
      onRefresh={() => void Promise.all([query.refetch(), catalog.refetch()])}
      refreshing={query.isRefetching || catalog.isRefetching}
    >
      <PageHeader
        eyebrow="From plan to pantry"
        title="A good kind of list."
        subtitle="Everything for your week, thoughtfully brought together."
        action={
          <IconButton
            name="share-outline"
            label="Share grocery list"
            onPress={() =>
              void run(async () => {
                const text = groceryText(
                  lines,
                  catalog.data?.groceryCategories ?? [],
                  weekLabel(week),
                );
                setShare(text);
                await Share.share({ message: text });
              })
            }
          />
        }
      />
      <WeekPicker week={week} onChange={setWeek} />
      <Card style={{ backgroundColor: colors.accentSoft, borderWidth: 0, padding: 24 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <View style={{ gap: 6 }}>
            <T kind="caption" style={{ letterSpacing: 2, color: colors.accent }}>
              A LITTLE MORE PREPARED
            </T>
            <T kind="heading">
              {lines.length && done === lines.length
                ? 'All set for the week.'
                : 'One aisle at a time.'}
            </T>
            <T style={{ color: colors.muted }}>
              {done} of {lines.length} items in your basket
            </T>
          </View>
          <T kind="heading" style={{ fontSize: 34, color: colors.accent }}>
            {percent}%
          </T>
        </Row>
        <View
          accessibilityRole="progressbar"
          accessibilityValue={{ min: 0, max: 100, now: percent }}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          style={{ height: 7, borderRadius: 4, backgroundColor: colors.border }}
        >
          <View
            style={{
              width: `${percent}%`,
              height: 7,
              borderRadius: 4,
              backgroundColor: colors.accent,
            }}
          />
        </View>
      </Card>
      <Row style={{ justifyContent: 'space-between' }}>
        <T kind="heading">Your shopping list</T>
        <Button label="Add extra" icon="add" variant="secondary" onPress={() => setManual('new')} />
      </Row>
      {query.isPending || catalog.isPending ? (
        <Loading />
      ) : error ? (
        <ErrorBox
          error={error}
          retry={() => void Promise.all([query.refetch(), catalog.refetch()])}
        />
      ) : !lines.length ? (
        <Empty
          icon="basket-outline"
          title="A fresh basket"
          message="Plan a few meals and their ingredients will appear here. You can add extras anytime."
          action={<Button label="Plan my week" onPress={() => router.push('/planner')} />}
        />
      ) : (
        catalog.data?.groceryCategories.map((category) => {
          const group = lines.filter((l) => l.categoryId === category.id);
          if (!group.length) return null;
          return (
            <View key={category.id} style={{ gap: 12 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T
                  kind="label"
                  style={{
                    color: colors.muted,
                    letterSpacing: 1.7,
                    fontSize: 12,
                    textTransform: 'uppercase',
                  }}
                >
                  {category.name}
                </T>
                <T kind="caption" style={{ color: colors.muted }}>
                  {group.length} {group.length === 1 ? 'item' : 'items'}
                </T>
              </Row>
              <Card style={{ padding: 8, gap: 0 }}>
                {group.map((line, index) => (
                  <Row
                    key={line.key}
                    style={{
                      paddingVertical: 10,
                      paddingHorizontal: 8,
                      borderBottomWidth: index < group.length - 1 ? 1 : 0,
                      borderBottomColor: colors.border,
                    }}
                  >
                    <Pressable
                      accessibilityRole="checkbox"
                      aria-checked={line.purchased}
                      aria-disabled={busy}
                      accessibilityLabel={`${line.name}, ${formatQuantity(line.quantity, line.unit)}`}
                      disabled={busy}
                      onPress={() => void run(() => toggle.mutateAsync(line))}
                      style={{
                        flex: 1,
                        minHeight: 48,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 14,
                      }}
                    >
                      <View
                        style={{
                          width: 27,
                          height: 27,
                          borderRadius: 9,
                          borderWidth: 1.5,
                          borderColor: line.purchased ? colors.accent : colors.border,
                          backgroundColor: line.purchased ? colors.accent : 'transparent',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {line.purchased ? (
                          <Icon name="checkmark" color={colors.white} size={18} />
                        ) : null}
                      </View>
                      <View style={{ flex: 1, gap: 2 }}>
                        <T
                          kind="label"
                          style={{
                            textDecorationLine: line.purchased ? 'line-through' : 'none',
                            color: line.purchased ? colors.muted : colors.text,
                          }}
                        >
                          {line.name}
                        </T>
                        <T kind="caption" style={{ color: colors.muted }}>
                          {formatQuantity(line.quantity, line.unit)}
                          {line.source === 'manual' ? ' · Extra item' : ''}
                        </T>
                      </View>
                    </Pressable>
                    {line.source === 'manual' ? (
                      <>
                        <IconButton
                          name="create-outline"
                          label={`Edit ${line.name}`}
                          onPress={() =>
                            setManual(
                              query.data?.manual.find((m) => m.id === line.manualId) ?? null,
                            )
                          }
                        />
                        <IconButton
                          name="close"
                          label={`Remove extra ${line.name}`}
                          onPress={() =>
                            void run(() => remove.mutateAsync(line.manualId!), 'Extra item removed')
                          }
                        />
                      </>
                    ) : null}
                  </Row>
                ))}
              </Card>
            </View>
          );
        })
      )}
      <T kind="caption" style={{ color: colors.muted }}>
        Quantities follow your planned servings. Culinary measures use 1 cup = 240 ml, 1 tbsp = 15
        ml, and 1 tsp = 5 ml. Different measurement dimensions stay separate.
      </T>
      <Sheet
        visible={manual !== null}
        title={manual === 'new' ? 'A little something extra' : 'Edit your extra'}
        onClose={() => setManual(null)}
      >
        {manual && catalog.data ? (
          <ManualItemForm
            key={typeof manual === 'string' ? manual : manual.id}
            catalog={catalog.data}
            week={week}
            item={manual === 'new' ? undefined : manual}
            onDone={() => setManual(null)}
          />
        ) : null}
      </Sheet>
      <Sheet visible={!!share} title="Your list, ready to share" onClose={() => setShare('')}>
        <T selectable>{share}</T>
      </Sheet>
    </Screen>
  );
}
