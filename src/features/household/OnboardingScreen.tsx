import { useState } from 'react';
import { Button, Card, Field, PageHeader, Screen, T, useTask } from '../../components/ui';
import { useHousehold } from './context';
import { client, unwrap, check } from '../../lib/supabase';
import { householdSchema } from '../../lib/validation';
import { useQueryClient } from '@tanstack/react-query';
export function HouseholdForms({ onDone }: { onDone?: () => void }) {
  const [name, setName] = useState(''),
    [token, setToken] = useState('');
  const { run, busy } = useTask();
  const cache = useQueryClient();
  const { select } = useHousehold();
  async function finish(id: string) {
    await cache.invalidateQueries({ queryKey: ['households'] });
    select(id);
    onDone?.();
  }
  return (
    <>
      <Card>
        <T kind="heading">Start your household</T>
        <T>One shared menu for everyone around your table.</T>
        <Field
          label="Household name"
          placeholder="The family kitchen"
          value={name}
          onChangeText={setName}
        />
        <Button
          label="Create household"
          busy={busy}
          icon="add"
          onPress={() =>
            void run(async () =>
              finish(
                unwrap(
                  await client().rpc('create_household', { p_name: householdSchema.parse(name) }),
                ),
              ),
            )
          }
        />
      </Card>
      <Card>
        <T kind="heading">Pull up a chair</T>
        <T>
          Have an invitation? Paste the secure code from your household owner. Invitations expire
          after seven days.
        </T>
        <Field
          label="Invitation code"
          autoCapitalize="none"
          value={token}
          onChangeText={setToken}
        />
        <Button
          label="Join household"
          variant="secondary"
          busy={busy}
          disabled={!token.trim()}
          onPress={() =>
            void run(async () =>
              finish(unwrap(await client().rpc('accept_invitation', { p_token: token.trim() }))),
            )
          }
        />
      </Card>
    </>
  );
}
export function OnboardingScreen() {
  const { run } = useTask();
  return (
    <Screen style={{ maxWidth: 640 }}>
      <PageHeader
        eyebrow="Your shared kitchen"
        title="Better around a table."
        subtitle="Create a household or join your people. Recipes, plans, and grocery lists live together."
      />
      <HouseholdForms />
      <Button
        label="Sign out"
        variant="ghost"
        onPress={() => void run(async () => check(await client().auth.signOut()))}
      />
    </Screen>
  );
}
