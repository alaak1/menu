import { View } from 'react-native';
import { Card, Icon, PageHeader, Screen, T } from '../../components/ui';
import { useTheme } from '../../theme/ThemeProvider';
export function SetupScreen() {
  const { colors } = useTheme();
  return (
    <Screen>
      <View style={{ paddingVertical: 32, gap: 28 }}>
        <Icon name="restaurant-outline" size={48} color={colors.accent} />
        <PageHeader
          eyebrow="A little preparation"
          title="Welcome to Home Menu"
          subtitle="Your recipes, a calmer week, and a grocery list that writes itself."
        />
        <Card>
          <T kind="heading">Connect your kitchen</T>
          <T>1. Copy .env.example to .env and add your Supabase project URL and public key.</T>
          <T selectable style={{ fontFamily: 'monospace', fontSize: 12 }}>
            EXPO_PUBLIC_SUPABASE_URL{`\n`}EXPO_PUBLIC_SUPABASE_KEY
          </T>
          <T>
            2. Apply the SQL migrations in supabase/migrations through the Supabase SQL Editor or
            authenticated CLI.
          </T>
          <T>3. Restart Expo. You can then create an account and your household.</T>
        </Card>
        <T style={{ color: colors.muted }}>
          Use a publishable key or legacy anon key. Privileged keys are rejected. See README.md for
          the full setup guide.
        </T>
      </View>
    </Screen>
  );
}
