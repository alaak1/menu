import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon, type IconName } from '../../src/components/ui';
import { useTheme } from '../../src/theme/ThemeProvider';
export default function TabLayout() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const screens: { name: string; title: string; icon: IconName }[] = [
    { name: 'index', title: 'Menu', icon: 'restaurant-outline' },
    { name: 'planner', title: 'Planner', icon: 'calendar-outline' },
    { name: 'groceries', title: 'Groceries', icon: 'basket-outline' },
    { name: 'settings', title: 'Settings', icon: 'options-outline' },
  ];
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          height: 64 + Math.max(insets.bottom, 16),
          paddingTop: 10,
          paddingBottom: Math.max(insets.bottom, 16),
        },
        tabBarLabelStyle: { fontFamily: 'DMSans_600SemiBold', fontSize: 11, marginTop: 3 },
      }}
    >
      {screens.map((s) => (
        <Tabs.Screen
          key={s.name}
          name={s.name}
          options={{
            title: s.title,
            tabBarIcon: ({ color }) => <Icon name={s.icon} color={color} />,
          }}
        />
      ))}
    </Tabs>
  );
}
