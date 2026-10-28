import { useQuery } from '@tanstack/react-query';
import { Href, router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import {
  Badge,
  Card,
  ErrorState,
  FilterChips,
  IconBadge,
  IconName,
  ListGroup,
  ListItem,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Text,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { dateTime, money, monthStart, todayString } from '@/lib/format';
import { SERVICE_STATUS, SERVICE_TYPE } from '@/lib/labels';
import { useSession } from '@/lib/session';
import { colors, elevation, layout, motion, radius, spacing, typography } from '@/theme';

interface Dashboard {
  period: { from: string; to: string; today: string };
  sales: { today: { count: number; total: string }; period: { count: number; total: string } };
  collected: { today: { count: number; total: string }; period: { count: number; total: string } };
  quotes: { draft: number; pending: number; accepted: number; acceptedPendingSale: number };
  receivables: { salesCount: number; balance: string };
  services: {
    pending: number;
    scheduled: number;
    inProgress: number;
    scheduledInstallations: number;
    upcoming: { id: string; folio: string; type: string; status: string; scheduledAt: string; customer: { name: string } }[];
  };
  warranties: { expiringIn30Days: number };
  expenses: { today: { count: number; total: string }; period: { count: number; total: string } };
  /** Cobrado − gastos pagados en el periodo. */
  netCashFlow: string;
}

type Period = 'month' | 'year' | 'last30';

function periodRange(p: Period) {
  const today = todayString();
  if (p === 'month') return { from: monthStart(), to: today };
  if (p === 'year') return { from: `${today.slice(0, 4)}-01-01`, to: today };
  const d = new Date(`${today}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 29);
  return { from: d.toISOString().slice(0, 10), to: today };
}

const PERIOD_LABEL: Record<Period, string> = { month: 'este mes', last30: 'últimos 30 días', year: 'este año' };

const QUICK_ACTIONS: { label: string; icon: IconName; href: Href }[] = [
  { label: 'Cliente', icon: 'person-add-outline', href: '/customers/new' },
  { label: 'Cotizar', icon: 'document-text-outline', href: '/quotes/new' },
  { label: 'Orden', icon: 'construct-outline', href: '/service-orders/new' },
  { label: 'Gasto', icon: 'wallet-outline', href: '/expenses/new' },
  { label: 'Buscar', icon: 'search-outline', href: '/search' },
];

const longDateFmt = new Intl.DateTimeFormat('es-MX', { timeZone: 'America/Mexico_City', weekday: 'long', day: 'numeric', month: 'long' });
const todayLong = () => longDateFmt.format(new Date());

export default function DashboardScreen() {
  const user = useSession((s) => s.user);
  const [period, setPeriod] = useState<Period>('month');
  // En escritorio: dinero a la izquierda, pendientes a la derecha.
  const twoColumns = useWindowDimensions().width >= layout.sidebarBreakpoint;
  const column = twoColumns ? [styles.column, styles.columnWide] : styles.column;
  const range = periodRange(period);
  const q = useQuery({ queryKey: ['dashboard', range], queryFn: () => api.get<Dashboard>('/dashboard', range) });

  if (q.isLoading) return <Loading />;
  if (q.isError || !q.data) return <ErrorState message={errorMessage(q.error)} onRetry={() => void q.refetch()} />;
  const d = q.data;
  const openServices = d.services.pending + d.services.inProgress;

  const attention: { title: string; subtitle: string; icon: IconName; count: number; href: Href; urgent?: boolean }[] = [
    { title: 'Cotizaciones enviadas', subtitle: `Esperando respuesta · ${d.quotes.draft} borrador(es)`, icon: 'paper-plane-outline', count: d.quotes.pending, href: '/quotes' },
    { title: 'Aceptadas sin venta', subtitle: 'Conviértelas en venta para cobrar', icon: 'checkmark-done-outline', count: d.quotes.acceptedPendingSale, href: '/quotes', urgent: true },
    { title: 'Servicios pendientes', subtitle: `${d.services.scheduled} programado(s) · ${d.services.inProgress} en proceso`, icon: 'construct-outline', count: openServices, href: '/services' },
    { title: 'Instalaciones programadas', subtitle: 'A partir de hoy', icon: 'hammer-outline', count: d.services.scheduledInstallations, href: '/services' },
    { title: 'Garantías por vencer', subtitle: 'En los próximos 30 días', icon: 'shield-checkmark-outline', count: d.warranties.expiringIn30Days, href: '/warranties', urgent: true },
  ];

  return (
    <Screen refreshing={q.isRefetching} onRefresh={() => void q.refetch()} maxWidth={twoColumns ? layout.wideContentMaxWidth : undefined}>
      <View>
        <Text variant="overline">{todayLong()}</Text>
        <Text variant="display">Hola{user?.name ? `, ${user.name.split(' ')[0]}` : ''}</Text>
      </View>

      <View style={twoColumns ? styles.columns : styles.column}>
        <View style={column}>
          {/* Lo más importante del día */}
          <View style={styles.hero} accessibilityRole="summary">
            <Text style={styles.heroLabel}>Cobrado hoy</Text>
            <Text style={styles.heroAmount} numberOfLines={1} adjustsFontSizeToFit>
              {money(d.collected.today.total)}
            </Text>
            <Text style={styles.heroHint}>{d.collected.today.count} pago(s) recibido(s)</Text>
            <View style={styles.heroDivider} />
            <Row style={styles.heroRow}>
              <Pressable style={styles.heroCell} onPress={() => router.push('/sales')} accessibilityRole="button" accessibilityLabel={`Vendido hoy ${money(d.sales.today.total)}`}>
                <Text style={styles.heroLabel}>Vendido hoy</Text>
                <Text style={styles.heroValue}>{money(d.sales.today.total)}</Text>
              </Pressable>
              <Pressable style={styles.heroCell} onPress={() => router.push('/reports')} accessibilityRole="button" accessibilityLabel={`Saldo por cobrar ${money(d.receivables.balance)}`}>
                <Text style={styles.heroLabel}>Por cobrar</Text>
                <Text style={styles.heroValue}>{money(d.receivables.balance)}</Text>
              </Pressable>
            </Row>
          </View>

          <View style={styles.actions}>
            {QUICK_ACTIONS.map((a) => (
              <Pressable
                key={a.label}
                onPress={() => router.push(a.href)}
                accessibilityRole="button"
                accessibilityLabel={a.label === 'Buscar' ? 'Buscar' : `Nuevo: ${a.label}`}
                style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
              >
                <IconBadge icon={a.icon} size={44} />
                <Text variant="label" style={{ color: colors.text }}>
                  {a.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <SectionTitle>Resumen del periodo</SectionTitle>
          <FilterChips<Period>
            value={period}
            onChange={setPeriod}
            options={[
              { value: 'month', label: 'Este mes' },
              { value: 'last30', label: '30 días' },
              { value: 'year', label: 'Este año' },
            ]}
          />
          <Card>
            <Row style={styles.periodRow}>
              <View style={styles.flex}>
                <Text variant="small">Vendido {PERIOD_LABEL[period]}</Text>
                <Text variant="money" style={styles.periodValue}>{money(d.sales.period.total)}</Text>
                <Text variant="small">{d.sales.period.count} venta(s)</Text>
              </View>
              <View style={styles.vDivider} />
              <View style={styles.flex}>
                <Text variant="small">Cobrado {PERIOD_LABEL[period]}</Text>
                <Text variant="money" style={[styles.periodValue, { color: colors.brand }]}>{money(d.collected.period.total)}</Text>
                <Text variant="small">{d.collected.period.count} pago(s)</Text>
              </View>
            </Row>
            <View style={styles.hDivider} />
            <Row style={styles.periodRow}>
              <Pressable style={styles.flex} onPress={() => router.push('/expenses')} accessibilityRole="button" accessibilityLabel={`Gastos ${PERIOD_LABEL[period]} ${money(d.expenses.period.total)}`}>
                <Text variant="small">Gastos {PERIOD_LABEL[period]}</Text>
                <Text variant="money" style={[styles.periodValue, { color: colors.warning }]}>{money(d.expenses.period.total)}</Text>
                <Text variant="small">{d.expenses.period.count} gasto(s)</Text>
              </Pressable>
              <View style={styles.vDivider} />
              <Pressable style={styles.flex} onPress={() => router.push('/reports')} accessibilityRole="button" accessibilityLabel={`Flujo neto ${money(d.netCashFlow)}`}>
                <Text variant="small">Flujo neto</Text>
                <Text variant="money" style={[styles.periodValue, { color: Number(d.netCashFlow) < 0 ? colors.danger : colors.text }]}>{money(d.netCashFlow)}</Text>
                <Text variant="small">Cobrado − gastos</Text>
              </Pressable>
            </Row>
            <Text variant="small">“Vendido” incluye ventas a crédito; “cobrado” es dinero recibido. La utilidad está en Reportes.</Text>
          </Card>
        </View>

        <View style={column}>
          <SectionTitle>Por atender</SectionTitle>
          <ListGroup>
            {attention.map((a, i) => (
              <ListItem
                key={a.title}
                leading={<IconBadge icon={a.icon} tone={a.urgent && a.count > 0 ? 'warning' : 'brand'} size={36} />}
                title={a.title}
                subtitle={a.subtitle}
                right={<Text variant="money" style={a.count > 0 && a.urgent ? { color: colors.warning } : undefined}>{a.count}</Text>}
                onPress={() => router.push(a.href)}
                divider={i < attention.length - 1}
              />
            ))}
          </ListGroup>

          <SectionTitle action={<Text variant="label" style={{ color: colors.brand }} onPress={() => router.push('/services')} accessibilityRole="link">Ver todos</Text>}>
            Próximos servicios
          </SectionTitle>
          {d.services.upcoming.length === 0 ? (
            <Card>
              <Text variant="muted">No hay servicios programados. Crea una orden con el acceso “Orden”.</Text>
            </Card>
          ) : (
            <ListGroup>
              {d.services.upcoming.map((o, i) => (
                <ListItem
                  key={o.id}
                  leading={<IconBadge icon="calendar-outline" size={36} />}
                  title={o.customer.name}
                  subtitle={`${SERVICE_TYPE[o.type]} · ${dateTime(o.scheduledAt)}`}
                  badge={<Badge label={SERVICE_STATUS[o.status].label} tone={SERVICE_STATUS[o.status].tone} />}
                  onPress={() => router.push(`/service-orders/${o.id}`)}
                  divider={i < d.services.upcoming.length - 1}
                />
              ))}
            </ListGroup>
          )}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.xl },
  column: { gap: spacing.md },
  columnWide: { flex: 1, minWidth: 0 },
  hero: { backgroundColor: colors.brandDark, borderRadius: radius.xl, padding: spacing.xl, gap: spacing.xs, ...elevation.md },
  heroLabel: { ...typography.label, color: colors.textOnBrandMuted },
  heroAmount: { ...typography.display, fontSize: 34, lineHeight: 40, color: colors.textOnBrand, fontVariant: ['tabular-nums'] },
  heroHint: { ...typography.small, color: colors.textOnBrandMuted },
  heroDivider: { height: 1, backgroundColor: colors.onBrandDivider, marginVertical: spacing.md },
  heroRow: { alignItems: 'stretch' },
  heroCell: { flex: 1, gap: 2, minHeight: 44, justifyContent: 'center' },
  heroValue: { ...typography.money, fontSize: 18, color: colors.textOnBrand, fontVariant: ['tabular-nums'] },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    ...elevation.sm,
  },
  actionPressed: { backgroundColor: colors.surfaceMuted, transform: [{ scale: motion.pressedScale }] },
  periodRow: { alignItems: 'stretch', gap: spacing.lg },
  periodValue: { fontSize: 20, lineHeight: 28 },
  vDivider: { width: 1, backgroundColor: colors.borderSubtle },
  hDivider: { height: 1, backgroundColor: colors.borderSubtle },
});
