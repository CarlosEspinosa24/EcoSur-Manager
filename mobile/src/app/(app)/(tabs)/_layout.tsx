import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { colors } from '@/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

const tab = (title: string, icon: IconName) => ({
  title,
  tabBarIcon: ({ color, size }: { color: ColorValue; size: number }) => (
    <Ionicons name={icon} color={color as string} size={size} />
  ),
});

/** Navegación inferior: 5 secciones al alcance del pulgar. */
export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.brandDark },
        headerTintColor: colors.white,
        headerTitleStyle: { fontWeight: '700' },
        tabBarActiveTintColor: colors.brand,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        tabBarStyle: { height: 64, paddingTop: 6, paddingBottom: 8 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ ...tab('Inicio', 'home-outline'), title: 'EcoSur', tabBarLabel: 'Inicio' }} />
      <Tabs.Screen name="customers" options={tab('Clientes', 'people-outline')} />
      <Tabs.Screen name="quotes" options={tab('Cotizaciones', 'document-text-outline')} />
      <Tabs.Screen name="services" options={tab('Servicios', 'construct-outline')} />
      <Tabs.Screen name="more" options={tab('Más', 'menu-outline')} />
    </Tabs>
  );
}
