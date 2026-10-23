/** Etiquetas en español para enums (documentos y mensajes). */

export const QUOTE_STATUS_LABEL: Record<string, string> = {
  DRAFT: 'Borrador',
  SENT: 'Enviada',
  ACCEPTED: 'Aceptada',
  REJECTED: 'Rechazada',
  EXPIRED: 'Vencida',
  CANCELLED: 'Cancelada',
};

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Pendiente',
  PARTIAL: 'Parcial',
  PAID: 'Pagado',
};

export const SERVICE_TYPE_LABEL: Record<string, string> = {
  INSTALLATION: 'Instalación',
  MAINTENANCE: 'Mantenimiento',
  REPAIR: 'Reparación',
  INSPECTION: 'Revisión / diagnóstico',
  OTHER: 'Otro',
};

export const SERVICE_STATUS_LABEL: Record<string, string> = {
  PENDING: 'Pendiente',
  SCHEDULED: 'Programado',
  IN_PROGRESS: 'En proceso',
  COMPLETED: 'Completado',
  CANCELLED: 'Cancelado',
};

export const WARRANTY_TYPE_LABEL: Record<string, string> = {
  MANUFACTURER: 'Garantía del fabricante',
  WORKMANSHIP: 'Garantía de instalación / servicio',
};

export const CLAIM_STATUS_LABEL: Record<string, string> = {
  OPEN: 'Abierta',
  IN_PROGRESS: 'En atención',
  RESOLVED: 'Resuelta',
  REJECTED: 'No procede',
};

export const formatDate = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat('es-MX', {
    timeZone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(d);

/** Para columnas @db.Date (sin hora): se formatean en UTC para no recorrer el día. */
export const formatDateOnly = (d: Date) => formatDate(d, 'UTC');

export const formatDateTime = (d: Date, timeZone: string) =>
  new Intl.DateTimeFormat('es-MX', {
    timeZone,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
