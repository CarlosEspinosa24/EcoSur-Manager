import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, StyleSheet, View } from 'react-native';
import { colors, elevation, radius, spacing } from '@/theme';
import { TextField } from './fields';
import { Button, Row, Text } from './primitives';

// En la versión web (solo pruebas de desarrollo), Alert de React Native no muestra nada:
// se usan los diálogos del navegador.
const isWeb = Platform.OS === 'web';

/** Confirmación nativa que devuelve una promesa. */
export function confirm(title: string, message: string, confirmText = 'Confirmar', destructive = false) {
  if (isWeb) return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise<boolean>((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: 'Volver', style: 'cancel', onPress: () => resolve(false) },
        { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}

/** Aviso informativo; `onClose` se ejecuta al cerrarlo. */
export function showInfo(title: string, message: string, onClose?: () => void) {
  if (isWeb) {
    window.alert(`${title}\n\n${message}`);
    onClose?.();
    return;
  }
  Alert.alert(title, message, [{ text: 'OK', onPress: onClose }], { onDismiss: onClose });
}

export const showError = (message: string) => showInfo('No se pudo completar', message);

type PromptProps = {
  visible: boolean;
  title: string;
  message?: string;
  label: string;
  confirmText?: string;
  destructive?: boolean;
  loading?: boolean;
  minLength?: number;
  onCancel: () => void;
  onConfirm: (text: string) => void;
};

/**
 * Diálogo que pide un texto obligatorio (motivo de cancelación, trabajo realizado...).
 * El contenido se monta solo al abrirse, así cada apertura empieza con el campo vacío.
 */
export function TextPromptDialog(props: PromptProps) {
  return props.visible ? <PromptBody {...props} /> : null;
}

function PromptBody({
  title,
  message,
  label,
  confirmText = 'Confirmar',
  destructive,
  loading,
  minLength = 3,
  onCancel,
  onConfirm,
}: PromptProps) {
  const [text, setText] = useState('');
  const valid = text.trim().length >= minLength;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
        <View style={styles.sheet}>
          <Text variant="subtitle">{title}</Text>
          {!!message && <Text variant="muted">{message}</Text>}
          <TextField label={label} value={text} onChangeText={setText} multiline autoFocus required />
          <Row style={{ justifyContent: 'flex-end' }}>
            <Button title="Volver" variant="ghost" onPress={onCancel} compact />
            <Button
              title={confirmText}
              variant={destructive ? 'danger' : 'primary'}
              disabled={!valid}
              loading={loading}
              onPress={() => onConfirm(text.trim())}
              compact
            />
          </Row>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: colors.scrim, justifyContent: 'center', padding: spacing.lg },
  sheet: { backgroundColor: colors.surface, borderRadius: radius.xl, padding: spacing.xl, gap: spacing.lg, width: '100%', maxWidth: 480, alignSelf: 'center', ...elevation.lg },
});
