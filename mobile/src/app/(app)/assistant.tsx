import { Href, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, View, type ScrollViewInstance } from 'react-native';
import { Banner, Button, Card, ErrorState, KeyValue, ListItem, Loading, Row, Screen, SearchBar, SectionTitle, Text } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import type { AssistantAnswer } from '@/lib/types';
import { colors, radius, spacing, typography } from '@/theme';

/** Preguntas listas para tocar; también sirven de ejemplo de lo que el asistente entiende. */
const SUGGESTIONS = [
  '¿Cómo vamos este mes?',
  '¿Cuánto vendí hoy?',
  '¿Quién me debe?',
  '¿Cuánto cobré esta semana?',
  '¿Cuánto gasté este mes?',
  '¿Cuánto gané este mes?',
  'Flujo de efectivo del mes pasado',
  '¿Qué es lo más vendido?',
  '¿Qué órdenes tengo pendientes?',
  '¿Qué garantías están por vencer?',
  'Cotizaciones de este mes',
];

const LINK_ROUTE: Record<NonNullable<AssistantAnswer['items'][number]['link']>['kind'], string> = {
  sale: '/sales',
  customer: '/customers',
  serviceOrder: '/service-orders',
  warranty: '/warranties',
  quote: '/quotes',
};

interface Entry {
  id: number;
  question: string;
  answer?: AssistantAnswer;
  error?: string;
}

const MAX_ENTRIES = 10;

/**
 * Asistente de preguntas rápidas. No usa IA: el servidor reconoce la pregunta por palabras clave y
 * responde con los mismos cálculos de Inicio y Reportes. Solo consulta; nunca modifica datos.
 * La conversación vive en la pantalla (no se guarda).
 */
export default function AssistantScreen() {
  const [text, setText] = useState('');
  const [entries, setEntries] = useState<Entry[]>([]);
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const scroll = useRef<ScrollViewInstance>(null);

  // Al agregar una pregunta, volver arriba (ya renderizada) para que se vea su respuesta.
  const latestId = entries[0]?.id;
  useEffect(() => {
    if (latestId) scroll.current?.scrollTo({ y: 0, animated: true });
  }, [latestId]);

  const ask = async (question: string) => {
    const q = question.trim();
    if (q.length < 2 || busy) return;
    const id = nextId.current++;
    setText('');
    setBusy(true);
    setEntries((list) => [{ id, question: q }, ...list].slice(0, MAX_ENTRIES));
    const update = (patch: Partial<Entry>) => setEntries((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)));
    try {
      update({ answer: await api.get<AssistantAnswer>('/assistant/answer', { q }) });
    } catch (e) {
      update({ error: errorMessage(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen scrollRef={scroll}>
      <Row style={{ alignItems: 'stretch' }}>
        <View style={{ flex: 1 }}>
          <SearchBar
            value={text}
            onChangeText={setText}
            onSubmitEditing={() => void ask(text)}
            placeholder="Escribe tu pregunta…"
            accessibilityLabel="Tu pregunta"
            returnKeyType="send"
            maxLength={200}
          />
        </View>
        <Button title="Preguntar" icon="send" compact onPress={() => void ask(text)} disabled={text.trim().length < 2} loading={busy} />
      </Row>

      {/* La respuesta más reciente queda justo debajo de la pregunta, sin tener que desplazarse. */}
      {entries.map((e) => (
        <View key={e.id} style={{ gap: spacing.sm }}>
          <View style={styles.question}>
            <Text style={{ color: colors.white }}>{e.question}</Text>
          </View>
          {e.error ? (
            <ErrorState message={e.error} onRetry={() => void ask(e.question)} />
          ) : e.answer ? (
            <AnswerCard answer={e.answer} />
          ) : (
            <Loading label="Buscando la respuesta…" />
          )}
        </View>
      ))}

      <SectionTitle>{entries.length ? 'Otras preguntas' : 'Preguntas rápidas'}</SectionTitle>
      <View style={styles.chips}>
        {SUGGESTIONS.map((s) => (
          <Pressable
            key={s}
            onPress={() => void ask(s)}
            disabled={busy}
            accessibilityRole="button"
            style={({ pressed }) => [styles.chip, pressed && styles.chipPressed]}
          >
            <Text style={[typography.label, { color: colors.brand }]}>{s}</Text>
          </Pressable>
        ))}
      </View>

      {entries.length === 0 && (
        <Text variant="muted">
          Pregunta con tus palabras sobre ventas, cobros, saldos, gastos, utilidad, flujo de efectivo, cotizaciones, órdenes de servicio o garantías. Puedes
          indicar el periodo: hoy, ayer, esta semana, el mes pasado, en marzo, este año…
        </Text>
      )}
    </Screen>
  );
}

function AnswerCard({ answer: a }: { answer: AssistantAnswer }) {
  return (
    <Card style={{ gap: spacing.sm }}>
      <Text variant="subtitle">{a.title}</Text>
      <Text>{a.summary}</Text>
      {a.facts.length > 0 && (
        <View>
          {a.facts.map((f) => (
            <KeyValue key={f.label} label={f.label} value={f.value} />
          ))}
        </View>
      )}
      {a.note && <Banner tone="warning" text={a.note} />}
      {a.items.length > 0 && (
        <View style={styles.items}>
          {a.items.map((i, idx) => {
            const link = i.link;
            return (
            <ListItem
              key={`${i.title}-${idx}`}
              title={i.title}
              subtitle={i.subtitle}
              right={i.value ? <Text variant="money">{i.value}</Text> : undefined}
              divider={idx < a.items.length - 1}
              onPress={link ? () => router.push(`${LINK_ROUTE[link.kind]}/${link.id}` as Href) : undefined}
            />
            );
          })}
        </View>
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 40,
    justifyContent: 'center',
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  chipPressed: { backgroundColor: colors.brandSoft },
  question: {
    alignSelf: 'flex-end',
    maxWidth: '85%',
    backgroundColor: colors.brand,
    borderRadius: radius.lg,
    borderBottomRightRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  items: { borderTopWidth: 1, borderTopColor: colors.border, marginHorizontal: -spacing.lg },
});
