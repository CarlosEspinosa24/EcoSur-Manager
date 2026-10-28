import { useQuery } from '@tanstack/react-query';
import { Href, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Banner, Button, Card, IconBadge, IconName, ListGroup, ListItem, Row, Screen, SectionTitle, Text, TextField } from '@/components/ui';
import { api } from '@/lib/api';
import { useAction } from '@/lib/queries';
import type { BusinessSettings } from '@/lib/types';

interface FolioFormat { type: string; prefix: string; padding: number }

const FOLIO_LABEL: Record<string, string> = {
  QUOTE: 'Cotizaciones',
  SALE: 'Ventas',
  PAYMENT: 'Pagos',
  SERVICE_ORDER: 'Órdenes de servicio',
  WARRANTY: 'Garantías',
  EXPENSE: 'Gastos',
};

const LINKS: { title: string; subtitle: string; href: Href; icon: IconName }[] = [
  { title: 'Datos del negocio', subtitle: 'Nombre, logotipo, contacto y condiciones de los documentos', href: '/settings/business', icon: 'storefront-outline' },
  { title: 'Impuestos', subtitle: 'Tasas aplicables y predeterminada', href: '/settings/taxes', icon: 'receipt-outline' },
  { title: 'Métodos de pago', subtitle: 'Efectivo, transferencia, tarjeta…', href: '/settings/payment-methods', icon: 'card-outline' },
  { title: 'Categorías de gastos', subtitle: 'Gasolina, material, sueldos, compras de mercancía…', href: '/settings/expense-categories', icon: 'wallet-outline' },
  { title: 'Catálogo', subtitle: 'Productos, servicios y precios', href: '/catalog', icon: 'pricetags-outline' },
  { title: 'Mi cuenta', subtitle: 'Cambiar contraseña', href: '/settings/account', icon: 'person-circle-outline' },
];

export default function SettingsScreen() {
  const settings = useQuery({ queryKey: ['settings'], queryFn: () => api.get<BusinessSettings>('/settings/business') });
  const folios = useQuery({ queryKey: ['folio-formats'], queryFn: () => api.get<FolioFormat[]>('/settings/folio-formats') });
  const [editing, setEditing] = useState<Record<string, string>>({});
  const save = useAction((f: { type: string; prefix: string }) => api.put('/settings/folio-formats', f), {
    success: 'Formato de folio guardado',
    invalidate: [['folio-formats']],
    onSuccess: () => setEditing({}),
  });
  const incomplete = settings.data && (!settings.data.phone || !settings.data.address);

  return (
    <Screen>
      {incomplete && <Banner tone="warning" text="Completa los datos del negocio: aparecen en todos los PDF." />}
      <ListGroup>
        {LINKS.map((l, i) => (
          <ListItem
            key={l.title}
            leading={<IconBadge icon={l.icon} size={36} />}
            title={l.title}
            subtitle={l.subtitle}
            onPress={() => router.push(l.href)}
            divider={i < LINKS.length - 1}
          />
        ))}
      </ListGroup>

      <SectionTitle>Formato de folios</SectionTitle>
      <Card>
        <Text variant="small">Formato: PREFIJO-AÑO-NÚMERO (ej. COT-2026-0001). El número continúa aunque cambies el prefijo.</Text>
        {folios.data?.map((f) => (
          <Row key={f.type} style={{ alignItems: 'flex-end' }}>
            <View style={{ flex: 1 }}>
              <TextField
                label={FOLIO_LABEL[f.type]}
                value={editing[f.type] ?? f.prefix}
                onChangeText={(v) => setEditing((e) => ({ ...e, [f.type]: v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) }))}
                autoCapitalize="characters"
/>
            </View>
            {editing[f.type] !== undefined && editing[f.type] !== f.prefix && (
              <Button compact title="Guardar" disabled={!editing[f.type]} loading={save.isPending} onPress={() => save.mutate({ type: f.type, prefix: editing[f.type] })} />
            )}
          </Row>
        ))}
      </Card>
      <Text variant="small">Moneda: {settings.data?.currency ?? 'MXN'} · Zona horaria: {settings.data?.timezone ?? ''}</Text>
    </Screen>
  );
}
