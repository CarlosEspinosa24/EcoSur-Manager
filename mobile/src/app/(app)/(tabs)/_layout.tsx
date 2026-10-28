import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useWindowDimensions, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, component, fonts, layout, radius } from '@/theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];

/** Ícono relleno en la pestaña activa y de contorno en las demás (estado visible sin depender del color). */
const tab = (title: string, icon: IconName, activeIcon: IconName) => ({
  title,
  tabBarIcon: ({ color, size, focused }: { color: ColorValue; size: number; focused: boolean }) => (
    <Ionicons name={focused ? activeIcon : icon} color={color as string} size={size - 2} />
  ),
});

/**
 * Navegación inferior: 5 secciones al alcance del pulgar.
 * La altura se calcula con la zona segura del teléfono para no recortar las etiquetas.
 * En pantallas de escritorio (PC) las secciones pasan a una barra lateral con el nombre junto al ícono.
 */
export default function TabsLayout() {
  // Altura explícita: ícono (24) + etiqueta (14) + rellenos = 64 px, más la zona segura inferior.
  const insets = useSafeAreaInsets();
  const sidebar = useWindowDimensions().width >= layout.sidebarBreakpoint;
  const bar = sidebar
    ? {
        tabBarPosition: 'left' as const,
        tabBarVariant: 'material' as const,
        tabBarLabelPosition: 'beside-icon' as const,
        tabBarLabelStyle: { fontFamily: fonts.bodySemibold, fontSize: 14, lineHeight: 20 },
        tabBarItemStyle: { justifyContent: 'flex-start' as const, minHeight: 48, borderRadius: radius.md, marginHorizontal: 8 },
        tabBarActiveBackgroundColor: colors.brandSoft,
        tabBarStyle: {
          backgroundColor: component.tabBar.background,
          borderRightColor: component.tabBar.border,
          width: layout.sidebarWidth,
          paddingTop: 12,
        },
      }
    : {
        tabBarLabelStyle: { fontFamily: fonts.bodySemibold, fontSize: 11, lineHeight: 14 },
        tabBarItemStyle: { paddingHorizontal: 0 },
        tabBarStyle: {
          backgroundColor: component.tabBar.background,
          borderTopColor: component.tabBar.border,
          height: 64 + insets.bottom,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 8),
        },
      };
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: component.header.background },
        headerTintColor: component.header.tint,
        headerTitleStyle: { fontFamily: fonts.heading, fontSize: 20 },
        headerTitleAlign: 'left',
        tabBarActiveTintColor: component.tabBar.active,
        tabBarInactiveTintColor: component.tabBar.inactive,
        ...bar,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ ...tab('Inicio', 'home-outline', 'home'), title: 'EcoSur', tabBarLabel: 'Inicio' }} />
      <Tabs.Screen name="customers" options={tab('Clientes', 'people-outline', 'people')} />
      {/* Etiqueta corta en la barra inferior para que quepa completa; en la barra lateral, completa. */}
      <Tabs.Screen name="quotes" options={{ ...tab('Cotizaciones', 'document-text-outline', 'document-text'), tabBarLabel: sidebar ? 'Cotizaciones' : 'Cotizar' }} />
      <Tabs.Screen name="services" options={tab('Servicios', 'construct-outline', 'construct')} />
      <Tabs.Screen name="more" options={tab('Más', 'grid-outline', 'grid')} />
    </Tabs>
  );
}
