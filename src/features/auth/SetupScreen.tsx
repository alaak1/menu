import { View } from 'react-native';
import { Card, PageHeader, Screen, T } from '../../components/ui';
import { BrandLogo } from '../../components/BrandLogo';
import { useTheme } from '../../theme/ThemeProvider';
export function SetupScreen() {
  const { colors } = useTheme();
  return (
    <Screen>
      <View style={{ paddingVertical: 32, gap: 28 }}>
        <BrandLogo size={72} />
        <PageHeader
          eyebrow="A little preparation"
          title="Welcome to MenuNest"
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
