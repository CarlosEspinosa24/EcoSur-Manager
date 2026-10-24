import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Banner, Button, Row, Text, TextField } from '@/components/ui';
import { useServer } from '@/lib/config';
import { checkServer, displayServer, normalizeServerUrl } from '@/lib/server-url';
import { toast } from '@/lib/toast';
import { colors, radius, spacing } from '@/theme';

const SOURCE_LABEL = {
  saved: 'guardada en este teléfono',
  build: 'de la compilación',
  expo: 'detectada automáticamente (Expo Go)',
  web: 'misma dirección de la página',
  none: '',
} as const;

/**
 * Dirección del servidor en la pantalla de inicio de sesión (solo Android/iOS).
 * Se prueba antes de guardarla, así un error de escritura no deja la app sin conexión.
 */
export function ServerSettings() {
  const { apiUrl, source, fallbackUrl, save, reset } = useServer();
  const [editing, setEditing] = useState(!apiUrl);
  const [draft, setDraft] = useState(apiUrl ? displayServer(apiUrl) : '');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const testAndSave = async () => {
    setError(null);
    const n = normalizeServerUrl(draft);
    if (!n.ok) return setError(n.error);
    setBusy(true);
    const result = await checkServer(n.url);
    setBusy(false);
    if (!result.ok) return setError(result.message);
    await save(n.url);
    setEditing(false);
    toast(`Conectado a ${displayServer(n.url)}`);
  };

  const switchToAutomatic = async () => {
    await reset();
    setError(null);
    setEditing(false);
    toast('Se usa la dirección automática');
  };

  if (!editing) {
    return (
      <View style={styles.box}>
        <Row style={styles.between}>
          <View style={{ flex: 1 }}>
            <Text variant="label">Servidor</Text>
            <Text variant="bodyStrong" selectable>
              {displayServer(apiUrl)}
            </Text>
            {!!SOURCE_LABEL[source] && <Text variant="small">{SOURCE_LABEL[source]}</Text>}
          </View>
          <Button compact variant="ghost" icon="create-outline" title="Cambiar" onPress={() => { setDraft(displayServer(apiUrl)); setEditing(true); }} accessibilityHint="Editar la dirección del servidor" />
        </Row>
      </View>
    );
  }

  return (
    <View style={styles.box}>
      <TextField
        label="Dirección del servidor"
        hint={'La muestra la PC al ejecutar npm run local ("En la red Wi‑Fi"). Ejemplo: 192.168.1.50:3000'}
        value={draft}
        onChangeText={(t) => { setDraft(t); setError(null); }}
        placeholder="192.168.1.50:3000"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="url"
        returnKeyType="go"
        onSubmitEditing={() => void testAndSave()}
      />
      {!!error && <Banner tone="danger" text={error} />}
      <Button title="Probar y guardar" icon="wifi-outline" onPress={() => void testAndSave()} loading={busy} disabled={!draft.trim()} />
      <Row style={styles.between}>
        {source === 'saved' && !!fallbackUrl && fallbackUrl !== apiUrl ? (
          <Button compact variant="ghost" title="Usar la automática" onPress={() => void switchToAutomatic()} />
        ) : (
          <View />
        )}
        {!!apiUrl && <Button compact variant="ghost" title="Cancelar" onPress={() => { setEditing(false); setError(null); }} />}
      </Row>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
  between: { justifyContent: 'space-between', alignItems: 'center' },
});
