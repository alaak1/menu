import { useState } from 'react';
import { Keyboard, Pressable, View } from 'react-native';
import { Button, Chips, ErrorBox, Field, Icon, Loading, Row, Sheet, T } from '../../components/ui';
import { useMenuCategories, useMenuPage } from '../../hooks/data';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useTheme } from '../../theme/ThemeProvider';
import type { FoodItem } from '../../types/models';

export function DishPicker({
  value,
  onChange,
}: {
  value?: FoodItem;
  onChange: (food: FoodItem) => void;
}) {
  const [open, setOpen] = useState(false);
  const { colors } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T kind="label">Dish</T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Dish"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={{
          minHeight: 50,
          borderRadius: 14,
          borderWidth: 1,
          borderColor: colors.border,
          padding: 14,
          backgroundColor: colors.surface,
        }}
      >
        <Row style={{ justifyContent: 'space-between' }}>
          <T style={{ flex: 1 }}>{value?.title ?? 'Choose a dish…'}</T>
          <Icon name="chevron-down" size={16} />
        </Row>
      </Pressable>
      {open ? (
        <DishOptions
          selected={value?.id}
          onClose={() => setOpen(false)}
          onChange={(food) => {
            Keyboard.dismiss();
            onChange(food);
            setOpen(false);
          }}
        />
      ) : null}
    </View>
  );
}

function DishOptions({
  selected,
  onClose,
  onChange,
}: {
  selected?: string;
  onClose: () => void;
  onChange: (food: FoodItem) => void;
}) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('all');
  const [page, setPage] = useState(1);
  const term = useDebouncedValue(search.trim());
  const query = useMenuPage(page, { search: term, category, favorites: false });
  const categories = useMenuCategories();
  const { colors } = useTheme();
  const error = query.error ?? categories.error;
  const data = query.data;
  return (
    <Sheet
      visible
      title="Choose a dish"
      onClose={onClose}
      toolbar={
        <>
          <Field
            label="Search dishes"
            placeholder="Search dishes or ingredients…"
            value={search}
            maxLength={200}
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={() => Keyboard.dismiss()}
            onChangeText={(text) => {
              setSearch(text);
              setPage(1);
            }}
          />
          {categories.data ? (
            <Chips
              options={[
                { label: 'All categories', value: 'all' },
                ...categories.data.map((c) => ({ label: c.name, value: c.id })),
              ]}
              value={category}
              onChange={(id) => {
                setCategory(id);
                setPage(1);
              }}
            />
          ) : null}
        </>
      }
    >
      {error ? (
        <ErrorBox
          error={error}
          retry={() => {
            void query.refetch();
            void categories.refetch();
          }}
        />
      ) : query.isPending || categories.isPending ? (
        <Loading />
      ) : data ? (
        <>
          <T kind="caption" accessibilityLiveRegion="polite" style={{ color: colors.muted }}>
            {data.total} {data.total === 1 ? 'dish' : 'dishes'} found
          </T>
          {data.foods.length ? (
            data.foods.map((food) => (
              <Button
                key={food.id}
                label={food.title}
                icon={food.id === selected ? 'checkmark' : undefined}
                variant={food.id === selected ? 'secondary' : 'ghost'}
                onPress={() => onChange(food)}
              />
            ))
          ) : (
            <T>No dishes found. Try another search or category.</T>
          )}
          {data.page_count > 1 ? (
            <Row>
              <Button
                label="Previous"
                variant="secondary"
                disabled={data.page <= 1}
                onPress={() => {
                  Keyboard.dismiss();
                  setPage(data.page - 1);
                }}
              />
              <T kind="caption" style={{ flex: 1, textAlign: 'center' }}>
                Page {data.page} of {data.page_count}
              </T>
              <Button
                label="Next"
                variant="secondary"
                disabled={data.page >= data.page_count}
                onPress={() => {
                  Keyboard.dismiss();
                  setPage(data.page + 1);
                }}
              />
            </Row>
          ) : null}
        </>
      ) : null}
    </Sheet>
  );
}
