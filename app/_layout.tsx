import { Stack } from 'expo-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { Fraunces_600SemiBold } from '@expo-google-fonts/fraunces/600SemiBold';
import { ThemeProvider, useTheme } from '../src/theme/ThemeProvider';
import { ToastProvider, Loading, Screen, ErrorBox } from '../src/components/ui';
import { AuthProvider, useAuth } from '../src/features/auth/context';
import { HouseholdProvider, useHousehold } from '../src/features/household/context';
import { environment } from '../src/lib/env';
import { SetupScreen } from '../src/features/auth/SetupScreen';
import { queryClient } from '../src/lib/query-client';
export { ErrorBoundary } from 'expo-router';
function Navigation() {
  const { colors, dark } = useTheme();
  const { session, loading, error, retry } = useAuth();
  const household = useHousehold();
  const [fontsLoaded, fontError] = useFonts({
    DMSans_400Regular,
    DMSans_600SemiBold,
    Fraunces_600SemiBold,
  });
  if ((!fontsLoaded && !fontError) || loading || household.loading)
    return (
      <Screen>
        <Loading />
      </Screen>
    );
  if (!environment) return <SetupScreen />;
  if (error)
    return (
      <Screen>
        <ErrorBox error={error} retry={retry} />
      </Screen>
    );
  if (session && household.error)
    return (
      <Screen>
        <ErrorBox error={household.error} retry={household.refresh} />
      </Screen>
    );
  return (
    <>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="auth" />
        </Stack.Protected>
        <Stack.Protected guard={!!session && !household.household}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={!!session && !!household.household}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="food/[id]" />
          <Stack.Screen name="recipe" options={{ presentation: 'modal' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}
export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <AuthProvider>
              <HouseholdProvider>
                <Navigation />
              </HouseholdProvider>
            </AuthProvider>
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
