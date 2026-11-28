import { useState } from 'react';
import { Share, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  Button,
  Card,
  Chips,
  Confirm,
  ErrorBox,
  Field,
  Icon,
  Loading,
  PageHeader,
  Row,
  Screen,
  Select,
  Sheet,
  T,
  useTask,
} from '../../components/ui';
import { useAuth } from '../auth/context';
import { useHousehold } from '../household/context';
import { HouseholdForms } from '../household/OnboardingScreen';
import { useTheme, type ThemeMode } from '../../theme/ThemeProvider';
import { check, client, unwrap } from '../../lib/supabase';
import { householdSchema } from '../../lib/validation';
import { useAction, useCatalog } from '../../hooks/data';
import { IngredientForm } from '../ingredients/IngredientForm';
import { api } from '../../services/api';
import type { Ingredient } from '../../types/models';
export function SettingsScreen() {
  const { household } = useHousehold();
  return household ? <SettingsContent key={household.id} /> : null;
}
function SettingsContent() {
  const { session } = useAuth();
  const { household, households, select } = useHousehold();
  const { colors, mode, setMode } = useTheme();
  const { run, busy } = useTask();
  const cache = useQueryClient();
  const catalog = useCatalog();
  const owner = household?.owner_id === session?.user.id;
  const h = household!.id;
  const [sheet, setSheet] = useState<
      'households' | 'invite' | 'ingredients' | 'categories' | 'profile' | null
    >(null),
    [inviteEmail, setInviteEmail] = useState(''),
    [token, setToken] = useState(''),
    [ingredient, setIngredient] = useState<Ingredient | 'new' | null>(null),
    [ingredientSearch, setIngredientSearch] = useState(''),
    [categoryName, setCategoryName] = useState(''),
    [categoryType, setCategoryType] = useState<'food_categories' | 'grocery_categories'>(
      'food_categories',
    ),
    [displayName, setDisplayName] = useState(''),
    [householdName, setHouseholdName] = useState(household!.name),
    [confirmation, setConfirmation] = useState<{
      title: string;
      message: string;
      action: () => Promise<unknown>;
    } | null>(null);
  const members = useQuery({ queryKey: ['members', h], queryFn: () => api.members(h) });
  const invitations = useQuery({
    queryKey: ['invitations', h],
    queryFn: async () =>
      unwrap(
        await client()
          .from('household_invitations')
          .select('id,invited_email,expires_at,used_at,revoked_at')
          .eq('household_id', h)
          .order('created_at', { ascending: false }),
      ),
    enabled: owner,
  });
  const profile = useQuery({
    queryKey: ['profile', session?.user.id],
    queryFn: async () =>
      unwrap(await client().from('profiles').select('*').eq('id', session!.user.id).single()),
  });
  const addCategory = useAction(async () => {
    const name = categoryName.trim();
    if (!name || name.length > 60) throw new Error('Use 1–60 characters for a category.');
    check(await client().from(categoryType).insert({ household_id: h, name }));
    setCategoryName('');
  }, 'catalog');
  async function removeMember(user: string) {
    check(await client().rpc('remove_household_member', { p_household: h, p_user: user }));
    await cache.invalidateQueries({ queryKey: ['members', h] });
    if (user === session?.user.id) {
      cache.clear();
      await cache.invalidateQueries({ queryKey: ['households'] });
    }
  }
  return (
    <Screen>
      <PageHeader
        eyebrow="Make yourself at home"
        title="Your kitchen, your way."
        subtitle="A few thoughtful details for the way your household cooks."
      />
      <Card>
        <Row>
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              backgroundColor: colors.accentSoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon name="home-outline" color={colors.accent} />
          </View>
          <View style={{ flex: 1 }}>
            <T kind="heading">{household!.name}</T>
            <T style={{ color: colors.muted }}>
              {owner ? 'Household owner' : 'Household member'} · {members.data?.length ?? '…'}{' '}
              around the table
            </T>
          </View>
        </Row>
        {households.length > 1 ? (
          <Select
            label="Active household"
            value={h}
            onChange={select}
            options={households.map((item) => ({ label: item.name, value: item.id }))}
          />
        ) : null}
        <Button
          label="Create or join another household"
          variant="secondary"
          onPress={() => setSheet('households')}
        />
        {owner ? (
          <>
            <Field label="Household name" value={householdName} onChangeText={setHouseholdName} />
            <Button
              label="Save household name"
              busy={busy}
              variant="ghost"
              onPress={() =>
                void run(async () => {
                  check(
                    await client()
                      .from('households')
                      .update({ name: householdSchema.parse(householdName) })
                      .eq('id', h),
                  );
                  await cache.invalidateQueries({ queryKey: ['households'] });
                }, 'Household updated')
              }
            />
          </>
        ) : null}
      </Card>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <T kind="heading">Around your table</T>
          {owner ? (
            <Button
              label="Invite"
              icon="add"
              variant="secondary"
              onPress={() => {
                setToken('');
                setSheet('invite');
              }}
            />
          ) : null}
        </Row>
        {members.isPending ? (
          <Loading />
        ) : members.error ? (
          <ErrorBox error={members.error} retry={() => void members.refetch()} />
        ) : (
          members.data?.map((member) => (
            <Row key={member.id} style={{ justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <T kind="label">
                  {member.display_name}
                  {member.user_id === session?.user.id ? ' (you)' : ''}
                </T>
                <T kind="caption" style={{ color: colors.muted }}>
                  {member.role}
                </T>
              </View>
              {owner && member.role !== 'owner' ? (
                <Button
                  label="Remove"
                  variant="danger"
                  onPress={() =>
                    setConfirmation({
                      title: 'Remove this member?',
                      message:
                        'They will lose access to the shared menu, plans, groceries, and photos.',
                      action: () => removeMember(member.user_id),
                    })
                  }
                />
              ) : null}
            </Row>
          ))
        )}
        {!owner ? (
          <Button
            label="Leave household"
            variant="danger"
            onPress={() =>
              setConfirmation({
                title: 'Leave this household?',
                message: 'You will need a new invitation to access this household again.',
                action: () => removeMember(session!.user.id),
              })
            }
          />
        ) : null}
        {owner && invitations.error ? (
          <ErrorBox error={invitations.error} retry={() => void invitations.refetch()} />
        ) : null}
        {owner &&
          invitations.data
            ?.filter((i) => !i.used_at && !i.revoked_at && new Date(i.expires_at) > new Date())
            .map((inv) => (
              <Row key={inv.id} style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T kind="caption">Invitation · {inv.invited_email ?? 'Anyone with the code'}</T>
                  <T kind="caption" style={{ color: colors.muted }}>
                    Expires {new Date(inv.expires_at).toLocaleDateString()}
                  </T>
                </View>
                <Button
                  label="Revoke"
                  variant="danger"
                  onPress={() =>
                    void run(async () => {
                      check(await client().rpc('revoke_invitation', { p_id: inv.id }));
                      await invitations.refetch();
                    }, 'Invitation revoked')
                  }
                />
              </Row>
            ))}
      </Card>
      <Card>
        <T kind="heading">Your pantry foundations</T>
        <Button
          label="Manage ingredients"
          icon="nutrition-outline"
          variant="secondary"
          onPress={() => setSheet('ingredients')}
        />
        <Button
          label="Manage categories & aisles"
          icon="grid-outline"
          variant="ghost"
          onPress={() => setSheet('categories')}
        />
        <Button
          label="Clean up unused photos"
          icon="images-outline"
          variant="ghost"
          busy={busy}
          onPress={() => void run(() => api.cleanup(h), 'Unused photos cleaned up')}
        />
      </Card>
      <Card>
        <T kind="heading">A comfortable view</T>
        <Chips<ThemeMode>
          options={[
            { label: 'Use device', value: 'system' },
            { label: 'Light', value: 'light' },
            { label: 'Dark', value: 'dark' },
          ]}
          value={mode}
          onChange={setMode}
        />
      </Card>
      <Card>
        <T kind="heading">A little about you</T>
        <T>{profile.data?.display_name || 'Home cook'}</T>
        <T style={{ color: colors.muted }}>{session?.user.email}</T>
        <Button
          label="Edit your name"
          variant="secondary"
          onPress={() => {
            setDisplayName(profile.data?.display_name ?? '');
            setSheet('profile');
          }}
        />
        <Button
          label="Sign out"
          icon="log-out-outline"
          variant="ghost"
          busy={busy}
          onPress={() =>
            void run(async () => {
              check(await client().auth.signOut());
              cache.clear();
            })
          }
        />
      </Card>
      <T kind="caption" style={{ textAlign: 'center', color: colors.muted }}>
        HOME MENU · A place for good food and your people.{`\n`}Version 1.0.0
      </T>
      <Sheet
        visible={sheet === 'households'}
        title="There’s room for everyone"
        onClose={() => setSheet(null)}
      >
        <HouseholdForms onDone={() => setSheet(null)} />
      </Sheet>
      <Sheet
        visible={sheet === 'invite'}
        title="Pull up another chair"
        onClose={() => setSheet(null)}
      >
        <T>
          Create a single-use invitation, valid for seven days. Share the code privately with the
          person you want to invite.
        </T>
        {token ? (
          <>
            <T selectable style={{ fontFamily: 'monospace', fontSize: 13 }}>
              {token}
            </T>
            <Button
              label="Share invitation"
              icon="share-outline"
              onPress={() =>
                void run(() =>
                  Share.share({
                    message: `Join ${household!.name} on Home Menu. Create an account, confirm your email, then paste this invitation code under “Join household”:\n\n${token}\n\nValid for seven days, single use.`,
                  }),
                )
              }
            />
          </>
        ) : (
          <>
            <Field
              label="Recipient email (optional)"
              placeholder="Limit this invitation to an email"
              autoCapitalize="none"
              keyboardType="email-address"
              value={inviteEmail}
              onChangeText={setInviteEmail}
            />
            <Button
              label="Create secure invitation"
              busy={busy}
              onPress={() =>
                void run(async () => {
                  const email = inviteEmail.trim();
                  if (email) z.email().parse(email);
                  setToken(
                    unwrap(
                      await client().rpc('create_invitation', {
                        p_household: h,
                        p_email: email || undefined,
                      }),
                    ),
                  );
                  await invitations.refetch();
                })
              }
            />
          </>
        )}
      </Sheet>
      <Sheet
        visible={sheet === 'ingredients'}
        title="Good things in your pantry"
        onClose={() => setSheet(null)}
      >
        <Field
          label="Find an ingredient"
          value={ingredientSearch}
          onChangeText={setIngredientSearch}
        />
        <Button label="Create ingredient" icon="add" onPress={() => setIngredient('new')} />
        {catalog.isPending ? (
          <Loading />
        ) : catalog.error ? (
          <ErrorBox error={catalog.error} retry={() => void catalog.refetch()} />
        ) : (
          catalog.data?.ingredients
            .filter((i) => i.name.toLowerCase().includes(ingredientSearch.toLowerCase()))
            .map((i) => (
              <Row key={i.id} style={{ justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T kind="label">{i.name}</T>
                  <T kind="caption" style={{ color: colors.muted }}>
                    {i.default_unit} ·{' '}
                    {
                      catalog.data?.groceryCategories.find((c) => c.id === i.grocery_category_id)
                        ?.name
                    }
                  </T>
                </View>
                <Button label="Edit" variant="ghost" onPress={() => setIngredient(i)} />
                <Button
                  label="Delete"
                  variant="danger"
                  onPress={() =>
                    setConfirmation({
                      title: 'Delete ingredient?',
                      message:
                        'Only unused ingredients can be deleted. Ingredients referenced by recipes are protected.',
                      action: async () => {
                        if (
                          catalog.data?.recipeIngredients.some((row) => row.ingredient_id === i.id)
                        )
                          throw new Error(
                            'This ingredient is used in a recipe. Remove its recipe references first.',
                          );
                        check(
                          await client()
                            .from('ingredients')
                            .delete()
                            .eq('id', i.id)
                            .eq('household_id', h),
                        );
                        await cache.invalidateQueries({ queryKey: ['catalog', h] });
                      },
                    })
                  }
                />
              </Row>
            ))
        )}
        <Sheet
          visible={!!ingredient}
          title={ingredient === 'new' ? 'Create an ingredient' : 'Refine an ingredient'}
          onClose={() => setIngredient(null)}
        >
          {ingredient ? (
            <IngredientForm
              key={ingredient === 'new' ? 'new' : ingredient.id}
              existing={ingredient === 'new' ? undefined : ingredient}
              onSaved={() => setIngredient(null)}
            />
          ) : null}
        </Sheet>
        <Confirm
          visible={!!confirmation && sheet === 'ingredients'}
          title={confirmation?.title ?? ''}
          message={confirmation?.message ?? ''}
          busy={busy}
          onCancel={() => setConfirmation(null)}
          onConfirm={() =>
            void run(async () => {
              await confirmation?.action();
              setConfirmation(null);
            })
          }
        />
      </Sheet>
      <Sheet
        visible={sheet === 'categories'}
        title="Everything in its place"
        onClose={() => setSheet(null)}
      >
        <Chips
          options={[
            { label: 'Menu categories', value: 'food_categories' },
            { label: 'Grocery aisles', value: 'grocery_categories' },
          ]}
          value={categoryType}
          onChange={setCategoryType}
        />
        {(categoryType === 'food_categories'
          ? catalog.data?.categories
          : catalog.data?.groceryCategories
        )?.map((c) => (
          <T key={c.id}>• {c.name}</T>
        ))}
        <Field label="New category name" value={categoryName} onChangeText={setCategoryName} />
        <Button
          label="Create category"
          icon="add"
          busy={busy}
          onPress={() => void run(() => addCategory.mutateAsync(), 'Category created')}
        />
      </Sheet>
      <Sheet
        visible={sheet === 'profile'}
        title="What should we call you?"
        onClose={() => setSheet(null)}
      >
        <Field
          label="Your name"
          value={displayName}
          onChangeText={setDisplayName}
          maxLength={100}
        />
        <Button
          label="Save name"
          busy={busy}
          onPress={() =>
            void run(async () => {
              check(
                await client()
                  .from('profiles')
                  .update({ display_name: displayName.trim() })
                  .eq('id', session!.user.id),
              );
              await cache.invalidateQueries({ queryKey: ['profile'] });
              await members.refetch();
              setSheet(null);
            }, 'Name updated')
          }
        />
      </Sheet>
      <Confirm
        visible={!!confirmation && sheet !== 'ingredients'}
        title={confirmation?.title ?? ''}
        message={confirmation?.message ?? ''}
        busy={busy}
        onCancel={() => setConfirmation(null)}
        onConfirm={() =>
          void run(async () => {
            await confirmation?.action();
            setConfirmation(null);
          })
        }
      />
    </Screen>
  );
}
