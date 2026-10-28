import { useQuery } from '@tanstack/react-query';
import { Href, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Card, EmptyState, ErrorState, ListItem, Loading, Screen, SearchBar, SectionTitle, Text } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { date, dateOnly, money } from '@/lib/format';
import { QUOTE_STATUS, SERVICE_STATUS, SERVICE_TYPE, WARRANTY_TYPE } from '@/lib/labels';
import { useDebounced } from '@/lib/queries';

interface Results {
  customers: { id: string; name: string; phone: string | null; email: string | null }[];
  quotes: { id: string; folio: string; status: string; total: string; createdAt: string; customer: { name: string } }[];
  sales: { id: string; folio: string; total: string; balance: string; saleDate: string; customer: { name: string } }[];
  payments: { id: string; folio: string; amount: string; methodName: string; paidAt: string; customer: { name: string } }[];
  serviceOrders: { id: string; folio: string; type: string; status: string; customer: { name: string } }[];
  warranties: { id: string; folio: string; type: string; itemDescription: string; endDate: string | null; customer: { name: string } }[];
  expenses: { id: string; folio: string; description: string; amount: string; expenseDate: string; category: { name: string } }[];
}

export default function SearchScreen() {
  const [text, setText] = useState('');
  const q = useDebounced(text.trim());
  const query = useQuery({ queryKey: ['search', q], queryFn: () => api.get<Results>('/search', { q }), enabled: q.length >= 2 });
  const r = query.data;
  const total = r ? Object.values(r).reduce((a, list) => a + list.length, 0) : 0;

  const section = (title: string, rows: { key: string; title: string; subtitle: string; right?: string; href: Href }[]) =>
    rows.length ? (
      <View key={title}>
        <SectionTitle>{title}</SectionTitle>
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          {rows.map((row) => (
            <ListItem key={row.key} title={row.title} subtitle={row.subtitle} right={row.right ? <Text variant="money">{row.right}</Text> : undefined} onPress={() => router.push(row.href)} />
          ))}
        </Card>
      </View>
    ) : null;

  return (
    <Screen>
      <SearchBar value={text} onChangeText={setText} autoFocus placeholder="Cliente, folio, referencia, serie…" />
      {q.length < 2 && <Text variant="muted">Escribe al menos 2 caracteres. Busca en clientes, cotizaciones, ventas, pagos, servicios, garantías y sus documentos PDF.</Text>}
      {query.isLoading && <Loading />}
      {query.isError && <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />}
      {r && total === 0 && <EmptyState icon="search" title="Sin resultados" hint={`Nada coincide con "${q}".`} />}
      {r && (
        <>
          {section('Clientes', r.customers.map((c) => ({ key: c.id, title: c.name, subtitle: [c.phone, c.email].filter(Boolean).join(' · '), href: `/customers/${c.id}` })))}
          {section('Cotizaciones', r.quotes.map((x) => ({ key: x.id, title: `${x.folio} · ${x.customer.name}`, subtitle: `${QUOTE_STATUS[x.status].label} · ${date(x.createdAt)}`, right: money(x.total), href: `/quotes/${x.id}` })))}
          {section('Ventas', r.sales.map((x) => ({ key: x.id, title: `${x.folio} · ${x.customer.name}`, subtitle: `${date(x.saleDate)} · saldo ${money(x.balance)}`, right: money(x.total), href: `/sales/${x.id}` })))}
          {section('Pagos', r.payments.map((x) => ({ key: x.id, title: `${x.folio} · ${x.customer.name}`, subtitle: `${x.methodName} · ${date(x.paidAt)}`, right: money(x.amount), href: `/payments/${x.id}` })))}
          {section('Órdenes de servicio', r.serviceOrders.map((x) => ({ key: x.id, title: `${x.folio} · ${x.customer.name}`, subtitle: `${SERVICE_TYPE[x.type]} · ${SERVICE_STATUS[x.status].label}`, href: `/service-orders/${x.id}` })))}
          {section('Garantías', r.warranties.map((x) => ({ key: x.id, title: x.itemDescription, subtitle: `${x.folio} · ${x.customer.name} · ${WARRANTY_TYPE[x.type]} · vence ${dateOnly(x.endDate)}`, href: `/warranties/${x.id}` })))}
          {section('Gastos', r.expenses.map((x) => ({ key: x.id, title: x.description, subtitle: `${x.folio} · ${x.category.name} · ${dateOnly(x.expenseDate)}`, right: money(x.amount), href: `/expenses/${x.id}` })))}
        </>
      )}
    </Screen>
  );
}
