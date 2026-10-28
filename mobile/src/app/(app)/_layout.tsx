import { Stack } from 'expo-router';
import { colors, component, fonts } from '@/theme';

/** Pantallas privadas: pestañas principales + detalles y formularios con encabezado. */
export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: component.header.background },
        headerTintColor: component.header.tint,
        headerTitleStyle: { fontFamily: fonts.heading, fontSize: 18 },
        headerShadowVisible: true,
        contentStyle: { backgroundColor: colors.bg },
        headerBackButtonDisplayMode: 'minimal',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="customers/new" options={{ title: 'Nuevo cliente' }} />
      <Stack.Screen name="customers/[id]/index" options={{ title: 'Cliente' }} />
      <Stack.Screen name="customers/[id]/edit" options={{ title: 'Editar cliente' }} />
      <Stack.Screen name="catalog/index" options={{ title: 'Catálogo' }} />
      <Stack.Screen name="catalog/new" options={{ title: 'Nuevo artículo' }} />
      <Stack.Screen name="catalog/[id]" options={{ title: 'Artículo' }} />
      <Stack.Screen name="quotes/new" options={{ title: 'Nueva cotización' }} />
      <Stack.Screen name="quotes/[id]/index" options={{ title: 'Cotización' }} />
      <Stack.Screen name="quotes/[id]/edit" options={{ title: 'Editar cotización' }} />
      <Stack.Screen name="sales/index" options={{ title: 'Ventas' }} />
      <Stack.Screen name="sales/new" options={{ title: 'Venta directa' }} />
      <Stack.Screen name="sales/[id]" options={{ title: 'Venta' }} />
      <Stack.Screen name="payments/index" options={{ title: 'Pagos' }} />
      <Stack.Screen name="payments/new" options={{ title: 'Registrar pago' }} />
      <Stack.Screen name="payments/[id]" options={{ title: 'Pago' }} />
      <Stack.Screen name="expenses/index" options={{ title: 'Gastos' }} />
      <Stack.Screen name="expenses/new" options={{ title: 'Registrar gasto' }} />
      <Stack.Screen name="expenses/[id]/index" options={{ title: 'Gasto' }} />
      <Stack.Screen name="expenses/[id]/edit" options={{ title: 'Corregir gasto' }} />
      <Stack.Screen name="service-orders/new" options={{ title: 'Nueva orden' }} />
      <Stack.Screen name="service-orders/[id]/index" options={{ title: 'Orden de servicio' }} />
      <Stack.Screen name="service-orders/[id]/edit" options={{ title: 'Editar orden' }} />
      <Stack.Screen name="warranties/index" options={{ title: 'Garantías' }} />
      <Stack.Screen name="warranties/new" options={{ title: 'Nueva garantía' }} />
      <Stack.Screen name="warranties/[id]" options={{ title: 'Garantía' }} />
      <Stack.Screen name="reports" options={{ title: 'Reportes' }} />
      <Stack.Screen name="search" options={{ title: 'Buscar' }} />
      <Stack.Screen name="assistant" options={{ title: 'Asistente' }} />
      <Stack.Screen name="settings/index" options={{ title: 'Configuración' }} />
      <Stack.Screen name="settings/business" options={{ title: 'Datos del negocio' }} />
      <Stack.Screen name="settings/taxes" options={{ title: 'Impuestos' }} />
      <Stack.Screen name="settings/payment-methods" options={{ title: 'Métodos de pago' }} />
      <Stack.Screen name="settings/expense-categories" options={{ title: 'Categorías de gastos' }} />
      <Stack.Screen name="settings/account" options={{ title: 'Mi cuenta' }} />
    </Stack>
  );
}
