import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useToast } from '@/lib/toast';
import { colors, elevation, motion, radius, spacing, typography } from '@/theme';

const DURATION_MS = 3200;
const ICON = { success: 'checkmark-circle', info: 'information-circle', error: 'alert-circle' } as const;

/** Muestra el aviso actual sobre la barra de navegación inferior. */
export function ToastHost() {
  const { message, tone, id, hide } = useToast();
  const insets = useSafeAreaInsets();
  // Valor animado creado una sola vez (useState con inicializador es compatible con React Compiler).
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!message) return;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (cancelled) return;
      Animated.timing(anim, { toValue: 1, duration: reduce ? 0 : motion.base, useNativeDriver: true }).start();
    });
    const t = setTimeout(() => {
      Animated.timing(anim, { toValue: 0, duration: motion.fast, useNativeDriver: true }).start(() => hide());
    }, DURATION_MS);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [id, message, anim, hide]);

  if (!message) return null;
  return (
    <Animated.View
      pointerEvents="box-none"
      style={[
        styles.wrap,
        { bottom: insets.bottom + 84, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] },
      ]}
    >
      <Pressable onPress={hide} accessibilityRole="alert" accessibilityLabel={message} style={[styles.toast, tone === 'error' && { backgroundColor: colors.danger }]}>
        <Ionicons name={ICON[tone]} size={20} color={colors.white} />
        <Animated.Text style={styles.text}>{message}</Animated.Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: spacing.lg, right: spacing.lg, alignItems: 'center' },
  toast: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    maxWidth: 520,
    backgroundColor: colors.brandDark,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    ...elevation.lg,
  },
  text: { ...typography.bodyStrong, fontSize: 15, color: colors.white, flexShrink: 1 },
});
