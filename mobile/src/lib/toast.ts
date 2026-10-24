import { AccessibilityInfo } from 'react-native';
import { create } from 'zustand';

/**
 * Avisos breves de confirmación ("Pago registrado"). Se muestran unos segundos sin
 * bloquear la pantalla y se anuncian al lector de pantalla sin mover el foco.
 */
export type ToastTone = 'success' | 'info' | 'error';

interface ToastState {
  message: string | null;
  tone: ToastTone;
  id: number;
  show: (message: string, tone?: ToastTone) => void;
  hide: () => void;
}

export const useToast = create<ToastState>((set) => ({
  message: null,
  tone: 'success',
  id: 0,
  show: (message, tone = 'success') => {
    AccessibilityInfo.announceForAccessibility(message);
    set((s) => ({ message, tone, id: s.id + 1 }));
  },
  hide: () => set({ message: null }),
}));

/** Atajo para usar fuera de componentes. */
export const toast = (message: string, tone?: ToastTone) => useToast.getState().show(message, tone);
