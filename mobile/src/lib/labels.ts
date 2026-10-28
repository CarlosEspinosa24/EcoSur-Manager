import type { Tone } from '@/theme';

type LabelMap = Record<string, { label: string; tone: Tone }>;

export const QUOTE_STATUS: LabelMap = {
  DRAFT: { label: 'Borrador', tone: 'neutral' },
  SENT: { label: 'Enviada', tone: 'info' },
  ACCEPTED: { label: 'Aceptada', tone: 'success' },
  REJECTED: { label: 'Rechazada', tone: 'danger' },
  EXPIRED: { label: 'Vencida', tone: 'warning' },
  CANCELLED: { label: 'Cancelada', tone: 'danger' },
};

export const PAYMENT_STATUS: LabelMap = {
  PENDING: { label: 'Pendiente', tone: 'warning' },
  PARTIAL: { label: 'Parcial', tone: 'info' },
  PAID: { label: 'Pagada', tone: 'success' },
};

export const SALE_STATUS: LabelMap = {
  ACTIVE: { label: 'Activa', tone: 'success' },
  CANCELLED: { label: 'Cancelada', tone: 'danger' },
};

export const PAYMENT_RECORD_STATUS: LabelMap = {
  VALID: { label: 'Válido', tone: 'success' },
  CANCELLED: { label: 'Cancelado', tone: 'danger' },
};

export const SERVICE_STATUS: LabelMap = {
  PENDING: { label: 'Pendiente', tone: 'warning' },
  SCHEDULED: { label: 'Programado', tone: 'info' },
  IN_PROGRESS: { label: 'En proceso', tone: 'info' },
  COMPLETED: { label: 'Completado', tone: 'success' },
  CANCELLED: { label: 'Cancelado', tone: 'danger' },
};

export const SERVICE_TYPE: Record<string, string> = {
  INSTALLATION: 'Instalación',
  MAINTENANCE: 'Mantenimiento',
  REPAIR: 'Reparación',
  INSPECTION: 'Revisión',
  OTHER: 'Otro',
};

export const WARRANTY_TYPE: Record<string, string> = {
  MANUFACTURER: 'Fabricante',
  WORKMANSHIP: 'Instalación / servicio',
};

export const WARRANTY_STATUS: LabelMap = {
  ACTIVE: { label: 'Vigente', tone: 'success' },
  EXPIRING: { label: 'Por vencer', tone: 'warning' },
  EXPIRED: { label: 'Vencida', tone: 'danger' },
  NO_END_DATE: { label: 'Sin fecha de fin', tone: 'neutral' },
  VOID: { label: 'Anulada', tone: 'danger' },
};

export const CLAIM_STATUS: LabelMap = {
  OPEN: { label: 'Abierta', tone: 'warning' },
  IN_PROGRESS: { label: 'En atención', tone: 'info' },
  RESOLVED: { label: 'Resuelta', tone: 'success' },
  REJECTED: { label: 'No procede', tone: 'neutral' },
};

export const ITEM_TYPE: Record<string, string> = { PRODUCT: 'Producto', SERVICE: 'Servicio' };

export const ITEM_STATUS: LabelMap = {
  ACTIVE: { label: 'Disponible', tone: 'success' },
  UNAVAILABLE: { label: 'No disponible', tone: 'warning' },
  DISCONTINUED: { label: 'Descontinuado', tone: 'neutral' },
};

/** Ícono representativo por tipo de trabajo (Ionicons). */
export const SERVICE_TYPE_ICON = {
  INSTALLATION: 'hammer-outline',
  MAINTENANCE: 'construct-outline',
  REPAIR: 'build-outline',
  INSPECTION: 'search-outline',
  OTHER: 'ellipsis-horizontal-circle-outline',
} as const;

export const EXPENSE_STATUS: LabelMap = {
  VALID: { label: 'Válido', tone: 'success' },
  CANCELLED: { label: 'Cancelado', tone: 'danger' },
};
