import { Ionicons } from '@expo/vector-icons';
import { Href, router } from 'expo-router';
import { Card, confirm, IconName, ListItem, Screen, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { colors } from '@/theme';

const SECTIONS: { title: string; items: { label: string; hint: string; icon: IconName; href: Href }[] }[] = [
  {
    title: 'Operación',
    items: [
      { label: 'Ventas', hint: 'Notas de venta y saldos', icon: 'cart-outline', href: '/sales' },
      { label: 'Pagos', hint: 'Cobros registrados y comprobantes', icon: 'cash-outline', href: '/payments' },
      { label: 'Garantías', hint: 'Vigentes, por vencer e incidencias', icon: 'shield-checkmark-outline', href: '/warranties' },
      { label: 'Catálogo', hint: 'Productos y servicios', icon: 'pricetags-outline', href: '/catalog' },
    ],
  },
  {
    title: 'Análisis',
    items: [
      { label: 'Reportes', hint: 'Ventas, ingresos, saldos y más', icon: 'bar-chart-outline', href: '/reports' },
      { label: 'Búsqueda global', hint: 'Encuentra cualquier registro o documento', icon: 'search', href: '/search' },
    ],
  },
  {
    title: 'Cuenta',
    items: [
      { label: 'Configuración', hint: 'Negocio, impuestos, métodos de pago, folios', icon: 'settings-outline', href: '/settings' },
      { label: 'Mi cuenta', hint: 'Cambiar contraseña', icon: 'person-circle-outline', href: '/settings/account' },
    ],
  },
];

export default function MoreScreen() {
  const { user, refreshToken, signOut } = useSession();

  const logout = async () => {
    if (!(await confirm('Cerrar sesión', '¿Quieres salir de EcoSur Manager en este teléfono?', 'Cerrar sesión'))) return;
    try {
      if (refreshToken) await api.post('/auth/logout', { refreshToken });
    } catch {
      // Aunque falle la red, la sesión local se elimina.
    }
    await signOut();
  };

  return (
    <Screen>
      {SECTIONS.map((section) => (
        <Card key={section.title} style={{ padding: 0, overflow: 'hidden' }}>
          <Text variant="label" style={{ paddingHorizontal: 16, paddingTop: 12 }}>
            {section.title}
          </Text>
          {section.items.map((i) => (
            <ListItem
              key={i.label}
              title={i.label}
              subtitle={i.hint}
              right={<Ionicons name={i.icon} size={22} color={colors.brand} />}
              onPress={() => router.push(i.href)}
            />
          ))}
        </Card>
      ))}
      <SectionTitle>Sesión</SectionTitle>
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        <ListItem title="Cerrar sesión" subtitle={user?.email} right={<Ionicons name="log-out-outline" size={22} color={colors.danger} />} onPress={() => void logout()} />
      </Card>
    </Screen>
  );
}
