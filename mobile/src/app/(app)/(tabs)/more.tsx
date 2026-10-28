import { Href, router } from 'expo-router';
import { Platform } from 'react-native';
import { confirm, IconBadge, IconName, ListGroup, ListItem, Screen, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { useApiUrl } from '@/lib/config';
import { displayServer } from '@/lib/server-url';
import { useSession } from '@/lib/session';

const SECTIONS: { title: string; items: { label: string; hint: string; icon: IconName; href: Href }[] }[] = [
  {
    title: 'Operación',
    items: [
      { label: 'Ventas', hint: 'Notas de venta y saldos', icon: 'cart-outline', href: '/sales' },
      { label: 'Pagos', hint: 'Cobros registrados y comprobantes', icon: 'cash-outline', href: '/payments' },
      { label: 'Gastos', hint: 'Compras, gasolina, sueldos y demás salidas', icon: 'wallet-outline', href: '/expenses' },
      { label: 'Garantías', hint: 'Vigentes, por vencer e incidencias', icon: 'shield-checkmark-outline', href: '/warranties' },
      { label: 'Catálogo', hint: 'Productos, servicios y precios', icon: 'pricetags-outline', href: '/catalog' },
    ],
  },
  {
    title: 'Análisis',
    items: [
      { label: 'Asistente', hint: 'Pregunta cuánto vendiste, quién te debe y más', icon: 'chatbubbles-outline', href: '/assistant' },
      { label: 'Reportes', hint: 'Ventas, utilidad, flujo de efectivo y más', icon: 'bar-chart-outline', href: '/reports' },
      { label: 'Búsqueda global', hint: 'Cualquier registro o documento', icon: 'search-outline', href: '/search' },
    ],
  },
  {
    title: 'Cuenta',
    items: [
      { label: 'Configuración', hint: 'Negocio, impuestos, pagos y folios', icon: 'settings-outline', href: '/settings' },
      { label: 'Mi cuenta', hint: 'Cambiar contraseña', icon: 'person-circle-outline', href: '/settings/account' },
    ],
  },
];

export default function MoreScreen() {
  const { user, refreshToken, signOut } = useSession();
  const apiUrl = useApiUrl();

  const logout = async () => {
    if (!(await confirm('Cerrar sesión', '¿Quieres salir de EcoSur Manager en este dispositivo?', 'Cerrar sesión', true))) return;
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
        <ListGroupSection key={section.title} title={section.title}>
          {section.items.map((i, idx) => (
            <ListItem
              key={i.label}
              leading={<IconBadge icon={i.icon} size={36} />}
              title={i.label}
              subtitle={i.hint}
              onPress={() => router.push(i.href)}
              divider={idx < section.items.length - 1}
            />
          ))}
        </ListGroupSection>
      ))}

      <ListGroupSection title="Sesión">
        <ListItem
          leading={<IconBadge icon="log-out-outline" tone="danger" size={36} />}
          title="Cerrar sesión"
          subtitle={user?.email}
          onPress={() => void logout()}
        />
      </ListGroupSection>
      <Text variant="small" style={{ textAlign: 'center' }}>
        EcoSur Manager · versión 1.0
        {Platform.OS !== 'web' && !!apiUrl ? `\nServidor: ${displayServer(apiUrl)}` : ''}
      </Text>
    </Screen>
  );
}

function ListGroupSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <>
      <SectionTitle>{title}</SectionTitle>
      <ListGroup>{children}</ListGroup>
    </>
  );
}
